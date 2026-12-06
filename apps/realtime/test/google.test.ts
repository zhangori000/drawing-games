import type { AccountSecurityView } from '@drawing-games/protocol';
import { env, evictDurableObject, runInDurableObject } from 'cloudflare:test';
import { errors } from 'jose';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { remoteGoogleKeySet } from '../src/accounts/google';
import { replaceAccountOutsideChecksForTests } from '../src/accounts/outside-checks';
import { migrateAccountSchema } from '../src/accounts/schema';
import { signInPointer } from '../src/sign-in/sign-in-pointer';
import type { TurnstileOutcome } from '../src/turnstile';
import {
	createTestGoogleKey,
	GOOGLE_CLIENT_ID,
	googleCall,
	googlePointer,
	googleToken,
	linkGoogle,
	newNonce,
	newSub,
	postGoogle,
	signupWithGoogle,
	trustGoogleKeys,
	tryGoogle,
	type TestGoogleKey,
} from './accounts/google-helpers';
import {
	actorStub,
	browserId,
	call,
	expectError,
	getMe,
	login,
	PASSWORD,
	readJson,
	signup,
	uniqueUsername,
	type SessionBody,
} from './accounts/helpers';
import { accountSql, addPasskey, makeSessionStale, security } from './accounts/passkey-helpers';
import { createTestAuthenticator } from './accounts/test-authenticator';

let key: TestGoogleKey;
let restoreKeys: () => void;

beforeAll(async () => {
	key = await createTestGoogleKey();
	restoreKeys = trustGoogleKeys(key);
});

afterAll(() => restoreKeys());

async function session(response: Response, status = 200): Promise<SessionBody> {
	expect(response.status).toBe(status);
	return readJson<SessionBody>(response);
}

/** Sends a token built with these claims for a new Google account, expecting GOOGLE_FAILED. */
async function expectRefusedToken(claims: Record<string, unknown>, signWith?: TestGoogleKey): Promise<void> {
	const nonce = newNonce();
	const credential = await googleToken(key, { sub: newSub(), nonce, claims, ...(signWith === undefined ? {} : { signWith }) });
	await expectError(await postGoogle({ credential, nonce, username: uniqueUsername('gbad') }), 400, 'GOOGLE_FAILED');
}

describe('Sign in with Google switched off', () => {
	it('answers 404 on both routes while GOOGLE_CLIENT_ID is empty', async () => {
		const nonce = newNonce();
		const credential = await googleToken(key, { sub: newSub(), nonce });
		const { token } = await signup(uniqueUsername('goff'));

		// wrangler.jsonc ships it empty, as the real Worker runs until the owner sets it.
		await expectError(await call('POST', '/accounts/google', { body: { credential, nonce } }), 404, 'NOT_FOUND');
		await expectError(await call('DELETE', '/accounts/me/google', { token }), 404, 'NOT_FOUND');
		await expectError(await postGoogle({ credential, nonce }, { clientId: '   ' }), 404, 'NOT_FOUND');
		expect((await googleCall('GET', '/accounts/google')).status).toBe(405);
	});
});

