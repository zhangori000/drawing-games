import type { AccountSecurityView, PasskeyChangeResponse } from '@drawing-games/protocol';
import { evictDurableObject } from 'cloudflare:test';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { ACCOUNT_LIMITS } from '../../src/accounts/limits';
import { migrateAccountSchema } from '../../src/accounts/schema';
import {
	googleCall,
	createTestGoogleKey,
	googlePointer,
	linkGoogle,
	newSub,
	signupWithGoogle,
	trustGoogleKeys,
	tryGoogle,
} from './google-helpers';
import type { TestGoogleKey } from './google-helpers';
import { actorStub, browserId, call, expectError, getMe, PASSWORD, readJson, signup, uniqueUsername, type SessionBody } from './helpers';
import { holdNextPasswordCheck } from './hold-password-check';
import {
	accountSql,
	addPasskey,
	listPasskeys,
	makeSessionStale,
	passkeyPointer,
	security,
	signInWithPasskey,
	trySignInWithPasskey,
	webAuthnUserId,
} from './passkey-helpers';
import { createTestAuthenticator, type TestAuthenticator } from './test-authenticator';

/**
 * "The password is the master key" (ADR 0015, decision t): removing a way in,
 * unlinking Google and signing out other devices need a sign-in with the
 * account's master key, so a way in a thief added cannot take the owner's
 * away; changing the password replaces the caller's token and can remove
 * every passkey and the Google link in the same step.
 */

const NEW_PASSWORD = 'a brand new secret';
const NEWER_PASSWORD = 'an even newer secret';
const ASK_FOR_THE_PASSWORD = 'To do this, sign in again with your password.';
const ASK_FOR_GOOGLE = 'To do this, sign in again with Google.';

type PasswordChangeAnswer = AccountSecurityView & { readonly token?: string };
type EveryPasskeyRemoved = PasskeyChangeResponse & { readonly token: string };

let key: TestGoogleKey;
let restoreKeys: () => void;

beforeAll(async () => {
	key = await createTestGoogleKey();
	restoreKeys = trustGoogleKeys(key);
});

afterAll(() => restoreKeys());

afterEach(() => {
	vi.restoreAllMocks();
});

/** A public-looking address no other test uses, so rate limits stay apart. */
function uniqueAddress(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(2));
	return `100.${64 + ((bytes[0] ?? 0) % 64)}.${bytes[1] ?? 0}.${1 + Math.floor(Math.random() * 250)}`;
}

async function signIn(username: string, password = PASSWORD): Promise<SessionBody> {
	const response = await call('POST', '/accounts/session', { body: { username, password }, address: uniqueAddress() });
	expect(response.status).toBe(200);
	return readJson<SessionBody>(response);
}

function changePassword(token: string, body: Record<string, unknown>): Promise<Response> {
	return call('POST', '/accounts/me/password', { token, body, address: uniqueAddress() });
}

async function changedPassword(token: string, body: Record<string, unknown>): Promise<PasswordChangeAnswer> {
	const response = await changePassword(token, body);
	expect(response.status).toBe(200);
	return readJson<PasswordChangeAnswer>(response);
}

function removePassword(token: string, body?: Record<string, unknown>): Promise<Response> {
	return call('DELETE', '/accounts/me/password', { token, address: uniqueAddress(), ...(body === undefined ? {} : { body }) });
}

/** Every refusal a thief's way in meets: the code, the 403, and the copy that names the master key. */
async function expectMasterKeyRefusal(response: Response, copy = ASK_FOR_THE_PASSWORD): Promise<void> {
	const refused = await expectError(response, 403, 'MASTER_KEY_REQUIRED');
	expect(refused.error).toBe(copy);
}

/** Counters that only go up, as a real authenticator's do. */
function counterFor(): () => number {
	let counter = 0;
	return () => (counter += 1);
}

async function passkeySignIn(authenticator: TestAuthenticator, username: string, counter: number): Promise<SessionBody> {
	return signInWithPasskey(authenticator, { counter, userHandle: await webAuthnUserId(username) });
}

async function onlyPasskeyId(change: PasskeyChangeResponse, nickname: string): Promise<string> {
	const passkey = change.passkeys.find((entry) => entry.nickname === nickname);
	if (passkey === undefined) throw new Error(`the passkey ${nickname} should be listed`);
	return passkey.id;
}

