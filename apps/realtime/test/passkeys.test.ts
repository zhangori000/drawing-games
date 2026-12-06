import type { AccountErrorBody, AccountSecurityView, PasskeyLoginOptionsResponse } from '@drawing-games/protocol';
import { env, runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

import { decodeBase64Url, encodeBase64Url } from '../src/accounts/crypto';
import { issueLoginChallenge } from '../src/accounts/login-challenges';
import {
	accountSql,
	addPasskey,
	fetchWith,
	loginOptions,
	makeSessionStale,
	MINUTE_MS,
	passkeyPointer,
	registrationOptions,
	security,
	sendSignIn,
	signInWithPasskey,
	SITE,
	trySignInWithPasskey,
	tryAddPasskey,
	webAuthnUserId,
} from './accounts/passkey-helpers';
import { browserId, call, expectError, getMe, login, readJson, signup, uniqueUsername, type SessionBody } from './accounts/helpers';
import { createTestAuthenticator } from './accounts/test-authenticator';

const EVIL_SITE = { origin: 'https://drawing-games-evil.vercel.app', rpId: 'drawing-games-evil.vercel.app' };

function passkeyRow(username: string, credentialId: string) {
	return accountSql(username, (sql) =>
		sql
			.exec<{
				credential_id: string;
				public_key: string;
				counter: number;
				transports_json: string;
				device_type: string;
				backed_up: number;
				nickname: string;
				created_at_ms: number;
				last_used_at_ms: number | null;
			}>(`SELECT * FROM passkeys WHERE credential_id = ?`, credentialId)
			.toArray(),
	);
}

function countKnownBrowsers(username: string): Promise<number> {
	return accountSql(username, (sql) => sql.exec<{ count: number }>(`SELECT count(*) AS count FROM known_browsers`).one().count);
}

describe('adding a passkey', () => {
	it('asks the browser for a discoverable ES256 or RS256 passkey under a random user id', async () => {
		const username = uniqueUsername('pkopts');
		const { token } = await signup(username, undefined, 'Mina');
		const options = await registrationOptions(token);

		expect(options.rp).toEqual({ name: 'Dual Draw', id: SITE.rpId });
		expect(options.user.name).toBe(username);
		expect(options.user.displayName).toBe('Mina');
		expect(options.user.id).toMatch(/^[A-Za-z0-9_-]{43}$/);
		expect(options.user.id).not.toContain(username);
		expect(options.user.id).toBe(await webAuthnUserId(username));
		expect(options.pubKeyCredParams.map((param) => param.alg)).toEqual([-7, -257]);
		expect(options).toMatchObject({
			attestation: 'none',
			timeout: 5 * MINUTE_MS,
			authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'preferred' },
			excludeCredentials: [],
		});
		expect(options.challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);

		const again = await registrationOptions(token);
		expect(again.user.id).toBe(options.user.id);
		expect(again.challenge).not.toBe(options.challenge);
	});

	it('stores the passkey, links its pointer to the account and lists it', async () => {
		const username = uniqueUsername('pkadd');
		const { token } = await signup(username);
		const authenticator = await createTestAuthenticator();
		const added = await addPasskey(token, authenticator, { nickname: '  My iPhone ' });

		expect(added.passkeys).toEqual([
			{
				id: expect.stringMatching(/^[A-Za-z0-9_-]{16}$/),
				nickname: 'My iPhone',
				createdAtMs: expect.any(Number),
				lastUsedAtMs: null,
				backedUp: true,
			},
		]);
		expect(added.security).toMatchObject({ methods: { password: true, passkeys: 1, google: false }, sessionCount: 1 });
		const [row] = await passkeyRow(username, authenticator.credentialId);
		expect(row).toMatchObject({
			counter: 0,
			transports_json: JSON.stringify(['internal', 'hybrid']),
			device_type: 'multiDevice',
			backed_up: 1,
			nickname: 'My iPhone',
			last_used_at_ms: null,
		});
		expect(row?.public_key).toMatch(/^[A-Za-z0-9_-]{100,}$/);
		expect(await passkeyPointer(authenticator.credentialId)).toBe(username);

		const options = await registrationOptions(token);
		expect(options.excludeCredentials).toEqual([
			{ id: authenticator.credentialId, transports: ['internal', 'hybrid'], type: 'public-key' },
		]);
	});

	it('names a passkey "Passkey" when the browser sends no name, and keeps single-device passkeys apart', async () => {
		const { token } = await signup(uniqueUsername('pkname'));
		const authenticator = await createTestAuthenticator();
		const { challenge } = await registrationOptions(token);
		const credential = await authenticator.register({ ...SITE, challenge, backedUp: false });
		const response = await call('POST', '/accounts/passkeys/register/verify', { token, body: { credential } });
		expect(response.status).toBe(201);
		expect((await readJson<{ passkeys: { nickname: string; backedUp: boolean }[] }>(response)).passkeys).toEqual([
			expect.objectContaining({ nickname: 'Passkey', backedUp: false }),
		]);
	});

	it('needs a fresh sign-in to start, and a session to finish', async () => {
		const username = uniqueUsername('pkfresh');
		const { token } = await signup(username);
		await makeSessionStale(username, token);
		await expectError(await call('POST', '/accounts/passkeys/register/options', { token }), 403, 'REAUTH_REQUIRED');
		expect(await accountSql(username, (sql) => sql.exec(`SELECT 1 FROM passkey_registration`).toArray().length)).toBe(0);
		await expectError(await call('POST', '/accounts/passkeys/register/options'), 401, 'UNAUTHORIZED');
		await expectError(await call('POST', '/accounts/passkeys/register/verify', { body: {} }), 401, 'UNAUTHORIZED');
	});

	it('refuses an answer made for another origin or another site', async () => {
		const username = uniqueUsername('pkorigin');
		const { token } = await signup(username);
		const authenticator = await createTestAuthenticator();

		const wrongOrigin = await tryAddPasskey(token, authenticator, { site: { ...SITE, origin: EVIL_SITE.origin } });
		await expectError(wrongOrigin, 400, 'PASSKEY_FAILED');
		const wrongSite = await tryAddPasskey(token, authenticator, { site: { ...SITE, rpId: EVIL_SITE.rpId } });
		await expectError(wrongSite, 400, 'PASSKEY_FAILED');

		expect(await passkeyRow(username, authenticator.credentialId)).toEqual([]);
		expect(await passkeyPointer(authenticator.credentialId)).toBeNull();
	});

	it('uses a challenge once, only for the session that asked, and only for five minutes', async () => {
		const username = uniqueUsername('pkonce');
		const { token } = await signup(username);
		const other = await readJson<SessionBody>(await login(username));
		const authenticator = await createTestAuthenticator();
		const { challenge } = await registrationOptions(token);
		const credential = await authenticator.register({ ...SITE, challenge });

		// Another session of the same account gets nothing, and does not spoil it.
		await expectError(
			await call('POST', '/accounts/passkeys/register/verify', { token: other.token, body: { credential } }),
			400,
			'PASSKEY_FAILED',
		);
		expect((await call('POST', '/accounts/passkeys/register/verify', { token, body: { credential } })).status).toBe(201);
		const replayed = await call('POST', '/accounts/passkeys/register/verify', { token, body: { credential } });
		expect((await expectError(replayed, 400, 'PASSKEY_FAILED')).error).toBe('That took too long. Try again.');

		const late = await createTestAuthenticator();
		const next = await registrationOptions(token);
		await accountSql(username, (sql) => sql.exec(`UPDATE passkey_registration SET expires_at_ms = ?`, Date.now() - 1));
		const lateCredential = await late.register({ ...SITE, challenge: next.challenge });
		await expectError(
			await call('POST', '/accounts/passkeys/register/verify', { token, body: { credential: lateCredential } }),
			400,
			'PASSKEY_FAILED',
		);
		expect(await accountSql(username, (sql) => sql.exec(`SELECT 1 FROM passkey_registration`).toArray().length)).toBe(0);
	});

	it('refuses a passkey already linked to another account, and leaves both accounts as they were', async () => {
		const owner = uniqueUsername('pkowner');
		const intruder = uniqueUsername('pkintr');
		const ownerSession = await signup(owner);
		const intruderSession = await signup(intruder);
		const authenticator = await createTestAuthenticator();
		await addPasskey(ownerSession.token, authenticator);

		const refused = await tryAddPasskey(intruderSession.token, authenticator);
		expect((await expectError(refused, 409, 'PASSKEY_IN_USE')).error).toBe('That passkey belongs to a different account.');
		expect(await passkeyRow(intruder, authenticator.credentialId)).toEqual([]);
		expect(await passkeyPointer(authenticator.credentialId)).toBe(owner);
		expect((await security(intruderSession.token)).methods.passkeys).toBe(0);
	});

	it('refuses an answer that names a different passkey than the one the authenticator made', async () => {
		const owner = uniqueUsername('pkclaimo');
		const intruder = uniqueUsername('pkclaimi');
		const ownerSession = await signup(owner);
		const intruderSession = await signup(intruder);
		const ownerKey = await createTestAuthenticator();
		await addPasskey(ownerSession.token, ownerKey);
		const intruderKey = await createTestAuthenticator();
		const unclaimed = await createTestAuthenticator();

		for (const claimed of [ownerKey.credentialId, unclaimed.credentialId]) {
			const { challenge } = await registrationOptions(intruderSession.token);
			const credential = await intruderKey.register({ ...SITE, challenge, claimCredentialId: claimed });
			const response = await call('POST', '/accounts/passkeys/register/verify', { token: intruderSession.token, body: { credential } });
			await expectError(response, 400, 'PASSKEY_FAILED');
		}
		expect(await passkeyPointer(ownerKey.credentialId)).toBe(owner);
		expect(await passkeyPointer(unclaimed.credentialId)).toBeNull();
		expect(await passkeyPointer(intruderKey.credentialId)).toBeNull();
		expect((await security(intruderSession.token)).methods.passkeys).toBe(0);
	});

	it('refuses the same passkey twice on one account', async () => {
		const username = uniqueUsername('pktwice');
		const { token } = await signup(username);
		const authenticator = await createTestAuthenticator();
		await addPasskey(token, authenticator);
		await expectError(await tryAddPasskey(token, authenticator), 400, 'INVALID_INPUT');
		expect((await security(token)).methods.passkeys).toBe(1);
		expect(await passkeyPointer(authenticator.credentialId)).toBe(username);
	});

	it('holds at most ten passkeys', async () => {
		const { token } = await signup(uniqueUsername('pkmany'));
		for (let count = 0; count < 10; count += 1) await addPasskey(token, await createTestAuthenticator());
		await expectError(await call('POST', '/accounts/passkeys/register/options', { token }), 400, 'INVALID_INPUT');
	});
});

