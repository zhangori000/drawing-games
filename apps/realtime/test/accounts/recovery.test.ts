import type { AccountSecurityView } from '@drawing-games/protocol';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { ACCOUNT_LIMITS } from '../../src/accounts/limits';
import { replaceAccountOutsideChecksForTests } from '../../src/accounts/outside-checks';
import { writePassword } from '../../src/accounts/account-store';
import { hashPassword } from '../../src/accounts/crypto';
import { deviceKey } from '../../src/device';
import type { TurnstileOutcome } from '../../src/turnstile';
import {
	createTestGoogleKey,
	googleCall,
	linkGoogle,
	newSub,
	signupWithGoogle,
	trustGoogleKeys,
	tryGoogle,
	type TestGoogleKey,
} from './google-helpers';
import { browserId, call, expectError, getMe, PASSWORD, readJson, signup, uniqueUsername, type SessionBody } from './helpers';
import { accountSql, addPasskey, makeSessionStale, signInWithPasskey, trySignInWithPasskey, webAuthnUserId } from './passkey-helpers';
import { createTestAuthenticator } from './test-authenticator';

const NEW_PASSWORD = 'a brand new secret';

let key: TestGoogleKey;
let restoreKeys: () => void;
const restores: (() => void)[] = [];

beforeAll(async () => {
	key = await createTestGoogleKey();
	restoreKeys = trustGoogleKeys(key);
});

afterAll(() => restoreKeys());

afterEach(() => {
	for (const restore of restores.splice(0).reverse()) restore();
});

function uniqueAddress(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(2));
	return `100.${64 + ((bytes[0] ?? 0) % 64)}.${bytes[1] ?? 0}.${1 + Math.floor(Math.random() * 250)}`;
}

async function signIn(
	username: string,
	password = PASSWORD,
	extra: { device?: string; turnstileToken?: string } = {},
): Promise<SessionBody> {
	const { turnstileToken, device } = extra;
	const response = await call('POST', '/accounts/session', {
		body: turnstileToken === undefined ? { username, password } : { username, password, turnstileToken },
		address: uniqueAddress(),
		...(device === undefined ? {} : { device }),
	});
	expect(response.status).toBe(200);
	return readJson<SessionBody>(response);
}

async function changePassword(token: string, body: Record<string, string>): Promise<Response> {
	return call('POST', '/accounts/me/password', { token, body, address: uniqueAddress() });
}