describe('signing in with Google', () => {
	it('asks for a username for a Google account no account knows, and makes nothing', async () => {
		const sub = newSub();
		const response = await tryGoogle(key, sub);

		expect(response.status).toBe(200);
		expect(await readJson(response)).toEqual({ needsUsername: true });
		expect(await googlePointer(sub)).toBeNull();
	});

	it('makes an account with Google as its only way in, named by the username', async () => {
		const username = uniqueUsername('gnew');
		const sub = newSub();
		const created = await signupWithGoogle(key, sub, username);

		expect(created.profile).toMatchObject({ username, displayName: username });
		expect(await security(created.token)).toEqual({
			methods: { password: false, passkeys: 0, google: true },
			sessionCount: 1,
			freshSignIn: true,
			masterKeySignIn: true,
		});
		expect(await googlePointer(sub)).toBe(username);
		// Only Google's account number is kept: not the email, not the name.
		const stored = await accountSql(username, (sql) => sql.exec(`SELECT * FROM account`).toArray());
		expect(stored).toHaveLength(1);
		expect(stored[0]).toMatchObject({ google_sub: sub, password_hash: '' });
		expect(JSON.stringify(stored)).not.toMatch(/example\.com|Real Name/);
		// No password to guess: a password sign-in fails like a wrong one.
		await expectError(await login(username, PASSWORD), 401, 'INVALID_CREDENTIALS');
	});

	it('signs in to the linked account with a fresh sign-in, and remembers no browser (R3-ATK-2)', async () => {
		const username = uniqueUsername('gsignin');
		const sub = newSub();
		const device = browserId();
		const signupNonce = newNonce();
		await session(
			await postGoogle({ credential: await googleToken(key, { sub, nonce: signupNonce }), nonce: signupNonce, username }, { device }),
			201,
		);

		const nonce = newNonce();
		const signedIn = await session(await postGoogle({ credential: await googleToken(key, { sub, nonce }), nonce }, { device }));

		expect(signedIn.profile.username).toBe(username);
		expect((await getMe(signedIn.token)).username).toBe(username);
		expect(await security(signedIn.token)).toMatchObject({ sessionCount: 2, freshSignIn: true });
		const known = await accountSql(
			username,
			(sql) => sql.exec<{ count: number }>(`SELECT count(*) AS count FROM known_browsers`).one().count,
		);
		// Only a browser that proved the password skips the account-wide lock.
		expect(known).toBe(0);
	});

	it('keys on the account number, never the email', async () => {
		const username = uniqueUsername('gemail');
		const sub = newSub();
		await signupWithGoogle(key, sub, username);

		const nonce = newNonce();
		const renamed = await googleToken(key, { sub, nonce, claims: { email: 'new-address@example.org' } });
		expect((await session(await postGoogle({ credential: renamed, nonce }))).profile.username).toBe(username);

		const sameEmailOtherAccount = await tryGoogle(key, newSub());
		expect(await readJson(sameEmailOtherAccount)).toEqual({ needsUsername: true });
	});

	it('signs in to the linked account even when a username comes along', async () => {
		const username = uniqueUsername('gtwice');
		const sub = newSub();
		await signupWithGoogle(key, sub, username);

		const again = await session(await tryGoogle(key, sub, { username: uniqueUsername('gother') }));
		expect(again.profile.username).toBe(username);
	});

	it('refuses a username that is taken, or not allowed as a name, and links nothing', async () => {
		const taken = uniqueUsername('gtaken');
		await signup(taken);
		const sub = newSub();

		await expectError(await tryGoogle(key, sub, { username: taken }), 409, 'USERNAME_TAKEN');
		expect(await googlePointer(sub)).toBeNull();
		const unkind = await expectError(
			await tryGoogle(key, sub, { username: `shit_${uniqueUsername('x').slice(-8)}` }),
			400,
			'INVALID_INPUT',
		);
		expect(unkind.error).toBe('That username isn’t allowed here. Pick a different one.');
		await expectError(await tryGoogle(key, sub, { username: 'no' }), 400, 'INVALID_INPUT');
		expect(await googlePointer(sub)).toBeNull();
		expect(await readJson(await tryGoogle(key, sub))).toEqual({ needsUsername: true });
	});

	it('lets only one account have a Google account when two sign-ups race', async () => {
		const sub = newSub();
		const [first, second] = await Promise.all([
			tryGoogle(key, sub, { username: uniqueUsername('grace') }),
			tryGoogle(key, sub, { username: uniqueUsername('grace') }),
		]);
		expect([first.status, second.status].sort()).toEqual([201, 409]);
		const loser = first.status === 409 ? first : second;
		expect((await readJson<{ code: string }>(loser)).code).toBe('GOOGLE_IN_USE');
	});

	it('asks for the quick human check to make an account, never to sign in or to ask for a username', async () => {
		const actions: (string | undefined)[] = [];
		const undo = replaceAccountOutsideChecksForTests({
			turnstile: () => ({
				verify: async (token, _remoteIp, action): Promise<TurnstileOutcome> => {
					actions.push(action);
					return token === 'human' ? 'passed' : 'failed';
				},
			}),
		});
		try {
			const sub = newSub();
			const username = uniqueUsername('ghuman');
			expect(await readJson(await tryGoogle(key, sub))).toEqual({ needsUsername: true });
			await expectError(await tryGoogle(key, sub, { username }), 403, 'TURNSTILE_REQUIRED');
			await expectError(await tryGoogle(key, sub, { username, turnstileToken: 'script' }), 403, 'TURNSTILE_REQUIRED');
			expect(await googlePointer(sub)).toBeNull();
			const tables = await accountSql(username, (sql) => sql.exec(`SELECT name FROM sqlite_master WHERE name = 'account'`).toArray());
			expect(tables).toHaveLength(0);

			const created = await session(await tryGoogle(key, sub, { username, turnstileToken: 'human' }), 201);
			expect(created.profile.username).toBe(username);
			expect(actions).toEqual(['signup', 'signup', 'signup']);
			// Signing in to the account it made later needs no check.
			expect((await session(await tryGoogle(key, sub))).profile.username).toBe(username);
			expect(actions).toHaveLength(3);
		} finally {
			undo();
		}
	});

	it('treats a pointer whose account no longer lists the Google account as no link, and removes it', async () => {
		const owner = uniqueUsername('gstale');
		await signup(owner);
		const sub = newSub();
		expect(await signInPointer(env, 'google', sub).link(owner)).toBe('linked');

		expect(await readJson(await tryGoogle(key, sub))).toEqual({ needsUsername: true });
		expect(await googlePointer(sub)).toBeNull();
		const username = uniqueUsername('gfresh');
		await signupWithGoogle(key, sub, username);
		expect(await googlePointer(sub)).toBe(username);
	});
});