describe('a thief who learned the password, after the owner changes it', () => {
	it('cannot use a passkey they added to remove the owner’s ways in, sign the owner out or touch the password', async () => {
		const username = uniqueUsername('mkpk');
		const { token: ownerFirst } = await signup(username);
		const ownerKey = await createTestAuthenticator();
		const ownerPasskeyId = await onlyPasskeyId(await addPasskey(ownerFirst, ownerKey, { nickname: 'My phone' }), 'My phone');

		const thief = await signIn(username);
		const thiefKey = await createTestAuthenticator();
		await addPasskey(thief.token, thiefKey, { nickname: 'iPhone' });
		const thiefCounter = counterFor();

		const changed = await changedPassword(ownerFirst, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
		const owner = changed.token;
		if (owner === undefined) throw new Error('a password change should hand back a new token');
		await expectError(await call('GET', '/accounts/me', { token: thief.token }), 401, 'UNAUTHORIZED');

		// The thief's script sees the 401 and signs straight back in with its passkey: a fresh sign-in, but not the master key.
		const again = await passkeySignIn(thiefKey, username, thiefCounter());
		expect(await security(again.token)).toMatchObject({ freshSignIn: true, masterKeySignIn: false });
		await expectMasterKeyRefusal(await call('DELETE', `/accounts/passkeys/${ownerPasskeyId}`, { token: again.token }));
		await expectMasterKeyRefusal(await call('DELETE', '/accounts/passkeys', { token: again.token }));
		await expectMasterKeyRefusal(await call('POST', '/accounts/me/sign-out-others', { token: again.token }));
		// The password goes only with the password itself, typed in the same request.
		await expectError(await removePassword(again.token), 415, 'INVALID_INPUT');
		await expectError(await removePassword(again.token, {}), 400, 'INVALID_INPUT');
		await expectError(await removePassword(again.token, { currentPassword: PASSWORD }), 403, 'WRONG_PASSWORD');
		await expectError(
			await changePassword(again.token, { currentPassword: PASSWORD, newPassword: 'the thief’s own secret' }),
			403,
			'WRONG_PASSWORD',
		);

		// Nothing of the owner's moved.
		expect((await getMe(owner)).username).toBe(username);
		expect((await security(owner)).methods).toEqual({ password: true, passkeys: 2, google: false });
		expect((await call('POST', '/accounts/session', { body: { username, password: NEW_PASSWORD }, address: uniqueAddress() })).status).toBe(
			200,
		);

		// One more change with the box ticked takes every passkey away and signs the thief out for good.
		const cleared = await changedPassword(owner, { currentPassword: NEW_PASSWORD, newPassword: NEWER_PASSWORD, removeOtherWaysIn: true });
		expect(cleared.methods).toEqual({ password: true, passkeys: 0, google: false });
		expect(cleared.sessionCount).toBe(1);
		await expectError(await call('GET', '/accounts/me', { token: again.token }), 401, 'UNAUTHORIZED');
		await expectError(await call('GET', '/accounts/me', { token: owner }), 401, 'UNAUTHORIZED');
		if (cleared.token === undefined) throw new Error('a password change should hand back a new token');
		await getMe(cleared.token);
		await expectError(
			await trySignInWithPasskey(thiefKey, { counter: thiefCounter(), userHandle: await webAuthnUserId(username) }),
			401,
			'INVALID_CREDENTIALS',
		);
		expect(await passkeyPointer(thiefKey.credentialId)).toBeNull();
		expect(await passkeyPointer(ownerKey.credentialId)).toBeNull();
	});

	it('cannot use a Google account they linked to remove the owner’s ways in or sign the owner out', async () => {
		const username = uniqueUsername('mkgl');
		const { token: ownerFirst } = await signup(username);
		const ownerPasskeyId = await onlyPasskeyId(await addPasskey(ownerFirst, await createTestAuthenticator(), { nickname: 'Mine' }), 'Mine');
		const thief = await signIn(username);
		const thiefSub = newSub();
		await linkGoogle(key, thiefSub, thief.token);

		const changed = await changedPassword(ownerFirst, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
		if (changed.token === undefined) throw new Error('a password change should hand back a new token');
		const owner = changed.token;

		const again = await readJson<SessionBody>(await tryGoogle(key, thiefSub));
		await expectMasterKeyRefusal(await googleCall('DELETE', `/accounts/passkeys/${ownerPasskeyId}`, { token: again.token }));
		await expectMasterKeyRefusal(await googleCall('DELETE', '/accounts/me/google', { token: again.token }));
		await expectMasterKeyRefusal(await googleCall('POST', '/accounts/me/sign-out-others', { token: again.token }));
		expect((await security(owner)).methods).toEqual({ password: true, passkeys: 1, google: true });

		const cleared = await changedPassword(owner, { currentPassword: NEW_PASSWORD, newPassword: NEWER_PASSWORD, removeOtherWaysIn: true });
		expect(cleared.methods).toEqual({ password: true, passkeys: 0, google: false });
		await expectError(await call('GET', '/accounts/me', { token: again.token }), 401, 'UNAUTHORIZED');
		expect(await googlePointer(thiefSub)).toBeNull();
		expect(await readJson(await tryGoogle(key, thiefSub))).toEqual({ needsUsername: true });
	});
});

describe('a thief who fills the account’s session cap (MK-A1)', () => {
	it('cannot push the owner’s password session out with passkey or Google sign-ins, so the box still goes through', async () => {
		const username = uniqueUsername('mkcap');
		const { token: ownerFirst } = await signup(username);
		const thief = await signIn(username);
		const thiefKey = await createTestAuthenticator();
		await addPasskey(thief.token, thiefKey, { nickname: 'iPhone' });
		const thiefSub = newSub();
		await linkGoogle(key, thiefSub, thief.token);

		const changed = await changedPassword(ownerFirst, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
		if (changed.token === undefined) throw new Error('a password change should hand back a new token');
		const owner = changed.token;

		// The thief's script signs in over and over, more than the cap of 10, with both of its ways in.
		const thiefCounter = counterFor();
		const userHandle = await webAuthnUserId(username);
		const thiefTokens: string[] = [];
		for (let round = 0; round < ACCOUNT_LIMITS.maxSessions; round += 1) {
			thiefTokens.push((await signInWithPasskey(thiefKey, { counter: thiefCounter(), userHandle })).token);
			const viaGoogle = await tryGoogle(key, thiefSub);
			expect(viaGoogle.status).toBe(200);
			thiefTokens.push((await readJson<SessionBody>(viaGoogle)).token);
		}
		// The cheaper way: keep every thief session in use, then sign in once more.
		for (const token of thiefTokens) await call('GET', '/accounts/me', { token });
		await passkeySignIn(thiefKey, username, thiefCounter());

		expect((await getMe(owner)).username).toBe(username);
		expect(await security(owner)).toMatchObject({ sessionCount: ACCOUNT_LIMITS.maxSessions, masterKeySignIn: true });
		const cleared = await changedPassword(owner, { currentPassword: NEW_PASSWORD, newPassword: NEWER_PASSWORD, removeOtherWaysIn: true });
		expect(cleared).toMatchObject({ methods: { password: true, passkeys: 0, google: false }, sessionCount: 1 });
		for (const token of thiefTokens) await expectError(await call('GET', '/accounts/me', { token }), 401, 'UNAUTHORIZED');
	});

	it('pushes out a passkey session before any password session, then the least recently used password session', async () => {
		const username = uniqueUsername('mkcappw');
		const { token: oldest } = await signup(username);
		const thiefKey = await createTestAuthenticator();
		await addPasskey(oldest, thiefKey);
		const passkeySession = await passkeySignIn(thiefKey, username, 1);
		const newer: string[] = [];
		for (let index = 2; index < ACCOUNT_LIMITS.maxSessions; index += 1) newer.push((await signIn(username)).token);
		await getMe(passkeySession.token);
		// Full: the first password session, one passkey session and 8 newer password sessions.
		expect((await security(oldest)).sessionCount).toBe(ACCOUNT_LIMITS.maxSessions);

		await signIn(username);
		// The passkey session goes first, though a password session was used less recently.
		await expectError(await call('GET', '/accounts/me', { token: passkeySession.token }), 401, 'UNAUTHORIZED');
		await getMe(oldest);
		await signIn(username);
		// Then the least recently used password session.
		await expectError(await call('GET', '/accounts/me', { token: newer[0] ?? '' }), 401, 'UNAUTHORIZED');
		await getMe(oldest);
	});
});

describe('a thief whose passkey signs in with invented browser ids (R3-ATK-2)', () => {
	it('cannot push the owner’s browser out of the known list, so the owner signs in with the password through the lock', async () => {
		const username = uniqueUsername('mkbrw');
		const ownerBrowser = browserId();
		const created = await call('POST', '/accounts', { body: { username, password: PASSWORD }, device: ownerBrowser });
		expect(created.status).toBe(201);
		const { token: ownerFirst } = await readJson<SessionBody>(created);
		const thief = await signIn(username);
		const thiefKey = await createTestAuthenticator();
		const thiefPasskeyId = await onlyPasskeyId(await addPasskey(thief.token, thiefKey, { nickname: 'iPhone' }), 'iPhone');

		// The owner changes the password without the box, so the thief's passkey stays.
		const changed = await call('POST', '/accounts/me/password', {
			token: ownerFirst,
			body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
			address: uniqueAddress(),
			device: ownerBrowser,
		});
		expect(changed.status).toBe(200);

		// One passkey sign-in for every place in the known-browser list, each from a browser id the script made up.
		const thiefCounter = counterFor();
		const userHandle = await webAuthnUserId(username);
		const inventedBrowsers = Array.from({ length: ACCOUNT_LIMITS.maxKnownBrowsers }, browserId);
		for (const device of inventedBrowsers) await signInWithPasskey(thiefKey, { counter: thiefCounter(), userHandle, device });
		const knownBrowsers = await accountSql(
			username,
			(sql) => sql.exec<{ count: number }>(`SELECT count(*) AS count FROM known_browsers`).one().count,
		);
		expect(knownBrowsers).toBe(1);

		// The thief then holds the account-wide lock on, as wrong guesses from 10 networks would.
		await accountSql(username, (sql) => {
			const nowMs = Date.now();
			for (let index = 0; index < ACCOUNT_LIMITS.maxFailedLoginsAcrossAddresses; index += 1) {
				sql.exec(`INSERT INTO failed_logins (at_ms, client_key) VALUES (?, ?)`, nowMs, `flood-${index % 10}`);
			}
		});
		await expectError(
			await call('POST', '/accounts/session', {
				body: { username, password: 'a guess at the new one' },
				address: uniqueAddress(),
				device: inventedBrowsers[0],
			}),
			429,
			'RATE_LIMITED',
		);

		// The owner's own browser still signs in with the password, a master-key sign-in, and removes the thief's passkey.
		const owner = await call('POST', '/accounts/session', {
			body: { username, password: NEW_PASSWORD },
			address: uniqueAddress(),
			device: ownerBrowser,
		});
		expect(owner.status).toBe(200);
		const { token } = await readJson<SessionBody>(owner);
		expect((await call('DELETE', `/accounts/passkeys/${thiefPasskeyId}`, { token, device: ownerBrowser })).status).toBe(200);
		expect((await security(token)).methods).toEqual({ password: true, passkeys: 0, google: false });
	});
});

describe('a thief holding a copy of the owner’s session token', () => {
	it('loses it at the owner’s password change, which hands the owner a new token', async () => {
		const username = uniqueUsername('mkcopy');
		const { token } = await signup(username);
		const copied = token;
		// While the copy was fresh, the thief added a passkey through it.
		const thiefKey = await createTestAuthenticator();
		await addPasskey(copied, thiefKey);

		const changed = await changedPassword(token, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
		expect(changed.token).toBeDefined();
		expect(changed.token).not.toBe(token);
		expect(changed).toMatchObject({ sessionCount: 1, freshSignIn: true, masterKeySignIn: true });
		await expectError(await call('GET', '/accounts/me', { token: copied }), 401, 'UNAUTHORIZED');
		if (changed.token === undefined) throw new Error('a password change should hand back a new token');
		expect((await getMe(changed.token)).username).toBe(username);
		expect(await security(changed.token)).toMatchObject({ sessionCount: 1, freshSignIn: true, masterKeySignIn: true });

		// Signing back in with that passkey cannot sign the owner out.
		const again = await passkeySignIn(thiefKey, username, 1);
		await expectMasterKeyRefusal(await call('POST', '/accounts/me/sign-out-others', { token: again.token }));
		await getMe(changed.token);
	});
});

describe('two recovery requests at once', () => {
	it('lets only one password change through, and the one that loses changes nothing', async () => {
		const username = uniqueUsername('mktwo');
		const { token: first } = await signup(username);
		await addPasskey(first, await createTestAuthenticator(), { nickname: 'Kept' });
		const second = await signIn(username);
		const held = holdNextPasswordCheck();

		// The first request ticks the box and is held inside its password check.
		const slow = changePassword(first, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD, removeOtherWaysIn: true });
		await held.reached();
		const fast = await changedPassword(second.token, { currentPassword: PASSWORD, newPassword: NEWER_PASSWORD });
		held.release();

		await expectError(await slow, 401, 'UNAUTHORIZED');
		if (fast.token === undefined) throw new Error('a password change should hand back a new token');
		expect(await security(fast.token)).toMatchObject({ methods: { password: true, passkeys: 1, google: false }, sessionCount: 1 });
		expect(
			(await call('POST', '/accounts/session', { body: { username, password: NEWER_PASSWORD }, address: uniqueAddress() })).status,
		).toBe(200);
		await expectError(
			await call('POST', '/accounts/session', { body: { username, password: NEW_PASSWORD }, address: uniqueAddress() }),
			401,
			'INVALID_CREDENTIALS',
		);
	});

	it('lets one of two changes sent from the same session through, never both', async () => {
		for (let round = 0; round < 3; round += 1) {
			const username = uniqueUsername('mksame');
			const { token } = await signup(username);
			const answers = await Promise.all([
				changePassword(token, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD }),
				changePassword(token, { currentPassword: PASSWORD, newPassword: NEWER_PASSWORD, removeOtherWaysIn: true }),
			]);
			expect(answers.map((answer) => answer.status).sort()).toEqual([200, 401]);
			const winner = answers.find((answer) => answer.status === 200);
			if (winner === undefined) throw new Error('one change should win');
			const { token: kept } = await readJson<PasswordChangeAnswer>(winner);
			if (kept === undefined) throw new Error('a password change should hand back a new token');
			expect((await security(kept)).sessionCount).toBe(1);
		}
	});

	it('lets only one of two “remove every passkey” requests through', async () => {
		const username = uniqueUsername('mkall2');
		const sub = newSub();
		const { token } = await signupWithGoogle(key, sub, username);
		await addPasskey(token, await createTestAuthenticator());
		await addPasskey(token, await createTestAuthenticator());

		const answers = await Promise.all([
			googleCall('DELETE', '/accounts/passkeys', { token }),
			googleCall('DELETE', '/accounts/passkeys', { token }),
		]);
		expect(answers.map((answer) => answer.status).sort()).toEqual([200, 401]);
		const winner = answers.find((answer) => answer.status === 200);
		if (winner === undefined) throw new Error('one removal should win');
		const removed = await readJson<EveryPasskeyRemoved>(winner);
		expect(removed.passkeys).toEqual([]);
		expect((await security(removed.token)).methods).toEqual({ password: false, passkeys: 0, google: true });
	});
});

describe('the owner, signed in with the password', () => {
	it('may remove a passkey, unlink Google and sign out other devices', async () => {
		const username = uniqueUsername('mkown');
		const { token } = await signup(username);
		const passkeyId = await onlyPasskeyId(await addPasskey(token, await createTestAuthenticator(), { nickname: 'Old' }), 'Old');
		await linkGoogle(key, newSub(), token);
		const other = await signIn(username);

		expect(await security(token)).toMatchObject({ freshSignIn: true, masterKeySignIn: true });
		expect((await call('POST', '/accounts/me/sign-out-others', { token })).status).toBe(200);
		await expectError(await call('GET', '/accounts/me', { token: other.token }), 401, 'UNAUTHORIZED');
		expect((await googleCall('DELETE', `/accounts/passkeys/${passkeyId}`, { token })).status).toBe(200);
		expect((await googleCall('DELETE', '/accounts/me/google', { token })).status).toBe(200);
		expect((await security(token)).methods).toEqual({ password: true, passkeys: 0, google: false });
	});

	it('is asked for the password, not any way in, once the sign-in is over 10 minutes old', async () => {
		const username = uniqueUsername('mkstale');
		const { token } = await signup(username);
		const passkeyId = await onlyPasskeyId(await addPasskey(token, await createTestAuthenticator(), { nickname: 'Old' }), 'Old');
		await makeSessionStale(username, token);

		expect(await security(token)).toMatchObject({ freshSignIn: false, masterKeySignIn: false });
		await expectMasterKeyRefusal(await call('DELETE', `/accounts/passkeys/${passkeyId}`, { token }));
		await expectMasterKeyRefusal(await call('POST', '/accounts/me/sign-out-others', { token }));
		const again = await signIn(username);
		expect((await call('DELETE', `/accounts/passkeys/${passkeyId}`, { token: again.token })).status).toBe(200);
	});

	it('removes the password only with the current password typed in the same request, which counts as fresh', async () => {
		const username = uniqueUsername('mkrmpw');
		const { token } = await signup(username);
		await addPasskey(token, await createTestAuthenticator());
		const other = await signIn(username);
		await makeSessionStale(username, token);

		await expectError(await removePassword(token, { currentPassword: 'not it at all' }), 403, 'WRONG_PASSWORD');
		const failures = await accountSql(
			username,
			(sql) => sql.exec<{ count: number }>(`SELECT count(*) AS count FROM failed_logins`).one().count,
		);
		expect(failures).toBe(1);
		const removed = await removePassword(token, { currentPassword: PASSWORD });
		expect(removed.status).toBe(200);
		expect(await readJson<AccountSecurityView>(removed)).toMatchObject({ methods: { password: false, passkeys: 1 }, sessionCount: 1 });
		await expectError(await call('GET', '/accounts/me', { token: other.token }), 401, 'UNAUTHORIZED');
	});

	it('ticks the box to remove every passkey and the Google link in the change itself, and the new password signs in', async () => {
		const username = uniqueUsername('mkbox');
		const { token } = await signup(username);
		const keys = [await createTestAuthenticator(), await createTestAuthenticator()];
		for (const authenticator of keys) await addPasskey(token, authenticator);
		const sub = newSub();
		await linkGoogle(key, sub, token);

		const cleared = await changedPassword(token, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD, removeOtherWaysIn: true });
		expect(cleared).toMatchObject({ methods: { password: true, passkeys: 0, google: false }, freshSignIn: true, masterKeySignIn: true });
		if (cleared.token === undefined) throw new Error('a password change should hand back a new token');
		expect(await listPasskeys(cleared.token)).toEqual([]);
		for (const authenticator of keys) expect(await passkeyPointer(authenticator.credentialId)).toBeNull();
		expect(await googlePointer(sub)).toBeNull();
		await signIn(username, NEW_PASSWORD);
	});

	it('without the box keeps every passkey and Google, but still replaces the token and signs out the rest', async () => {
		const username = uniqueUsername('mknobox');
		const { token } = await signup(username);
		await addPasskey(token, await createTestAuthenticator());
		const other = await signIn(username);

		const changed = await changedPassword(token, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
		expect(changed).toMatchObject({ methods: { password: true, passkeys: 1, google: false }, sessionCount: 1 });
		await expectError(await call('GET', '/accounts/me', { token }), 401, 'UNAUTHORIZED');
		await expectError(await call('GET', '/accounts/me', { token: other.token }), 401, 'UNAUTHORIZED');
	});
});

describe('an account whose master key is Google', () => {
	it('lets a Google sign-in remove every passkey in one step, and a passkey sign-in nothing', async () => {
		const username = uniqueUsername('mkgoog');
		const sub = newSub();
		const { token: first } = await signupWithGoogle(key, sub, username);
		const mine = await createTestAuthenticator();
		await addPasskey(first, mine, { nickname: 'Mine' });
		const theirs = await createTestAuthenticator();
		const theirsId = await onlyPasskeyId(await addPasskey(first, theirs, { nickname: 'Theirs' }), 'Theirs');

		const viaPasskey = await passkeySignIn(theirs, username, 1);
		expect(await security(viaPasskey.token)).toMatchObject({ freshSignIn: true, masterKeySignIn: false });
		await expectMasterKeyRefusal(await googleCall('DELETE', `/accounts/passkeys/${theirsId}`, { token: viaPasskey.token }), ASK_FOR_GOOGLE);
		await expectMasterKeyRefusal(await googleCall('DELETE', '/accounts/passkeys', { token: viaPasskey.token }), ASK_FOR_GOOGLE);
		await expectMasterKeyRefusal(await googleCall('DELETE', '/accounts/me/google', { token: viaPasskey.token }), ASK_FOR_GOOGLE);
		await expectMasterKeyRefusal(await googleCall('POST', '/accounts/me/sign-out-others', { token: viaPasskey.token }), ASK_FOR_GOOGLE);
		// A new password would become the master key, so adding one takes Google too.
		await expectMasterKeyRefusal(await changePassword(viaPasskey.token, { newPassword: NEW_PASSWORD }), ASK_FOR_GOOGLE);
		expect((await security(viaPasskey.token)).methods).toEqual({ password: false, passkeys: 2, google: true });

		const viaGoogle = await readJson<SessionBody>(await tryGoogle(key, sub));
		expect(await security(viaGoogle.token)).toMatchObject({ masterKeySignIn: true });
		const response = await googleCall('DELETE', '/accounts/passkeys', { token: viaGoogle.token });
		expect(response.status).toBe(200);
		const removed = await readJson<EveryPasskeyRemoved>(response);
		expect(removed.passkeys).toEqual([]);
		expect(removed.token).not.toBe(viaGoogle.token);
		expect(removed.security).toMatchObject({
			methods: { password: false, passkeys: 0, google: true },
			sessionCount: 1,
			masterKeySignIn: true,
		});
		for (const stale of [viaGoogle.token, viaPasskey.token, first]) {
			await expectError(await call('GET', '/accounts/me', { token: stale }), 401, 'UNAUTHORIZED');
		}
		await getMe(removed.token);
		await expectError(await trySignInWithPasskey(mine, { counter: 1, userHandle: null }), 401, 'INVALID_CREDENTIALS');
		expect(await passkeyPointer(theirs.credentialId)).toBeNull();
	});

	it('lets a Google sign-in add a password, which becomes the master key and this session’s sign-in (X8)', async () => {
		const username = uniqueUsername('mkgpw');
		const { token } = await signupWithGoogle(key, newSub(), username);
		const theirsId = await onlyPasskeyId(await addPasskey(token, await createTestAuthenticator(), { nickname: 'Theirs' }), 'Theirs');
		const added = await changedPassword(token, { newPassword: NEW_PASSWORD });
		expect(added.token).toBeUndefined();
		expect(added).toMatchObject({ methods: { password: true, google: true }, freshSignIn: true, masterKeySignIn: true });
		expect(await security(token)).toMatchObject({ freshSignIn: true, masterKeySignIn: true });

		// The player just typed the new master key, so removing a way in asks for nothing more.
		expect((await googleCall('DELETE', `/accounts/passkeys/${theirsId}`, { token })).status).toBe(200);
		await signIn(username, NEW_PASSWORD);
		// Like any sign-in, it stops counting 10 minutes later.
		await makeSessionStale(username, token);
		await expectMasterKeyRefusal(await googleCall('DELETE', '/accounts/me/google', { token }));
		const withPassword = await signIn(username, NEW_PASSWORD);
		expect((await googleCall('DELETE', '/accounts/me/google', { token: withPassword.token })).status).toBe(200);
	});

	it('refuses to remove every passkey while this server has Google switched off', async () => {
		const username = uniqueUsername('mkgoff');
		const { token } = await signupWithGoogle(key, newSub(), username);
		await addPasskey(token, await createTestAuthenticator());
		await expectError(await googleCall('DELETE', '/accounts/passkeys', { token, clientId: '' }), 409, 'LAST_SIGN_IN_METHOD');
		expect((await security(token)).methods.passkeys).toBe(1);
	});
});

describe('an account with only passkeys has no master key', () => {
	it('keeps the plain rule: any sign-in within 10 minutes', async () => {
		const username = uniqueUsername('mkonly');
		const { token } = await signup(username);
		const first = await createTestAuthenticator();
		await addPasskey(token, first, { nickname: 'First' });
		const secondId = await onlyPasskeyId(await addPasskey(token, await createTestAuthenticator(), { nickname: 'Second' }), 'Second');
		expect((await removePassword(token, { currentPassword: PASSWORD })).status).toBe(200);

		const viaPasskey = await passkeySignIn(first, username, 1);
		expect(await security(viaPasskey.token)).toMatchObject({ freshSignIn: true, masterKeySignIn: false });
		expect((await call('POST', '/accounts/me/sign-out-others', { token: viaPasskey.token })).status).toBe(200);
		await makeSessionStale(username, viaPasskey.token);
		await expectError(await call('DELETE', `/accounts/passkeys/${secondId}`, { token: viaPasskey.token }), 403, 'REAUTH_REQUIRED');
		const again = await passkeySignIn(first, username, 2);
		expect((await call('DELETE', `/accounts/passkeys/${secondId}`, { token: again.token })).status).toBe(200);
	});

	it('refuses a password change sent from a page that still showed the password, instead of quietly adding one (LD-R3-1)', async () => {
		const username = uniqueUsername('mkgone');
		const { token } = await signup(username);
		await addPasskey(token, await createTestAuthenticator(), { nickname: 'Mine' });
		const theirs = await createTestAuthenticator();
		await addPasskey(token, theirs, { nickname: 'Theirs' });
		// One tab removes the password; the other still shows Change password and its box.
		expect((await removePassword(token, { currentPassword: PASSWORD })).status).toBe(200);
		const thief = await passkeySignIn(theirs, username, 1);

		for (const body of [
			{ currentPassword: PASSWORD, newPassword: NEW_PASSWORD, removeOtherWaysIn: true },
			{ currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
			{ currentPassword: 'not even the old one', newPassword: NEW_PASSWORD },
		]) {
			const refused = await expectError(await changePassword(token, body), 400, 'INVALID_INPUT');
			expect(refused.error).toBe('Your account has no password now. Reload the page to add one.');
			expect(refused).not.toHaveProperty('token');
		}
		// Nothing moved: no password, both passkeys, and the other session still signed in.
		expect(await security(token)).toMatchObject({ methods: { password: false, passkeys: 2, google: false }, sessionCount: 2 });
		await getMe(thief.token);
		await getMe(token);
		await expectError(
			await call('POST', '/accounts/session', { body: { username, password: NEW_PASSWORD }, address: uniqueAddress() }),
			401,
			'INVALID_CREDENTIALS',
		);
		// Add a password, which sends no current password, still adds one.
		expect((await changePassword(token, { newPassword: NEW_PASSWORD })).status).toBe(200);
		expect((await security(token)).methods.password).toBe(true);
	});
});

/**
 * ADR 0015's "Known limit" (third master-key review, R3-ATK-1). These tests
 * pin today's rule so that a change to it also changes the ADR and the
 * security review status: on an account with only passkeys, the first fresh
 * sign-in to add a password or link Google makes it the master key, and the
 * owner's passkeys can never remove it.
 */
describe('on an account with only passkeys, whoever first adds a master key keeps it (known limit)', () => {
	async function passkeyOnlyAccountWithAThiefsPasskey(prefix: string) {
		const username = uniqueUsername(prefix);
		const { token } = await signup(username);
		const mine = await createTestAuthenticator();
		await addPasskey(token, mine, { nickname: 'Mine' });
		const theirs = await createTestAuthenticator();
		const theirsId = await onlyPasskeyId(await addPasskey(token, theirs, { nickname: 'Theirs' }), 'Theirs');
		expect((await removePassword(token, { currentPassword: PASSWORD })).status).toBe(200);
		return { username, mine, theirs, theirsId };
	}

	it('a password the thief’s passkey adds can never be removed by the owner’s passkey', async () => {
		const { username, mine, theirs, theirsId } = await passkeyOnlyAccountWithAThiefsPasskey('mkkl1');
		const thief = await passkeySignIn(theirs, username, 1);
		const added = await changedPassword(thief.token, { newPassword: 'the thief’s own secret' });
		expect(added).toMatchObject({ methods: { password: true }, masterKeySignIn: true });

		const owner = await passkeySignIn(mine, username, 1);
		await expectMasterKeyRefusal(await call('DELETE', `/accounts/passkeys/${theirsId}`, { token: owner.token }));
		await expectMasterKeyRefusal(await call('POST', '/accounts/me/sign-out-others', { token: owner.token }));
		await expectError(await removePassword(owner.token, { currentPassword: PASSWORD }), 403, 'WRONG_PASSWORD');
		await expectError(await changePassword(owner.token, { newPassword: NEW_PASSWORD }), 400, 'INVALID_INPUT');
	});

	it('a Google account the thief’s passkey links can never be unlinked by the owner’s passkey', async () => {
		const { username, mine, theirs, theirsId } = await passkeyOnlyAccountWithAThiefsPasskey('mkkl2');
		const thief = await passkeySignIn(theirs, username, 1);
		await linkGoogle(key, newSub(), thief.token);

		const owner = await passkeySignIn(mine, username, 1);
		await expectMasterKeyRefusal(await googleCall('DELETE', '/accounts/me/google', { token: owner.token }), ASK_FOR_GOOGLE);
		await expectMasterKeyRefusal(await googleCall('DELETE', `/accounts/passkeys/${theirsId}`, { token: owner.token }), ASK_FOR_GOOGLE);
		await expectMasterKeyRefusal(await changePassword(owner.token, { newPassword: NEW_PASSWORD }), ASK_FOR_GOOGLE);
		expect((await security(owner.token)).methods).toEqual({ password: false, passkeys: 2, google: true });
	});
});

describe('sessions stored before the way in was kept', () => {
	it('count as an unknown way in, never the master key, and the table matches a new account’s', async () => {
		const username = uniqueUsername('mkold');
		const { token } = await signup(username);
		const passkeyId = await onlyPasskeyId(await addPasskey(token, await createTestAuthenticator(), { nickname: 'Phone' }), 'Phone');
		const columnsOfANewAccount = await sessionColumns(username);
		// The sessions table as the Worker before this change stored it.
		await accountSql(username, (sql) => sql.exec(`ALTER TABLE sessions DROP COLUMN signed_in_with`));
		await evictDurableObject(actorStub(username));

		expect((await getMe(token)).username).toBe(username);
		expect(await security(token)).toMatchObject({ freshSignIn: true, masterKeySignIn: false });
		await expectMasterKeyRefusal(await call('DELETE', `/accounts/passkeys/${passkeyId}`, { token }));
		expect(await sessionColumns(username)).toEqual(columnsOfANewAccount);
		await accountSql(username, (sql) => {
			migrateAccountSchema(sql, Date.now());
			migrateAccountSchema(sql, Date.now());
		});
		expect(await sessionColumns(username)).toEqual(columnsOfANewAccount);

		// A session inserted the way a Worker rolled back to before this change would still signs in.
		const fresh = await signIn(username);
		await accountSql(username, (sql) => sql.exec(`UPDATE sessions SET signed_in_with = NULL`));
		expect(await security(fresh.token)).toMatchObject({ masterKeySignIn: false });
		const again = await signIn(username);
		expect(await security(again.token)).toMatchObject({ masterKeySignIn: true });
	});
});

function sessionColumns(username: string): Promise<string[]> {
	return accountSql(username, (sql) =>
		sql
			.exec<{ name: string }>(`SELECT name FROM pragma_table_info('sessions')`)
			.toArray()
			.map((column) => column.name),
	);
}