describe('getting the account back after someone else signed in', () => {
	it('a password change signs out every other device, and the owner can remove what they added at once', async () => {
		const username = uniqueUsername('rcvlist');
		const { token: owner } = await signup(username);
		const thief = await signIn(username);
		const thiefKey = await createTestAuthenticator();
		const [added] = (await addPasskey(thief.token, thiefKey, { nickname: 'iPhone' })).passkeys;
		if (added === undefined) throw new Error('the passkey should be listed');
		await linkGoogle(key, newSub(), thief.token);

		const changed = await changePassword(owner, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
		expect(changed.status).toBe(200);
		// The answer is the security view, so the web app names the ways in that
		// still work, and the owner's new token beside it (decision t).
		const after = await readJson<AccountSecurityView & { token: string }>(changed);
		expect(after).toEqual({
			methods: { password: true, passkeys: 1, google: true },
			sessionCount: 1,
			freshSignIn: true,
			masterKeySignIn: true,
			token: expect.any(String),
		});
		await expectError(await call('GET', '/accounts/me', { token: thief.token }), 401, 'UNAUTHORIZED');
		await expectError(await call('GET', '/accounts/me', { token: owner }), 401, 'UNAUTHORIZED');

		// The change counts as a fresh sign-in with the password, so removing needs nothing more.
		expect((await call('DELETE', `/accounts/passkeys/${added.id}`, { token: after.token })).status).toBe(200);
		expect((await googleCall('DELETE', '/accounts/me/google', { token: after.token })).status).toBe(200);
		await expectError(
			await trySignInWithPasskey(thiefKey, { counter: 5, userHandle: await webAuthnUserId(username) }),
			401,
			'INVALID_CREDENTIALS',
		);
	});

	it('signing out other devices ends the other sessions and answers with the security view', async () => {
		const username = uniqueUsername('rcvout');
		const { token: owner } = await signup(username);
		const thief = await signIn(username);
		await addPasskey(thief.token, await createTestAuthenticator(), { nickname: 'Theirs' });

		const response = await call('POST', '/accounts/me/sign-out-others', { token: owner });
		expect(response.status).toBe(200);
		expect(await readJson<AccountSecurityView>(response)).toEqual({
			methods: { password: true, passkeys: 1, google: false },
			sessionCount: 1,
			freshSignIn: true,
			masterKeySignIn: true,
		});
		await expectError(await call('GET', '/accounts/me', { token: thief.token }), 401, 'UNAUTHORIZED');
	});

	it('a sign-in again with a passkey added in an earlier session of this browser may remove the password, typed again', async () => {
		const username = uniqueUsername('rcvagain');
		const { token } = await signup(username);
		const passkey = await createTestAuthenticator();
		await addPasskey(token, passkey);
		// Sign in again, as the web app does when a change needs a recent sign-in.
		const again = await signInWithPasskey(passkey, { counter: 1, userHandle: await webAuthnUserId(username) });
		await call('DELETE', '/accounts/session', { token });
		// Only the password itself can remove the password (decision t).
		await expectError(await call('DELETE', '/accounts/me/password', { token: again.token, body: {} }), 400, 'INVALID_INPUT');
		const removed = await call('DELETE', '/accounts/me/password', { token: again.token, body: { currentPassword: PASSWORD } });
		expect(removed.status).toBe(200);
	});

	it('changing the password from a Google sign-in leaves a password sign-in able to remove other ways in (security finding LD2)', async () => {
		const username = uniqueUsername('rcvgpw');
		const sub = newSub();
		const { token: phone } = await signupWithGoogle(key, sub, username);
		expect((await changePassword(phone, { newPassword: NEW_PASSWORD })).status).toBe(200);
		const [passkey] = (await addPasskey(phone, await createTestAuthenticator(), { nickname: 'Unknown' })).passkeys;
		if (passkey === undefined) throw new Error('the passkey should be listed');

		const laptop = await readJson<SessionBody>(await tryGoogle(key, sub));
		const changed = await changePassword(laptop.token, { currentPassword: NEW_PASSWORD, newPassword: 'another new secret' });
		expect(changed.status).toBe(200);
		// The change typed the password, the master key now, so the new session counts as signed in with it.
		const { token: rotated } = await readJson<{ token: string }>(changed);
		expect((await call('DELETE', `/accounts/passkeys/${passkey.id}`, { token: rotated })).status).toBe(200);
	});
});

describe('unlinking Google (security finding F3)', () => {
	it('signs out every other device and forgets every other browser, like removing a passkey', async () => {
		const username = uniqueUsername('rcvgun');
		const here = browserId();
		const created = await call('POST', '/accounts', { body: { username, password: PASSWORD }, device: here });
		expect(created.status).toBe(201);
		const { token } = await readJson<SessionBody>(created);
		const sub = newSub();
		await linkGoogle(key, sub, token);
		const viaGoogle = await readJson<SessionBody>(await tryGoogle(key, sub));
		const elsewhere = await signIn(username, PASSWORD, { device: browserId() });

		const unlinked = await googleCall('DELETE', '/accounts/me/google', { token, device: here });
		expect(unlinked.status).toBe(200);
		expect(await readJson<AccountSecurityView>(unlinked)).toMatchObject({ methods: { google: false }, sessionCount: 1 });
		await getMe(token);
		await expectError(await call('GET', '/accounts/me', { token: viaGoogle.token }), 401, 'UNAUTHORIZED');
		await expectError(await call('GET', '/accounts/me', { token: elsewhere.token }), 401, 'UNAUTHORIZED');
		const known = await accountSql(username, (sql) => sql.exec<{ device_key: string }>(`SELECT device_key FROM known_browsers`).toArray());
		const hereKey = await deviceKey(new Request('https://example.com', { headers: { 'X-Device': here } }));
		expect(known.map((row) => row.device_key)).toEqual([hereKey]);
	});
});

describe('adding a password to an account that has none', () => {
	it('needs a fresh sign-in and passes the leak check, and the password then signs in', async () => {
		const username = uniqueUsername('rcvadd');
		const { token } = await signupWithGoogle(key, newSub(), username);
		const asked: string[] = [];
		restores.push(
			replaceAccountOutsideChecksForTests({
				leakedPassword: async (password) => {
					asked.push(password);
					return password === 'password123' ? 'leaked' : 'not-found';
				},
			}),
		);
		await expectError(await changePassword(token, { newPassword: 'password123' }), 400, 'PASSWORD_LEAKED');
		await expectError(await changePassword(token, { newPassword: 'short' }), 400, 'INVALID_INPUT');

		const added = await changePassword(token, { newPassword: NEW_PASSWORD });
		expect(added.status).toBe(200);
		expect(await readJson<AccountSecurityView>(added)).toMatchObject({ methods: { password: true, google: true } });
		expect(asked).toEqual(['password123', NEW_PASSWORD]);
		await signIn(username, NEW_PASSWORD);
		// It signs nobody out.
		await getMe(token);
	});

	it('asks a stale session to sign in again, and an account with a password for the current one', async () => {
		const username = uniqueUsername('rcvaddst');
		const { token } = await signupWithGoogle(key, newSub(), username);
		await makeSessionStale(username, token);
		// Google is the master key, and a new password would take its place (decision t).
		const stale = await expectError(await changePassword(token, { newPassword: NEW_PASSWORD }), 403, 'MASTER_KEY_REQUIRED');
		expect(stale.error).toBe('To do this, sign in again with Google.');

		const withPassword = uniqueUsername('rcvaddpw');
		const { token: other } = await signup(withPassword);
		const missing = await expectError(await changePassword(other, { newPassword: NEW_PASSWORD }), 400, 'INVALID_INPUT');
		expect(missing.error).toBe('Type your current password too.');
	});

	it('lets a sign-in with that password remove other ways in, like any other sign-in', async () => {
		const username = uniqueUsername('rcvaddwt');
		const { token } = await signupWithGoogle(key, newSub(), username);
		await addPasskey(token, await createTestAuthenticator());
		expect((await changePassword(token, { newPassword: NEW_PASSWORD })).status).toBe(200);

		const withPassword = await signIn(username, NEW_PASSWORD);
		expect((await googleCall('DELETE', '/accounts/me/google', { token: withPassword.token })).status).toBe(200);
	});
});

describe('the account-wide lock and the human check (security finding LD1)', () => {
	it('makes every unknown browser wait it out, even with a passed check, and a known browser still gets in', async () => {
		const username = uniqueUsername('rcvlock');
		const owner = browserId();
		expect((await call('POST', '/accounts', { body: { username, password: PASSWORD }, device: owner })).status).toBe(201);
		await accountSql(username, (sql) => {
			for (let failure = 0; failure < ACCOUNT_LIMITS.maxFailedLoginsAcrossAddresses; failure += 1) {
				sql.exec(`INSERT INTO failed_logins (at_ms, client_key) VALUES (?, ?)`, Date.now(), `v4:198.18.${failure % 200}.1`);
			}
		});
		restores.push(
			replaceAccountOutsideChecksForTests({
				turnstile: () => ({ verify: async (token): Promise<TurnstileOutcome> => (token === 'human' ? 'passed' : 'failed') }),
			}),
		);

		// A fresh network, a fresh browser and a solved check, with the right
		// password: still no try. The budget of tries this replaced was kept in
		// memory and reset whenever the object went idle.
		for (const turnstileToken of ['human', 'human', 'not-a-person']) {
			const stopped = await call('POST', '/accounts/session', {
				body: { username, password: PASSWORD, turnstileToken },
				address: uniqueAddress(),
				device: browserId(),
			});
			const refused = await expectError(stopped, 429, 'RATE_LIMITED');
			expect(refused.error).toMatch(
				/^Someone has been trying to guess this account’s password\. Try again in \d+ minutes?, or log in with a passkey or Google\.$/,
			);
			expect(Number(stopped.headers.get('Retry-After'))).toBeGreaterThan(0);
		}
		// Nothing was counted for those, so the lock lifts on time.
		const failures = await accountSql(
			username,
			(sql) => sql.exec<{ count: number }>(`SELECT count(*) AS count FROM failed_logins`).one().count,
		);
		expect(failures).toBe(ACCOUNT_LIMITS.maxFailedLoginsAcrossAddresses);
		await signIn(username, PASSWORD, { device: owner });
	});
});

describe('passwords that fall short of the rules for new ones', () => {
	it('sign in with a warning to change them: too short, or found in a leak', async () => {
		const username = uniqueUsername('rcvwarn');
		await signup(username);
		const plain = await signIn(username);
		expect(plain).not.toHaveProperty('passwordWarning');

		const shortOne = await hashPassword('sixsix');
		await accountSql(username, (sql) => writePassword(sql, shortOne));
		expect((await signIn(username, 'sixsix')) as SessionBody & { passwordWarning?: string }).toMatchObject({
			passwordWarning: 'too-short',
		});

		const checked: string[] = [];
		restores.push(
			replaceAccountOutsideChecksForTests({
				leakedPassword: async (password) => {
					checked.push(password);
					return password === PASSWORD ? 'leaked' : 'not-found';
				},
			}),
		);
		const leakedOne = await hashPassword(PASSWORD);
		await accountSql(username, (sql) => writePassword(sql, leakedOne));
		expect((await signIn(username)) as SessionBody & { passwordWarning?: string }).toMatchObject({ passwordWarning: 'leaked' });
		expect(checked).toEqual([PASSWORD]);
		// A wrong password never reaches the leak check.
		const wrong = await call('POST', '/accounts/session', { body: { username, password: 'not it at all' }, address: uniqueAddress() });
		await expectError(wrong, 401, 'INVALID_CREDENTIALS');
		expect(checked).not.toContain('not it at all');
	});
});