describe('checking Google’s token', () => {
	it('accepts either of Google’s issuer spellings, and a token up to 60 s past expiry', async () => {
		const nowS = Math.floor(Date.now() / 1000);
		for (const claims of [{ iss: 'accounts.google.com' }, { iss: 'https://accounts.google.com' }, { exp: nowS - 30 }]) {
			const nonce = newNonce();
			const credential = await googleToken(key, { sub: newSub(), nonce, claims });
			expect(await readJson(await postGoogle({ credential, nonce }))).toEqual({ needsUsername: true });
		}
	});

	it('refuses a token for another app', async () => {
		await expectRefusedToken({ aud: 'someone-else.apps.googleusercontent.com' });
		await expectRefusedToken({ aud: [GOOGLE_CLIENT_ID, 'someone-else.apps.googleusercontent.com'] });
	});

	it('refuses a token that Google did not issue', async () => {
		await expectRefusedToken({ iss: 'https://evil.example.com' });
		await expectRefusedToken({ iss: 'http://accounts.google.com' });
	});

	it('refuses an expired token, beyond the minute of clock tolerance', async () => {
		const nowS = Math.floor(Date.now() / 1000);
		await expectRefusedToken({ iat: nowS - 3700, exp: nowS - 90 });
		await expectRefusedToken({ exp: undefined });
	});

	it('refuses a bad signature and a key Google never published', async () => {
		const impostor = await createTestGoogleKey(key.kid);
		await expectRefusedToken({}, impostor);

		const unpublished = await createTestGoogleKey();
		const nonce = newNonce();
		const credential = await googleToken(unpublished, { sub: newSub(), nonce });
		await expectError(await postGoogle({ credential, nonce }), 400, 'GOOGLE_FAILED');

		const [header, payload] = (await googleToken(key, { sub: newSub(), nonce })).split('.');
		await expectError(await postGoogle({ credential: `${header}.${payload}.c2lnbmF0dXJl`, nonce }), 400, 'GOOGLE_FAILED');
	});

	it('refuses a token whose nonce is not the hash of the one this browser sends', async () => {
		const sub = newSub();
		const nonce = newNonce();
		const credential = await googleToken(key, { sub, nonce });
		await expectError(await postGoogle({ credential, nonce: newNonce() }), 400, 'GOOGLE_FAILED');

		// Someone who copied the token sees only the hash, which does not work as the nonce.
		const claims = JSON.parse(atob(credential.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/'))) as { nonce: string };
		await expectError(await postGoogle({ credential, nonce: claims.nonce }), 400, 'GOOGLE_FAILED');
		await expectRefusedToken({ nonce: undefined });
		await expectRefusedToken({ nonce: newNonce() });
		expect(await googlePointer(sub)).toBeNull();
	});

	it('refuses a token without an account number', async () => {
		await expectRefusedToken({ sub: undefined });
		await expectRefusedToken({ sub: 'has spaces in it' });
	});

	it('answers 503 when Google’s keys cannot be fetched, and makes nothing', async () => {
		const sub = newSub();
		const nonce = newNonce();
		const credential = await googleToken(key, { sub, nonce });
		const failingKeySets = [
			() => Promise.reject(new errors.JWKSTimeout()),
			() => Promise.reject(new TypeError('Network connection lost.')),
			remoteGoogleKeySet(async () => new Response('busy', { status: 500 })),
		];
		for (const keySet of failingKeySets) {
			const undo = replaceAccountOutsideChecksForTests({ googleKeys: () => keySet });
			try {
				const response = await postGoogle({ credential, nonce, username: uniqueUsername('gdown') });
				await expectError(response, 503, 'INTERNAL');
			} finally {
				undo();
			}
		}
		expect(await googlePointer(sub)).toBeNull();
	});

	it('fetches Google’s published keys from Google’s certs address and keeps them', async () => {
		const fetched: string[] = [];
		const keySet = remoteGoogleKeySet(async (url) => {
			fetched.push(url);
			return Response.json({ keys: [key.jwk] });
		});
		const undo = replaceAccountOutsideChecksForTests({ googleKeys: () => keySet });
		try {
			for (let attempt = 0; attempt < 2; attempt += 1) {
				expect(await readJson(await tryGoogle(key, newSub()))).toEqual({ needsUsername: true });
			}
		} finally {
			undo();
		}
		expect(fetched).toEqual(['https://www.googleapis.com/oauth2/v3/certs']);
	});

	it('reads only JSON bodies and refuses linking and a username at once', async () => {
		const nonce = newNonce();
		const credential = await googleToken(key, { sub: newSub(), nonce });
		const plain = await googleCall('POST', '/accounts/google', {
			rawBody: JSON.stringify({ credential, nonce }),
			contentType: 'text/plain',
		});
		expect(plain.status).toBe(415);
		await expectError(await postGoogle({ credential, nonce, username: uniqueUsername('gboth'), link: true }), 400, 'INVALID_INPUT');
		await expectError(await googleCall('POST', '/accounts/google', { body: { credential, nonce, email: 'a@b.c' } }), 400, 'INVALID_INPUT');
	});
});

describe('linking Google to an account', () => {
	it('links with a fresh sign-in, then signs in to that account', async () => {
		const username = uniqueUsername('glink');
		const { token } = await signup(username);
		const sub = newSub();

		expect(await linkGoogle(key, sub, token)).toEqual({
			methods: { password: true, passkeys: 0, google: true },
			sessionCount: 1,
			freshSignIn: true,
			masterKeySignIn: true,
		});
		expect(await googlePointer(sub)).toBe(username);
		expect((await session(await tryGoogle(key, sub))).profile.username).toBe(username);
		// Linking the same Google account again changes nothing.
		expect((await linkGoogle(key, sub, token)).methods.google).toBe(true);
	});

	it('asks for a fresh sign-in first, and links nothing without one', async () => {
		const username = uniqueUsername('glstale');
		const { token } = await signup(username);
		await makeSessionStale(username, token);
		const sub = newSub();

		await expectError(await tryGoogle(key, sub, { link: true }, token), 403, 'REAUTH_REQUIRED');
		expect(await googlePointer(sub)).toBeNull();
		expect((await security(token)).methods.google).toBe(false);
		await expectError(await tryGoogle(key, sub, { link: true }), 401, 'UNAUTHORIZED');
		await expectError(await tryGoogle(key, sub, { link: true }, `${username}.${'x'.repeat(43)}`), 401, 'UNAUTHORIZED');
	});

	it('refuses a Google account linked to another account, without signing in to it', async () => {
		const owner = uniqueUsername('gowner');
		const sub = newSub();
		await signupWithGoogle(key, sub, owner);
		const { token } = await signup(uniqueUsername('gwants'));

		const refused = await tryGoogle(key, sub, { link: true }, token);
		await expectError(refused, 409, 'GOOGLE_IN_USE');
		expect(await googlePointer(sub)).toBe(owner);
		expect((await security(token)).methods.google).toBe(false);
	});

	it('keeps one Google account per account', async () => {
		const username = uniqueUsername('gone');
		const { token } = await signup(username);
		const first = newSub();
		await linkGoogle(key, first, token);
		const second = newSub();

		await expectError(await tryGoogle(key, second, { link: true }, token), 400, 'INVALID_INPUT');
		expect(await googlePointer(second)).toBeNull();
		expect(await googlePointer(first)).toBe(username);
	});

	it('lets the password go once Google can sign in instead', async () => {
		const username = uniqueUsername('gnopw');
		const { token } = await signup(username);
		await linkGoogle(key, newSub(), token);

		const removed = await googleCall('DELETE', '/accounts/me/password', { token, body: { currentPassword: PASSWORD } });
		expect(removed.status).toBe(200);
		expect(await readJson<AccountSecurityView>(removed)).toMatchObject({ methods: { password: false, passkeys: 0, google: true } });
	});

	it('never lets a linked Google account stand in for the password while this server has Google switched off', async () => {
		const username = uniqueUsername('gnopwoff');
		const { token } = await signup(username);
		await linkGoogle(key, newSub(), token);

		// GOOGLE_CLIENT_ID emptied (or never set on this Worker): Google cannot sign anyone in.
		const refused = await googleCall('DELETE', '/accounts/me/password', { token, clientId: '', body: { currentPassword: PASSWORD } });
		await expectError(refused, 409, 'LAST_SIGN_IN_METHOD');
		expect((await security(token)).methods).toEqual({ password: true, passkeys: 0, google: true });
		expect((await login(username)).status).toBe(200);
	});

	it('never lets a Google account switched off on this server be the last way in when a passkey goes', async () => {
		const username = uniqueUsername('gpkoff');
		const { token } = await signup(username);
		const [passkey] = (await addPasskey(token, await createTestAuthenticator())).passkeys;
		if (passkey === undefined) throw new Error('the passkey should be listed');
		const sub = newSub();
		await linkGoogle(key, sub, token);
		expect((await googleCall('DELETE', '/accounts/me/password', { token, body: { currentPassword: PASSWORD } })).status).toBe(200);
		// Google is the master key now, so the passkey goes from a Google sign-in (decision t).
		const viaGoogle = await session(await tryGoogle(key, sub));

		const refused = await googleCall('DELETE', `/accounts/passkeys/${passkey.id}`, { token: viaGoogle.token, clientId: '' });
		await expectError(refused, 409, 'LAST_SIGN_IN_METHOD');
		expect((await security(token)).methods).toEqual({ password: false, passkeys: 1, google: true });
		expect((await googleCall('DELETE', `/accounts/passkeys/${passkey.id}`, { token: viaGoogle.token })).status).toBe(200);
	});
});

describe('unlinking Google', () => {
	it('unlinks with a fresh sign-in and removes the pointer, so the Google account is unknown again', async () => {
		const username = uniqueUsername('gunlink');
		const { token } = await signup(username);
		const sub = newSub();
		await linkGoogle(key, sub, token);

		const response = await googleCall('DELETE', '/accounts/me/google', { token });
		expect(response.status).toBe(200);
		expect(await readJson<AccountSecurityView>(response)).toMatchObject({ methods: { password: true, passkeys: 0, google: false } });
		expect(await googlePointer(sub)).toBeNull();
		expect(await readJson(await tryGoogle(key, sub))).toEqual({ needsUsername: true });
		await expectError(await googleCall('DELETE', '/accounts/me/google', { token }), 404, 'NOT_FOUND');
	});

	it('never removes the last way to sign in', async () => {
		const username = uniqueUsername('glast');
		const sub = newSub();
		const { token } = await signupWithGoogle(key, sub, username);

		await expectError(await googleCall('DELETE', '/accounts/me/google', { token }), 409, 'LAST_SIGN_IN_METHOD');
		expect(await googlePointer(sub)).toBe(username);
		expect((await security(token)).methods.google).toBe(true);

		// With a passkey added, Google may go.
		await addPasskey(token, await createTestAuthenticator());
		const response = await googleCall('DELETE', '/accounts/me/google', { token });
		expect(response.status).toBe(200);
		expect(await readJson<AccountSecurityView>(response)).toMatchObject({ methods: { password: false, passkeys: 1, google: false } });
	});

	it('needs a fresh sign-in with the password, a session and no body', async () => {
		const username = uniqueUsername('gunstale');
		const { token } = await signup(username);
		const sub = newSub();
		await linkGoogle(key, sub, token);
		await makeSessionStale(username, token);

		const stale = await expectError(await googleCall('DELETE', '/accounts/me/google', { token }), 403, 'MASTER_KEY_REQUIRED');
		expect(stale.error).toBe('To do this, sign in again with your password.');
		expect(await googlePointer(sub)).toBe(username);
		await expectError(await googleCall('DELETE', '/accounts/me/google'), 401, 'UNAUTHORIZED');
		expect((await googleCall('POST', '/accounts/me/google', { token })).status).toBe(405);

		// A Google sign-in is fresh but is not the master key of an account with
		// a password, so it cannot unlink itself (ADR 0015, decision t).
		const viaGoogle = await session(await tryGoogle(key, sub));
		await expectError(await googleCall('DELETE', '/accounts/me/google', { token: viaGoogle.token }), 403, 'MASTER_KEY_REQUIRED');
		// Signing in with the password again may unlink it straight away.
		const fresh = await session(await login(username));
		expect((await googleCall('DELETE', '/accounts/me/google', { token: fresh.token })).status).toBe(200);
	});
});

describe('accounts stored before Sign in with Google', () => {
	it('gain an empty Google column on first use, keep their rows, and can link Google', async () => {
		const username = uniqueUsername('gmigrate');
		const { token } = await signup(username, PASSWORD, 'Old Timer');
		await addPasskey(token, await createTestAuthenticator(), { nickname: 'Phone' });
		// The account as the Worker before this stage stored it: everything but google_sub.
		await accountSql(username, (sql) => {
			sql.exec(`ALTER TABLE account DROP COLUMN google_sub`);
		});
		await evictDurableObject(env.ACCOUNTS.getByName(`user:${username}`));

		expect((await getMe(token)).displayName).toBe('Old Timer');
		expect((await security(token)).methods).toEqual({ password: true, passkeys: 1, google: false });
		const columns = await accountSql(username, (sql) => {
			migrateAccountSchema(sql, Date.now());
			migrateAccountSchema(sql, Date.now());
			return sql
				.exec<{ name: string }>(`SELECT name FROM pragma_table_info('account')`)
				.toArray()
				.map((column) => column.name);
		});
		expect(columns.slice(-2)).toEqual(['webauthn_user_id', 'google_sub']);
		expect(
			await accountSql(username, (sql) => sql.exec<{ sub: string | null }>(`SELECT google_sub AS sub FROM account`).one().sub),
		).toBeNull();

		const sub = newSub();
		expect((await linkGoogle(key, sub, token)).methods).toEqual({ password: true, passkeys: 1, google: true });
		expect((await session(await tryGoogle(key, sub))).profile.displayName).toBe('Old Timer');
		expect((await login(username)).status).toBe(200);
	});
});

/**
 * Linking writes the pointer first and the account second, so for a moment
 * they disagree. A reader in that moment must not remove the pointer as
 * stale, or the account would list a Google account no sign-in can reach.
 */
describe('a Google link still being written', () => {
	it('is not taken for a stale pointer by a Google sign-in that arrives meanwhile', async () => {
		const username = uniqueUsername('gwriting');
		const sub = newSub();
		const account = actorStub(username);

		const creating = account.signupWithGoogle({ username, sub });
		// Delivered while the sign-up waits on the pointer, before the account exists.
		expect(await account.signInWithGoogle(sub)).toMatchObject({ ok: false, code: 'RATE_LIMITED' });
		expect(await creating).toMatchObject({ ok: true });

		expect(await googlePointer(sub)).toBe(username);
		expect((await session(await tryGoogle(key, sub))).profile.username).toBe(username);
	});

	it('keeps its pointer through a sign-in or a link elsewhere, and holds back a second Google change', async () => {
		const username = uniqueUsername('gholds');
		const { token } = await signup(username);
		const sub = newSub();
		expect(await signInPointer(env, 'google', sub).link(username)).toBe('linked');
		await runInDurableObject(actorStub(username), (instance) => {
			instance['googleChangeUnderWay'] = sub;
		});

		const signIn = await tryGoogle(key, sub);
		await expectError(signIn, 429, 'RATE_LIMITED');
		expect(signIn.headers.get('Retry-After')).toBe('1');
		const other = await signup(uniqueUsername('gelse'));
		await expectError(await tryGoogle(key, sub, { link: true }, other.token), 409, 'GOOGLE_IN_USE');
		await expectError(await tryGoogle(key, newSub(), { link: true }, token), 429, 'RATE_LIMITED');
		expect(await googlePointer(sub)).toBe(username);

		await runInDurableObject(actorStub(username), (instance) => {
			instance['googleChangeUnderWay'] = null;
		});
		// Done, and the account never listed it: now the pointer is stale.
		expect(await readJson(await tryGoogle(key, sub))).toEqual({ needsUsername: true });
		expect(await googlePointer(sub)).toBeNull();
	});
});

describe('Google sign-in calls', () => {
	it('never reach Google from a test', async () => {
		const outbound = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
			throw new Error('tests must not call outside services');
		});
		try {
			await signupWithGoogle(key, newSub(), uniqueUsername('goffline'));
			expect(outbound).not.toHaveBeenCalled();
		} finally {
			outbound.mockRestore();
		}
	});
});
