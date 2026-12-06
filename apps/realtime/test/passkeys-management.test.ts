import type { AccountSecurityView, PasskeyChangeResponse } from '@drawing-games/protocol';
import { evictDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

import { migrateAccountSchema } from '../src/accounts/schema';
import {
	accountSql,
	addPasskey,
	listPasskeys,
	makeSessionStale,
	passkeyPointer,
	security,
	signInWithPasskey,
	webAuthnUserId,
} from './accounts/passkey-helpers';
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
import { createTestAuthenticator } from './accounts/test-authenticator';

async function changed(response: Response): Promise<PasskeyChangeResponse> {
	expect(response.status).toBe(200);
	return readJson<PasskeyChangeResponse>(response);
}

describe('managing passkeys', () => {
	it('lists them oldest first, and only for a signed-in account', async () => {
		const { token } = await signup(uniqueUsername('pklist'));
		expect(await listPasskeys(token)).toEqual([]);
		await addPasskey(token, await createTestAuthenticator(), { nickname: 'Phone' });
		await addPasskey(token, await createTestAuthenticator(), { nickname: 'Laptop' });
		expect((await listPasskeys(token)).map((passkey) => passkey.nickname)).toEqual(['Phone', 'Laptop']);
		await expectError(await call('GET', '/accounts/passkeys'), 401, 'UNAUTHORIZED');
	});

	it('renames one without a fresh sign-in, and refuses empty or unknown ones', async () => {
		const username = uniqueUsername('pkrename');
		const { token } = await signup(username);
		const [passkey] = (await addPasskey(token, await createTestAuthenticator())).passkeys;
		if (passkey === undefined) throw new Error('the passkey should be listed');
		await makeSessionStale(username, token);

		const renamed = await changed(await call('PATCH', `/accounts/passkeys/${passkey.id}`, { token, body: { nickname: ' Work\tlaptop ' } }));
		expect(renamed.passkeys.map((entry) => entry.nickname)).toEqual(['Work laptop']);
		await expectError(await call('PATCH', `/accounts/passkeys/${passkey.id}`, { token, body: { nickname: '   ' } }), 400, 'INVALID_INPUT');
		await expectError(await call('PATCH', `/accounts/passkeys/${'z'.repeat(16)}`, { token, body: { nickname: 'Gone' } }), 404, 'NOT_FOUND');
		await expectError(await call('PATCH', `/accounts/passkeys/${passkey.id}`, { body: { nickname: 'Nope' } }), 401, 'UNAUTHORIZED');
	});

	it('removes one with a fresh sign-in, and removes its pointer too', async () => {
		const username = uniqueUsername('pkremove');
		const { token } = await signup(username);
		const authenticator = await createTestAuthenticator();
		const [passkey] = (await addPasskey(token, authenticator)).passkeys;
		if (passkey === undefined) throw new Error('the passkey should be listed');

		const removed = await changed(await call('DELETE', `/accounts/passkeys/${passkey.id}`, { token }));
		expect(removed.passkeys).toEqual([]);
		expect(removed.security.methods).toEqual({ password: true, passkeys: 0, google: false });
		expect(await passkeyPointer(authenticator.credentialId)).toBeNull();
		await expectError(await call('DELETE', `/accounts/passkeys/${passkey.id}`, { token }), 404, 'NOT_FOUND');
		const signIn = await call('POST', '/accounts/passkeys/login/options');
		expect(signIn.status).toBe(200);
	});

	it('signs out every other session and forgets every other browser when a passkey or the password goes, and keeps this one', async () => {
		const username = uniqueUsername('pkout');
		const here = browserId();
		const created = await call('POST', '/accounts', { body: { username, password: PASSWORD }, device: here });
		expect(created.status).toBe(201);
		const { token } = await readJson<SessionBody>(created);
		const [phone] = (await addPasskey(token, await createTestAuthenticator(), { nickname: 'Lost phone' })).passkeys;
		if (phone === undefined) throw new Error('the passkey should be listed');
		await addPasskey(token, await createTestAuthenticator(), { nickname: 'Laptop' });
		const signInElsewhere = async (): Promise<SessionBody> => {
			const response = await call('POST', '/accounts/session', { body: { username, password: PASSWORD }, device: browserId() });
			expect(response.status).toBe(200);
			return readJson<SessionBody>(response);
		};
		const knownBrowsers = () =>
			accountSql(username, (sql) => sql.exec<{ count: number }>(`SELECT count(*) AS count FROM known_browsers`).one().count);

		const thief = await signInElsewhere();
		expect((await security(token)).sessionCount).toBe(2);
		expect(await knownBrowsers()).toBe(2);
		const removed = await changed(await call('DELETE', `/accounts/passkeys/${phone.id}`, { token, device: here }));
		expect(removed.security.sessionCount).toBe(1);
		await getMe(token);
		await expectError(await call('GET', '/accounts/me', { token: thief.token }), 401, 'UNAUTHORIZED');
		expect(await knownBrowsers()).toBe(1);

		const again = await signInElsewhere();
		const noPassword = await call('DELETE', '/accounts/me/password', { token, device: here, body: { currentPassword: PASSWORD } });
		expect(noPassword.status).toBe(200);
		expect(await readJson<AccountSecurityView>(noPassword)).toMatchObject({ sessionCount: 1, methods: { password: false } });
		await getMe(token);
		await expectError(await call('GET', '/accounts/me', { token: again.token }), 401, 'UNAUTHORIZED');
		expect(await knownBrowsers()).toBe(1);
	});

	it('asks a stale sign-in for the password before removing a passkey, and the password itself before removing it', async () => {
		const username = uniqueUsername('pkstalerm');
		const { token } = await signup(username);
		const authenticator = await createTestAuthenticator();
		const [passkey] = (await addPasskey(token, authenticator)).passkeys;
		if (passkey === undefined) throw new Error('the passkey should be listed');
		await makeSessionStale(username, token);

		// The password is the master key (ADR 0015, decision t).
		const stale = await expectError(await call('DELETE', `/accounts/passkeys/${passkey.id}`, { token }), 403, 'MASTER_KEY_REQUIRED');
		expect(stale.error).toBe('To do this, sign in again with your password.');
		const wrong = { currentPassword: 'not it at all' };
		await expectError(await call('DELETE', '/accounts/me/password', { token, body: wrong }), 403, 'WRONG_PASSWORD');
		expect((await security(token)).methods).toEqual({ password: true, passkeys: 1, google: false });

		// Signing in again with the passkey, as the web app does, makes a fresh
		// session that may remove the password straight away with the password
		// typed, though the passkey was added in the session before (security
		// finding R1: no day's wait).
		const fresh = await signInWithPasskey(authenticator, { counter: 1, userHandle: await webAuthnUserId(username) });
		const removed = await call('DELETE', '/accounts/me/password', { token: fresh.token, body: { currentPassword: PASSWORD } });
		expect(removed.status).toBe(200);
	});

	it('never removes the last way to sign in', async () => {
		const username = uniqueUsername('pklast');
		const { token } = await signup(username);
		const typed = { currentPassword: PASSWORD };
		await expectError(await call('DELETE', '/accounts/me/password', { token, body: typed }), 409, 'LAST_SIGN_IN_METHOD');

		const first = await createTestAuthenticator();
		const [passkey] = (await addPasskey(token, first)).passkeys;
		if (passkey === undefined) throw new Error('the passkey should be listed');
		const removed = await call('DELETE', '/accounts/me/password', { token, body: typed });
		expect(removed.status).toBe(200);
		expect(await readJson<AccountSecurityView>(removed)).toMatchObject({ methods: { password: false, passkeys: 1, google: false } });

		const refused = await call('DELETE', `/accounts/passkeys/${passkey.id}`, { token });
		expect((await expectError(refused, 409, 'LAST_SIGN_IN_METHOD')).error).toBe('Add another way to sign in before removing this one.');
		expect(await listPasskeys(token)).toHaveLength(1);
		await expectError(await call('DELETE', '/accounts/me/password', { token, body: typed }), 400, 'INVALID_INPUT');

		const second = await addPasskey(token, await createTestAuthenticator());
		expect(second.security.methods.passkeys).toBe(2);
		expect((await changed(await call('DELETE', `/accounts/passkeys/${passkey.id}`, { token }))).passkeys).toHaveLength(1);
		expect(await passkeyPointer(first.credentialId)).toBeNull();
	});

	it('stops the password from signing in once it is removed, as slowly as a wrong one', async () => {
		const username = uniqueUsername('pknopw');
		const { token } = await signup(username);
		const authenticator = await createTestAuthenticator();
		await addPasskey(token, authenticator);
		expect((await call('DELETE', '/accounts/me/password', { token, body: { currentPassword: PASSWORD } })).status).toBe(200);

		await expectError(await login(username, PASSWORD), 401, 'INVALID_CREDENTIALS');
		// With no password to check, the old one is not a way back in: a change
		// that sends it is refused (LD-R3-1), and a stale session must sign in
		// again before it may add a password.
		await makeSessionStale(username, token);
		const changePassword = await call('POST', '/accounts/me/password', {
			token,
			body: { currentPassword: PASSWORD, newPassword: 'another long secret' },
		});
		await expectError(changePassword, 400, 'INVALID_INPUT');
		const addPassword = await call('POST', '/accounts/me/password', { token, body: { newPassword: 'another long secret' } });
		await expectError(addPassword, 403, 'REAUTH_REQUIRED');
		expect(await accountSql(username, (sql) => sql.exec<{ hash: string }>(`SELECT password_hash AS hash FROM account`).one().hash)).toBe(
			'',
		);
		expect(
			await accountSql(username, (sql) => sql.exec<{ count: number }>(`SELECT count(*) AS count FROM failed_logins`).one().count),
		).toBe(1);
		const session = await signInWithPasskey(authenticator, { counter: 1, userHandle: null });
		expect((await getMe(session.token)).username).toBe(username);
	});
});

describe('passkey routes', () => {
	it('answer wrong methods with 405 and unknown paths with 404', async () => {
		const expectations: readonly [string, string, string][] = [
			['POST', '/accounts/passkeys', 'GET, DELETE'],
			['GET', '/accounts/passkeys/register/options', 'POST'],
			['GET', '/accounts/passkeys/register/verify', 'POST'],
			['GET', '/accounts/passkeys/login/options', 'POST'],
			['GET', '/accounts/passkeys/login/verify', 'POST'],
			['GET', `/accounts/passkeys/${'a'.repeat(16)}`, 'PATCH, DELETE'],
			['GET', '/accounts/me/password', 'POST, DELETE'],
		];
		for (const [method, path, allow] of expectations) {
			const response = await call(method, path);
			expect(response.status, `${method} ${path}`).toBe(405);
			expect(response.headers.get('Allow')).toBe(allow);
		}
		await expectError(await call('DELETE', '/accounts/passkeys/short'), 404, 'NOT_FOUND');
		await expectError(await call('POST', '/accounts/passkeys/login/other'), 404, 'NOT_FOUND');
	});

	it('need no Content-Type where they take no body, and JSON where they do', async () => {
		const { token } = await signup(uniqueUsername('pktype'));
		expect((await call('POST', '/accounts/passkeys/login/options')).status).toBe(200);
		expect((await call('POST', '/accounts/passkeys/register/options', { token })).status).toBe(200);
		const plain = await call('POST', '/accounts/passkeys/login/verify', { rawBody: '{}', contentType: 'text/plain' });
		expect(plain.status).toBe(415);
		const plainRegister = await call('POST', '/accounts/passkeys/register/verify', { token, rawBody: '{}', contentType: 'text/plain' });
		expect(plainRegister.status).toBe(415);
	});
});

/** Every table and index of an account, with its columns, to compare a migrated account with a new one. */
function schemaShape(username: string): Promise<Record<string, string[]>> {
	return accountSql(username, (sql) => {
		const names = sql
			.exec<{ name: string }>(
				`SELECT name FROM sqlite_master WHERE type IN ('table', 'index') AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'`,
			)
			.toArray()
			.map((row) => row.name)
			.sort();
		return Object.fromEntries(
			names.map((name) => [
				name,
				sql
					.exec<{ name: string }>(`SELECT name FROM pragma_table_info(?)`, name)
					.toArray()
					.map((column) => column.name),
			]),
		);
	});
}

describe('accounts stored before passkeys', () => {
	it('gain the passkey tables on first use, keep their rows, and can add a passkey', async () => {
		const username = uniqueUsername('pkmigrate');
		const { token } = await signup(username, PASSWORD, 'Old Timer');
		const newAccountShape = await schemaShape(username);
		// Put the account back in the shape the Worker before this work stored
		// (git HEAD's schema.ts): no known browsers, no sign-in time on
		// sessions, no passkeys, no Google. Its session row stays, as on a live
		// account.
		await accountSql(username, (sql) => {
			sql.exec(`DROP TABLE passkeys`);
			sql.exec(`DROP TABLE passkey_registration`);
			sql.exec(`DROP TABLE known_browsers`);
			sql.exec(`ALTER TABLE account DROP COLUMN google_sub`);
			sql.exec(`ALTER TABLE account DROP COLUMN webauthn_user_id`);
			const sessions = sql
				.exec<{ token_hash: string; created_at_ms: number; last_used_at_ms: number }>(
					`SELECT token_hash, created_at_ms, last_used_at_ms FROM sessions`,
				)
				.toArray();
			sql.exec(`DROP TABLE sessions`);
			sql.exec(`CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, created_at_ms INTEGER NOT NULL, last_used_at_ms INTEGER NOT NULL)`);
			for (const row of sessions) sql.exec(`INSERT INTO sessions VALUES (?, ?, ?)`, row.token_hash, row.created_at_ms, row.last_used_at_ms);
		});
		await evictDurableObject(actorStub(username));

		expect((await getMe(token)).displayName).toBe('Old Timer');
		// A session from before the migration never counts as a recent sign-in.
		expect(await security(token)).toMatchObject({
			methods: { password: true, passkeys: 0, google: false },
			sessionCount: 1,
			freshSignIn: false,
		});
		expect(await schemaShape(username)).toEqual(newAccountShape);
		const columns = await accountSql(username, (sql) => {
			migrateAccountSchema(sql, Date.now());
			migrateAccountSchema(sql, Date.now());
			return sql
				.exec<{ name: string }>(`SELECT name FROM pragma_table_info('account')`)
				.toArray()
				.map((column) => column.name);
		});
		expect(columns.slice(-2)).toEqual(['webauthn_user_id', 'google_sub']);
		expect(await webAuthnUserId(username)).toBeNull();

		// The owner signs in again to add a passkey.
		const fresh = await readJson<SessionBody>(await login(username));
		const authenticator = await createTestAuthenticator();
		await addPasskey(fresh.token, authenticator);
		const session = await signInWithPasskey(authenticator, { counter: 1, userHandle: await webAuthnUserId(username) });
		expect((await getMe(session.token)).displayName).toBe('Old Timer');
		expect((await getMe(token)).username).toBe(username);
	});
});