describe('signing in with a passkey', () => {
	it('asks for any passkey of this site, with no username', async () => {
		const answer: PasskeyLoginOptionsResponse = await loginOptions();
		expect(answer.challengeId).toMatch(/^[A-Za-z0-9_-]{22}$/);
		expect(answer.options).toMatchObject({ rpId: SITE.rpId, allowCredentials: [], userVerification: 'preferred', timeout: 5 * MINUTE_MS });
		expect(answer.options.challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
		// Nothing is stored per request: the challenge is signed, not kept (security finding F6).
		const stored = await runInDurableObject(env.SIGN_IN.getByName(`challenge:${answer.challengeId}`), (_instance, state) => [
			...state.storage.kv.list(),
		]);
		expect(stored).toEqual([]);
		const again = await loginOptions();
		expect(again.challengeId).not.toBe(answer.challengeId);
		expect(again.options.challenge).not.toBe(answer.options.challenge);
	});

	it('signs in, starts a fresh session and counts the use, but remembers no browser (R3-ATK-2)', async () => {
		const username = uniqueUsername('pklogin');
		const { token } = await signup(username);
		const authenticator = await createTestAuthenticator();
		await addPasskey(token, authenticator);
		const device = browserId();

		const before = Date.now();
		const session = await signInWithPasskey(authenticator, { counter: 1, userHandle: await webAuthnUserId(username), device });
		expect(session.token.startsWith(`${username}.`)).toBe(true);
		expect(session.profile.username).toBe(username);
		expect(await security(session.token)).toMatchObject<Partial<AccountSecurityView>>({ freshSignIn: true, sessionCount: 2 });
		expect((await getMe(session.token)).username).toBe(username);
		const [row] = await passkeyRow(username, authenticator.credentialId);
		expect(row?.counter).toBe(1);
		expect(row?.last_used_at_ms).toBeGreaterThanOrEqual(before);
		// Only a browser that proved the password skips the account-wide lock.
		expect(await countKnownBrowsers(username)).toBe(0);
	});

	it('accepts an answer without a user handle, and refuses one naming another user', async () => {
		const username = uniqueUsername('pkhandle');
		const { token } = await signup(username);
		const authenticator = await createTestAuthenticator();
		await addPasskey(token, authenticator);

		expect((await trySignInWithPasskey(authenticator, { counter: 0, userHandle: null })).status).toBe(200);
		await expectError(await trySignInWithPasskey(authenticator, { counter: 0, userHandle: 'c29tZW9uZS1lbHNl' }), 400, 'PASSKEY_FAILED');
	});

	it('refuses an answer made for another origin or another site', async () => {
		const username = uniqueUsername('pkwrong');
		const { token } = await signup(username);
		const authenticator = await createTestAuthenticator();
		await addPasskey(token, authenticator);
		const userHandle = await webAuthnUserId(username);

		await expectError(
			await trySignInWithPasskey(authenticator, { counter: 1, userHandle, site: { ...SITE, origin: EVIL_SITE.origin } }),
			400,
			'PASSKEY_FAILED',
		);
		await expectError(
			await trySignInWithPasskey(authenticator, { counter: 1, userHandle, site: { ...SITE, rpId: EVIL_SITE.rpId } }),
			400,
			'PASSKEY_FAILED',
		);
		const [row] = await passkeyRow(username, authenticator.credentialId);
		expect(row).toMatchObject({ counter: 0, last_used_at_ms: null });
	});

	it('refuses a signature from a different key that claims the passkey', async () => {
		const username = uniqueUsername('pkforge');
		const { token } = await signup(username);
		const owner = await createTestAuthenticator();
		await addPasskey(token, owner);
		const stranger = await createTestAuthenticator();
		const forged = await trySignInWithPasskey(stranger, {
			counter: 50,
			userHandle: await webAuthnUserId(username),
			claimCredentialId: owner.credentialId,
		});
		await expectError(forged, 400, 'PASSKEY_FAILED');
	});

	it('signs in once per challenge, and an answer that failed does not use it up', async () => {
		const username = uniqueUsername('pkreplay');
		const { token } = await signup(username);
		const authenticator = await createTestAuthenticator();
		await addPasskey(token, authenticator);
		const userHandle = await webAuthnUserId(username);

		const { challengeId, options } = await loginOptions();
		expect((await sendSignIn(authenticator, challengeId, options.challenge, { counter: 1, userHandle })).status).toBe(200);
		const replay = await sendSignIn(authenticator, challengeId, options.challenge, { counter: 2, userHandle });
		expect((await expectError(replay, 400, 'PASSKEY_FAILED')).error).toBe('That took too long. Try again.');

		// An answer signed for another site signs nobody in; the right one still can.
		const second = await loginOptions();
		const phished = await sendSignIn(authenticator, second.challengeId, second.options.challenge, {
			counter: 3,
			userHandle,
			site: { ...SITE, origin: EVIL_SITE.origin },
		});
		await expectError(phished, 400, 'PASSKEY_FAILED');
		expect((await sendSignIn(authenticator, second.challengeId, second.options.challenge, { counter: 3, userHandle })).status).toBe(200);
	});

	it('refuses a challenge it did not issue, or one pushed past its expiry', async () => {
		const username = uniqueUsername('pkforge');
		const { token } = await signup(username);
		const authenticator = await createTestAuthenticator();
		await addPasskey(token, authenticator);
		const userHandle = await webAuthnUserId(username);
		const { challengeId, options } = await loginOptions();

		// The challenge under another issued id, under a made-up id, and under its own id with an hour more to live.
		const other = await loginOptions();
		await expectError(
			await sendSignIn(authenticator, other.challengeId, options.challenge, { counter: 1, userHandle }),
			400,
			'PASSKEY_FAILED',
		);
		await expectError(
			await sendSignIn(authenticator, 'A'.repeat(22), options.challenge, { counter: 1, userHandle }),
			400,
			'PASSKEY_FAILED',
		);
		const bytes = decodeBase64Url(challengeId);
		if (bytes === null) throw new Error('the challenge id should be base64url');
		let expiresAtMs = Date.now() + 65 * MINUTE_MS;
		for (let index = bytes.length - 1; index >= 10; index -= 1) {
			bytes[index] = expiresAtMs % 256;
			expiresAtMs = Math.floor(expiresAtMs / 256);
		}
		await expectError(
			await sendSignIn(authenticator, encodeBase64Url(bytes), options.challenge, { counter: 1, userHandle }),
			400,
			'PASSKEY_FAILED',
		);
		expect((await sendSignIn(authenticator, challengeId, options.challenge, { counter: 1, userHandle })).status).toBe(200);
	});

	it('refuses a challenge older than five minutes', async () => {
		const username = uniqueUsername('pkexpire');
		const { token } = await signup(username);
		const authenticator = await createTestAuthenticator();
		await addPasskey(token, authenticator);
		const old = await issueLoginChallenge(env, Date.now() - 5 * MINUTE_MS - 1_000);
		const late = await sendSignIn(authenticator, old.challengeId, old.challenge, {
			counter: 1,
			userHandle: await webAuthnUserId(username),
		});
		await expectError(late, 400, 'PASSKEY_FAILED');
		const fresh = await issueLoginChallenge(env);
		expect(
			(await sendSignIn(authenticator, fresh.challengeId, fresh.challenge, { counter: 1, userHandle: await webAuthnUserId(username) }))
				.status,
		).toBe(200);
	});

	it('refuses a counter that goes backwards or stands still once it has counted', async () => {
		const username = uniqueUsername('pkcount');
		const { token } = await signup(username);
		const authenticator = await createTestAuthenticator();
		await addPasskey(token, authenticator);
		const userHandle = await webAuthnUserId(username);

		await signInWithPasskey(authenticator, { counter: 5, userHandle });
		await expectError(await trySignInWithPasskey(authenticator, { counter: 3, userHandle }), 400, 'PASSKEY_FAILED');
		await expectError(await trySignInWithPasskey(authenticator, { counter: 5, userHandle }), 400, 'PASSKEY_FAILED');
		expect((await passkeyRow(username, authenticator.credentialId))[0]?.counter).toBe(5);
		await signInWithPasskey(authenticator, { counter: 6, userHandle });
		expect((await passkeyRow(username, authenticator.credentialId))[0]?.counter).toBe(6);
	});

	it('lets a passkey that never counts (counter always 0) sign in every time', async () => {
		const username = uniqueUsername('pkzero');
		const { token } = await signup(username);
		const authenticator = await createTestAuthenticator();
		await addPasskey(token, authenticator);
		const userHandle = await webAuthnUserId(username);
		await signInWithPasskey(authenticator, { counter: 0, userHandle });
		await signInWithPasskey(authenticator, { counter: 0, userHandle });
	});

	it('does not know a passkey no account added', async () => {
		const stranger = await createTestAuthenticator();
		const refused = await trySignInWithPasskey(stranger, { counter: 1, userHandle: null });
		expect((await expectError(refused, 401, 'INVALID_CREDENTIALS')).error).toContain('That passkey isn’t linked to an account here');
	});

	it('treats a pointer whose account no longer lists the passkey as unknown, and removes it', async () => {
		const username = uniqueUsername('pkstale');
		const { token } = await signup(username);
		const authenticator = await createTestAuthenticator();
		await addPasskey(token, authenticator);
		// As if removing the passkey had failed to remove its pointer.
		await accountSql(username, (sql) => sql.exec(`DELETE FROM passkeys`));
		expect(await passkeyPointer(authenticator.credentialId)).toBe(username);

		await expectError(await trySignInWithPasskey(authenticator, { counter: 1, userHandle: null }), 401, 'INVALID_CREDENTIALS');
		expect(await passkeyPointer(authenticator.credentialId)).toBeNull();
	});

	it('refuses an answer that is not a passkey answer, and the challenge still works afterwards', async () => {
		const username = uniqueUsername('pkbadans');
		const { token } = await signup(username);
		const authenticator = await createTestAuthenticator();
		await addPasskey(token, authenticator);
		const { challengeId, options } = await loginOptions();
		const response = await call('POST', '/accounts/passkeys/login/verify', { body: { challengeId, credential: { id: 'x' } } });
		expect(response.status).toBe(400);
		expect((await readJson<AccountErrorBody>(response)).code).toBe('INVALID_INPUT');
		const signedIn = await sendSignIn(authenticator, challengeId, options.challenge, {
			counter: 1,
			userHandle: await webAuthnUserId(username),
		});
		expect(signedIn.status).toBe(200);
	});
});

describe('passkeys in local development', () => {
	const LOCAL = { origin: 'http://localhost:3000', rpId: 'localhost' };

	it('work from http://localhost with developer tools on', async () => {
		const username = uniqueUsername('pklocal');
		const { token } = await signup(username);
		const authenticator = await createTestAuthenticator();
		const headers = { Origin: LOCAL.origin, Authorization: `Bearer ${token}` };

		const optionsResponse = await fetchWith({ DEV_TOOLS: 'true' }, 'POST', '/accounts/passkeys/register/options', { headers });
		expect(optionsResponse.status).toBe(200);
		const { options } = await readJson<{ options: { challenge: string; rp: { id: string } } }>(optionsResponse);
		expect(options.rp.id).toBe('localhost');
		const credential = await authenticator.register({ ...LOCAL, challenge: options.challenge });
		const verified = await fetchWith({ DEV_TOOLS: 'true' }, 'POST', '/accounts/passkeys/register/verify', {
			headers: { ...headers, 'Content-Type': 'application/json' },
			body: JSON.stringify({ credential }),
		});
		expect(verified.status).toBe(201);
	});

	it('are refused for localhost without developer tools', async () => {
		const username = uniqueUsername('pkprod');
		const { token } = await signup(username);
		const authenticator = await createTestAuthenticator();
		const fromLocalhost = await fetchWith({}, 'POST', '/accounts/passkeys/login/options', { headers: { Origin: LOCAL.origin } });
		expect(fromLocalhost.status).toBe(403);
		await expectError(await tryAddPasskey(token, authenticator, { site: LOCAL }), 400, 'PASSKEY_FAILED');
	});

	it('answer 404 while WEBAUTHN_RP_ID is not set', async () => {
		const off = await fetchWith({ WEBAUTHN_RP_ID: '' }, 'POST', '/accounts/passkeys/login/options');
		expect(off.status).toBe(404);
		expect((await readJson<AccountErrorBody>(off)).error).toBe('Passkeys aren’t switched on for this server yet.');
	});
});
