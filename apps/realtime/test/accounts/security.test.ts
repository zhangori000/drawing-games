import type { AccountSecurityView } from '@drawing-games/protocol';
import { evictDurableObject, runInDurableObject } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { writePassword } from '../../src/accounts/account-store';
import { hashPassword, hashSessionToken } from '../../src/accounts/crypto';
import { requireFreshSignIn } from '../../src/accounts/fresh-sign-in';
import { ACCOUNT_LIMITS } from '../../src/accounts/limits';
import { CLIENT_RATE_LIMITS } from '../../src/client-limits';
import { replaceAccountOutsideChecksForTests, type AccountOutsideChecks } from '../../src/accounts/outside-checks';
import type { LeakCheckResult } from '../../src/accounts/pwned-passwords';
import { migrateAccountSchema, signInTimeForSessionsStoredBeforeItMs } from '../../src/accounts/schema';
import { sessionHasExpired } from '../../src/accounts/session-store';
import { deviceKey } from '../../src/device';
import type { TurnstileOutcome } from '../../src/turnstile';
import { actorStub, browserId, call, expectError, getMe, PASSWORD, readJson, signup, uniqueUsername, type SessionBody } from './helpers';
import { holdNextPasswordCheck } from './hold-password-check';

const NEW_PASSWORD = 'a brand new secret';
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** A public-looking address no other test uses, so rate limits stay apart. */
function uniqueAddress(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(2));
	return `100.${64 + ((bytes[0] ?? 0) % 64)}.${bytes[1] ?? 0}.${1 + Math.floor(Math.random() * 250)}`;
}

interface SignInOptions {
	readonly address?: string;
	readonly device?: string;
	readonly turnstileToken?: string;
}

function signIn(username: string, password: string, options: SignInOptions = {}): Promise<Response> {
	const { turnstileToken, ...headers } = options;
	return call('POST', '/accounts/session', {
		body: turnstileToken === undefined ? { username, password } : { username, password, turnstileToken },
		...headers,
	});
}

async function signedIn(username: string, options: SignInOptions = {}): Promise<SessionBody> {
	const response = await signIn(username, PASSWORD, options);
	expect(response.status).toBe(200);
	return readJson<SessionBody>(response);
}

function sql<T>(username: string, work: (sql: SqlStorage) => T): Promise<T> {
	return runInDurableObject(actorStub(username), (_instance, state) => work(state.storage.sql));
}

function countRows(username: string, table: 'sessions' | 'failed_logins' | 'known_browsers'): Promise<number> {
	return sql(username, (storage) => storage.exec<{ count: number }>(`SELECT count(*) AS count FROM ${table}`).one().count);
}

function tableNames(username: string): Promise<string[]> {
	return sql(username, (storage) =>
		storage
			.exec<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'`)
			.toArray()
			.map((row) => row.name),
	);
}

/** Fills the failure log up to the account-wide lock, from many networks. */
async function lockTheWholeAccount(username: string): Promise<void> {
	await sql(username, (storage) => {
		for (let failure = 0; failure < ACCOUNT_LIMITS.maxFailedLoginsAcrossAddresses; failure += 1) {
			const network = `v4:198.18.${Math.floor(failure / ACCOUNT_LIMITS.maxFailedLogins)}.1`;
			storage.exec(`INSERT INTO failed_logins (at_ms, client_key) VALUES (?, ?)`, Date.now(), network);
		}
	});
}

async function makeSessionStale(username: string, token: string, ageMs: number): Promise<void> {
	const tokenHash = await hashSessionToken(token);
	await sql(username, (storage) => {
		storage.exec(`UPDATE sessions SET authenticated_at_ms = ? WHERE token_hash = ?`, Date.now() - ageMs, tokenHash);
	});
}

async function security(token: string): Promise<AccountSecurityView> {
	const response = await call('GET', '/accounts/me/security', { token });
	expect(response.status).toBe(200);
	return readJson<AccountSecurityView>(response);
}

interface TurnstileCall {
	readonly token: string | null | undefined;
	readonly remoteIp: string | null | undefined;
	readonly action: string | undefined;
}

describe('account security', () => {
	const restores: (() => void)[] = [];

	afterEach(() => {
		for (const restore of restores.splice(0).reverse()) restore();
		vi.restoreAllMocks();
		vi.useRealTimers();
	});

	function replaceChecks(replacement: Partial<AccountOutsideChecks>): void {
		restores.push(replaceAccountOutsideChecksForTests(replacement));
	}

	/** Turnstile switched on: the token "human" passes, anything else fails. */
	function turnstileOn(): TurnstileCall[] {
		const calls: TurnstileCall[] = [];
		replaceChecks({
			turnstile: () => ({
				verify: async (token, remoteIp, action): Promise<TurnstileOutcome> => {
					calls.push({ token, remoteIp, action });
					return token === 'human' ? 'passed' : 'failed';
				},
			}),
		});
		return calls;
	}

	/** Turnstile switched on but Cloudflare not answering: any token comes back unverified. */
	function turnstileUnanswered(): void {
		replaceChecks({
			turnstile: () => ({
				verify: async (token): Promise<TurnstileOutcome> => (typeof token === 'string' && token.length > 0 ? 'unverified' : 'failed'),
			}),
		});
	}

	function leakedPasswords(...leaked: string[]): string[] {
		const asked: string[] = [];
		replaceChecks({
			leakedPassword: async (password): Promise<LeakCheckResult> => {
				asked.push(password);
				return leaked.includes(password) ? 'leaked' : 'not-found';
			},
		});
		return asked;
	}

	describe('the account-wide lock (review finding 2)', () => {
		it('lets a browser that signed in before skip it, and keeps everyone else out', async () => {
			const username = uniqueUsername('known');
			const creator = browserId();
			const laptop = browserId();
			expect((await call('POST', '/accounts', { body: { username, password: PASSWORD }, device: creator })).status).toBe(201);
			await signedIn(username, { device: laptop, address: uniqueAddress() });
			await lockTheWholeAccount(username);

			const stranger = await signIn(username, PASSWORD, { device: browserId(), address: uniqueAddress() });
			await expectError(stranger, 429, 'RATE_LIMITED');
			expect(Number(stranger.headers.get('Retry-After'))).toBeGreaterThan(0);
			await expectError(await signIn(username, PASSWORD, { address: uniqueAddress() }), 429, 'RATE_LIMITED');

			await signedIn(username, { device: creator, address: uniqueAddress() });
			await signedIn(username, { device: laptop, address: uniqueAddress() });
			await expectError(await signIn(username, 'wrong password', { device: laptop, address: uniqueAddress() }), 401, 'INVALID_CREDENTIALS');
		});

		it('still applies the per-network lock to a browser it knows', async () => {
			const username = uniqueUsername('netlock');
			const owner = browserId();
			const network = uniqueAddress();
			await signup(username);
			await signedIn(username, { device: owner });

			for (let attempt = 0; attempt < ACCOUNT_LIMITS.maxFailedLogins; attempt += 1) {
				await expectError(await signIn(username, `guess-${attempt}`, { device: owner, address: network }), 401, 'INVALID_CREDENTIALS');
			}
			await expectError(await signIn(username, PASSWORD, { device: owner, address: network }), 429, 'RATE_LIMITED');
			await signedIn(username, { device: owner, address: uniqueAddress() });
		});

		it('makes a new browser wait it out, even after it passes the human check (security finding LD1)', async () => {
			const username = uniqueUsername('human');
			await signup(username);
			await lockTheWholeAccount(username);
			turnstileOn();
			const address = uniqueAddress();

			for (const turnstileToken of [undefined, 'bot', 'human']) {
				const refused = await signIn(username, PASSWORD, { device: browserId(), address, turnstileToken });
				expect((await expectError(refused, 429, 'RATE_LIMITED')).error).toMatch(
					/^Someone has been trying to guess this account’s password\. Try again in \d+ minutes?, or log in with a passkey or Google\.$/,
				);
				expect(Number(refused.headers.get('Retry-After'))).toBeGreaterThan(0);
			}
		});

		it('stays shut when Cloudflare could not answer the human check', async () => {
			const username = uniqueUsername('unverif');
			await signup(username);
			await lockTheWholeAccount(username);
			turnstileUnanswered();

			const refused = await signIn(username, PASSWORD, { device: browserId(), address: uniqueAddress(), turnstileToken: 'anything' });
			await expectError(refused, 429, 'RATE_LIMITED');
			expect(Number(refused.headers.get('Retry-After'))).toBeGreaterThan(0);
		});

		it('forgets a browser 60 days after its last successful sign-in', async () => {
			const username = uniqueUsername('oldbr');
			const laptop = browserId();
			await signup(username);
			await signedIn(username, { device: laptop, address: uniqueAddress() });
			await lockTheWholeAccount(username);
			const setLastSignIn = (ageMs: number) =>
				sql(username, (storage) => storage.exec(`UPDATE known_browsers SET last_signed_in_at_ms = ?`, Date.now() - ageMs));

			await setLastSignIn(ACCOUNT_LIMITS.knownBrowserMaxAgeMs - DAY_MS);
			await signedIn(username, { device: laptop, address: uniqueAddress() });
			await setLastSignIn(ACCOUNT_LIMITS.knownBrowserMaxAgeMs + MINUTE_MS);
			await expectError(await signIn(username, PASSWORD, { device: laptop, address: uniqueAddress() }), 429, 'RATE_LIMITED');
			expect(ACCOUNT_LIMITS.knownBrowserMaxAgeMs).toBe(60 * DAY_MS);

			// A later sign-in from any browser tidies the expired one away.
			await sql(username, (storage) => storage.exec(`DELETE FROM failed_logins`));
			await signedIn(username, { device: browserId(), address: uniqueAddress() });
			expect(await countRows(username, 'known_browsers')).toBe(1);
		});

		it('remembers at most 20 browsers, by hash only', async () => {
			const username = uniqueUsername('browsers');
			await signup(username);
			const devices = Array.from({ length: ACCOUNT_LIMITS.maxKnownBrowsers + 1 }, browserId);
			for (const device of devices) await signedIn(username, { device });

			const stored = await sql(username, (storage) =>
				storage.exec<{ device_key: string }>(`SELECT device_key FROM known_browsers`).toArray(),
			);
			expect(stored).toHaveLength(ACCOUNT_LIMITS.maxKnownBrowsers);
			const keyOf = (device: string) => deviceKey(new Request('https://example.com', { headers: { 'X-Device': device } }));
			const storedKeys = stored.map((row) => row.device_key);
			expect(storedKeys).not.toContain(await keyOf(devices[0] ?? ''));
			expect(storedKeys).toContain(await keyOf(devices.at(-1) ?? ''));
			expect(JSON.stringify(stored)).not.toContain(devices.at(-1));
		});

		it('ignores a browser id that is not in the web app’s shape', async () => {
			const username = uniqueUsername('badid');
			await signup(username);
			await signedIn(username, { device: 'short' });
			expect(await countRows(username, 'known_browsers')).toBe(0);
		});
	});

	describe('repeated failures from one network', () => {
		it('ask that network for the human check after 3 failures when Turnstile is on', async () => {
			const username = uniqueUsername('three');
			await signup(username);
			const network = uniqueAddress();
			for (let attempt = 0; attempt < ACCOUNT_LIMITS.failedLoginsBeforeHumanCheck; attempt += 1) {
				await expectError(await signIn(username, `guess-${attempt}`, { address: network }), 401, 'INVALID_CREDENTIALS');
			}
			turnstileOn();

			await expectError(await signIn(username, PASSWORD, { address: network }), 403, 'TURNSTILE_REQUIRED');
			await signedIn(username, { address: uniqueAddress() });
			await signedIn(username, { address: network, turnstileToken: 'human' });
		});

		it('let that network through when Cloudflare could not answer the check', async () => {
			const username = uniqueUsername('threeunv');
			await signup(username);
			const network = uniqueAddress();
			for (let attempt = 0; attempt < ACCOUNT_LIMITS.failedLoginsBeforeHumanCheck; attempt += 1) {
				await expectError(await signIn(username, `guess-${attempt}`, { address: network }), 401, 'INVALID_CREDENTIALS');
			}
			turnstileUnanswered();

			await expectError(await signIn(username, PASSWORD, { address: network }), 403, 'TURNSTILE_REQUIRED');
			await signedIn(username, { address: network, turnstileToken: 'anything' });
			// Sign-up lets an unanswered check through too.
			expect(
				(await call('POST', '/accounts', { body: { username: uniqueUsername('unvsignup'), password: PASSWORD, turnstileToken: 'x' } }))
					.status,
			).toBe(201);
		});

		it('do not ask for it while Turnstile is off', async () => {
			const username = uniqueUsername('threeoff');
			await signup(username);
			const network = uniqueAddress();
			for (let attempt = 0; attempt < ACCOUNT_LIMITS.failedLoginsBeforeHumanCheck; attempt += 1) {
				await expectError(await signIn(username, `guess-${attempt}`, { address: network }), 401, 'INVALID_CREDENTIALS');
			}
			await signedIn(username, { address: network });
		});
	});

	describe('one password tried across many usernames (password spraying)', () => {
		it('slows a network that keeps failing sign-ins on any usernames, and never counts a successful one', async () => {
			vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
			const network = uniqueAddress();
			const username = uniqueUsername('sprayed');
			const known = browserId();
			await signup(username);
			await signedIn(username, { device: known, address: uniqueAddress() });
			const failures = CLIENT_RATE_LIMITS.loginFailure;
			const logins = CLIENT_RATE_LIMITS.login;
			expect(failures).toEqual({ capacity: 30, refillPerSecond: 1 / 30 });
			expect(failures.capacity).toBe(logins.capacity);
			expect(failures.refillPerSecond).toBeLessThan(logins.refillPerSecond);

			// One common password on a different username each time, the whole burst but one.
			for (let attempt = 0; attempt < failures.capacity - 1; attempt += 1) {
				await expectError(await signIn(uniqueUsername(`spray${attempt}`), 'Summer2026!', { address: network }), 401, 'INVALID_CREDENTIALS');
			}
			// 20 s later the sign-in limit has four more tries, the failure budget not one more whole one.
			vi.setSystemTime(Date.now() + 20_000);
			// Had these counted as failures, the second would already be refused.
			for (let success = 0; success < 3; success += 1) await signedIn(username, { address: network });
			await expectError(await signIn(username, 'Summer2026!', { address: network }), 401, 'INVALID_CREDENTIALS');

			const stopped = await signIn(username, PASSWORD, { address: network });
			const refused = await expectError(stopped, 429, 'RATE_LIMITED');
			expect(refused.error).toMatch(
				/^Lots of wrong passwords came from this network\. Try again in \d+ minutes?, or log in with a passkey or Google\.$/,
			);
			expect(Number(stopped.headers.get('Retry-After'))).toBeGreaterThan(0);

			// Ten seconds on, the sign-in limit has two more tries and the failure budget is still spent.
			vi.setSystemTime(Date.now() + 10_000);
			// A made-up username gets the same answer, so it says nothing about which names exist.
			const unknown = await expectError(await signIn(uniqueUsername('sprayend'), 'Summer2026!', { address: network }), 429, 'RATE_LIMITED');
			expect(unknown.error).toMatch(/^Lots of wrong passwords came from this network\./);
			// A browser this account knows still signs in from the same network (finding: spray gate).
			await signedIn(username, { address: network, device: known });
			await signedIn(username, { address: uniqueAddress() });
		});
	});

	describe('guessing (review finding 3)', () => {
		it('spends a full password check on a username that does not exist', async () => {
			const deriveBits = vi.spyOn(crypto.subtle, 'deriveBits');

			await expectError(await signIn(uniqueUsername('nobody'), PASSWORD), 401, 'INVALID_CREDENTIALS');

			expect(deriveBits).toHaveBeenCalledTimes(1);
			expect(deriveBits.mock.calls[0]?.[0]).toMatchObject({ name: 'PBKDF2', iterations: ACCOUNT_LIMITS.pbkdf2Iterations });
		});

		it('needs 8 characters for a new password and still signs in with an older, shorter one', async () => {
			const username = uniqueUsername('short');
			const refused = await expectError(await call('POST', '/accounts', { body: { username, password: 'seven77' } }), 400, 'INVALID_INPUT');
			expect(refused.error).toContain('8');
			expect(await tableNames(username)).toEqual([]);

			const { token } = await signup(username, 'eight888');
			const oldStyle = await hashPassword('sixsix');
			await sql(username, (storage) => writePassword(storage, oldStyle));
			expect((await signIn(username, 'sixsix')).status).toBe(200);
			await expectError(
				await call('POST', '/accounts/me/password', { token, body: { currentPassword: 'sixsix', newPassword: 'seven77' } }),
				400,
				'INVALID_INPUT',
			);
		});

		it('refuses a new password found in a data leak, and sends the check only the password', async () => {
			const asked = leakedPasswords('password123');
			const username = uniqueUsername('leak');

			const refused = await expectError(
				await call('POST', '/accounts', { body: { username, password: 'password123' } }),
				400,
				'PASSWORD_LEAKED',
			);
			expect(refused.error).toBe('That password has shown up in a data leak. Pick a different one.');
			expect(await tableNames(username)).toEqual([]);
			expect(asked).toEqual(['password123']);

			const { token } = await signup(username);
			await expectError(
				await call('POST', '/accounts/me/password', { token, body: { currentPassword: PASSWORD, newPassword: 'password123' } }),
				400,
				'PASSWORD_LEAKED',
			);
			expect((await signIn(username, PASSWORD)).status).toBe(200);
		});

		it('lets a password through when the leak check could not answer', async () => {
			replaceChecks({ leakedPassword: async () => 'unchecked' });
			await signup(uniqueUsername('unchecked'));
		});

		it('asks for the human check at sign-up when Turnstile is on', async () => {
			const calls = turnstileOn();
			const username = uniqueUsername('signupck');
			const address = uniqueAddress();

			await expectError(await call('POST', '/accounts', { body: { username, password: PASSWORD }, address }), 403, 'TURNSTILE_REQUIRED');
			await expectError(
				await call('POST', '/accounts', { body: { username, password: PASSWORD, turnstileToken: 'bot' }, address }),
				403,
				'TURNSTILE_REQUIRED',
			);
			expect(await tableNames(username)).toEqual([]);
			const created = await call('POST', '/accounts', { body: { username, password: PASSWORD, turnstileToken: 'human' }, address });
			expect(created.status).toBe(201);

			expect(calls).toEqual([
				{ token: null, remoteIp: address, action: 'signup' },
				{ token: 'bot', remoteIp: address, action: 'signup' },
				{ token: 'human', remoteIp: address, action: 'signup' },
			]);
		});
	});

	describe('public display names', () => {
		it('run the word filter on sign-up and on change', async () => {
			const unkind = await expectError(
				await call('POST', '/accounts', { body: { username: uniqueUsername('name'), password: PASSWORD, displayName: 'Shit Head' } }),
				400,
				'INVALID_INPUT',
			);
			expect(unkind.error).toBe('That name isn’t allowed here. Pick a different one.');

			const unkindUsername = `shit_${uniqueUsername('x').slice(-8)}`;
			const asName = await expectError(
				await call('POST', '/accounts', { body: { username: unkindUsername, password: PASSWORD } }),
				400,
				'INVALID_INPUT',
			);
			expect(asName.error).toBe('That username isn’t allowed here. Pick a different one.');
			expect(await tableNames(unkindUsername)).toEqual([]);

			const username = uniqueUsername('kind');
			const { token } = await signup(username, PASSWORD, 'Sketchy Pal');
			const changed = await expectError(
				await call('PATCH', '/accounts/me', { token, body: { displayName: 'B1tch' } }),
				400,
				'INVALID_INPUT',
			);
			expect(changed.error).toBe('That name isn’t allowed here. Pick a different one.');
			expect((await getMe(token)).displayName).toBe('Sketchy Pal');
		});

		it('are refused by the account itself too, not only at the front door', async () => {
			const username = uniqueUsername('direct');
			expect(await actorStub(username).signup({ username, password: PASSWORD, displayName: 'fuck' })).toMatchObject({
				ok: false,
				code: 'INVALID_INPUT',
			});
			expect(await tableNames(username)).toEqual([]);
		});
	});

	describe('session times (review finding 4)', () => {
		it('ends a session 60 days after its sign-in, however often it is used', async () => {
			const username = uniqueUsername('maxage');
			const { token } = await signup(username);
			await makeSessionStale(username, token, ACCOUNT_LIMITS.sessionMaxAgeMs - MINUTE_MS);
			const before = await sql(username, (storage) =>
				storage.exec<{ authenticated_at_ms: number }>(`SELECT authenticated_at_ms FROM sessions`).one(),
			);
			await getMe(token);
			const after = await sql(username, (storage) =>
				storage
					.exec<{ authenticated_at_ms: number; last_used_at_ms: number }>(`SELECT authenticated_at_ms, last_used_at_ms FROM sessions`)
					.one(),
			);
			expect(after.authenticated_at_ms).toBe(before.authenticated_at_ms);
			expect(Date.now() - after.last_used_at_ms).toBeLessThan(MINUTE_MS);

			await makeSessionStale(username, token, ACCOUNT_LIMITS.sessionMaxAgeMs + 1_000);
			await expectError(await call('GET', '/accounts/me', { token }), 401, 'UNAUTHORIZED');
			expect(await countRows(username, 'sessions')).toBe(0);
		});

		it('brings sessions stored before the sign-in time was kept up to date, giving each 60 days from the migration', async () => {
			const username = uniqueUsername('oldrows');
			await signup(username);
			const recent = `${username}.${'r'.repeat(43)}`;
			const ancient = `${username}.${'o'.repeat(43)}`;
			const recentHash = await hashSessionToken(recent);
			const ancientHash = await hashSessionToken(ancient);
			const nowMs = Date.now();
			await sql(username, (storage) => {
				storage.exec(`DROP TABLE sessions`);
				storage.exec(`DROP TABLE known_browsers`);
				storage.exec(
					`CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, created_at_ms INTEGER NOT NULL, last_used_at_ms INTEGER NOT NULL)`,
				);
				storage.exec(`INSERT INTO sessions VALUES (?, ?, ?)`, recentHash, nowMs - DAY_MS, nowMs - MINUTE_MS);
				storage.exec(`INSERT INTO sessions VALUES (?, ?, ?)`, ancientHash, nowMs - 61 * DAY_MS, nowMs - MINUTE_MS);
			});
			await evictDurableObject(actorStub(username));

			// The first deploy signs nobody out: a session from 61 days ago still works.
			expect((await getMe(recent)).username).toBe(username);
			expect((await getMe(ancient)).username).toBe(username);
			const migrated = await sql(username, (storage) => {
				migrateAccountSchema(storage, Date.now() + DAY_MS);
				return storage
					.exec<{ token_hash: string; created_at_ms: number; authenticated_at_ms: number }>(
						`SELECT token_hash, created_at_ms, authenticated_at_ms FROM sessions`,
					)
					.toArray();
			});
			for (const hash of [recentHash, ancientHash]) {
				const row = migrated.find((stored) => stored.token_hash === hash);
				// Almost 60 days from the migration, and never a recent sign-in.
				expect(row?.authenticated_at_ms).toBeGreaterThanOrEqual(signInTimeForSessionsStoredBeforeItMs(nowMs));
				expect(row?.authenticated_at_ms).toBeLessThan(Date.now() - ACCOUNT_LIMITS.freshSignInMs);
			}
			expect(migrated.find((row) => row.token_hash === ancientHash)?.created_at_ms).toBe(nowMs - 61 * DAY_MS);
			// Running it again changes nothing.
			expect(migrated.every((row) => row.authenticated_at_ms < nowMs + DAY_MS)).toBe(true);
			// Sixty days after the migration it ends like any other session.
			await makeSessionStale(username, ancient, ACCOUNT_LIMITS.sessionMaxAgeMs + 1_000);
			await expectError(await call('GET', '/accounts/me', { token: ancient }), 401, 'UNAUTHORIZED');
			expect(await countRows(username, 'sessions')).toBe(1);
			expect(await tableNames(username)).toContain('known_browsers');
			await signedIn(username, { device: browserId() });
			expect(await countRows(username, 'known_browsers')).toBe(1);
		});

		it('never lets a session stored before the sign-in time was kept count as a fresh sign-in', async () => {
			const username = uniqueUsername('oldfresh');
			await signup(username);
			const old = `${username}.${'f'.repeat(43)}`;
			const oldHash = await hashSessionToken(old);
			const nowMs = Date.now();
			await sql(username, (storage) => {
				storage.exec(`DROP TABLE sessions`);
				storage.exec(
					`CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, created_at_ms INTEGER NOT NULL, last_used_at_ms INTEGER NOT NULL)`,
				);
				storage.exec(`INSERT INTO sessions VALUES (?, ?, ?)`, oldHash, nowMs - 30 * DAY_MS, nowMs - MINUTE_MS);
			});
			await evictDurableObject(actorStub(username));

			// The holder of the old token opens the account first, which runs the migration.
			expect(await security(old)).toMatchObject({ freshSignIn: false, masterKeySignIn: false });
			await expectError(await call('POST', '/accounts/passkeys/register/options', { token: old }), 403, 'REAUTH_REQUIRED');
			await expectError(await call('POST', '/accounts/me/sign-out-others', { token: old }), 403, 'MASTER_KEY_REQUIRED');
			// Removing the password asks for the password itself, however fresh the session (decision t).
			await expectError(await call('DELETE', '/accounts/me/password', { token: old, body: {} }), 400, 'INVALID_INPUT');
			// The session itself still works.
			expect((await getMe(old)).username).toBe(username);
			expect((await signIn(username, PASSWORD)).status).toBe(200);
		});

		it('gives new accounts the same sessions table as migrated ones, so an older Worker can still sign in to them', async () => {
			const username = uniqueUsername('rollback');
			await signup(username);
			const columns = await sql(username, (storage) =>
				storage.exec<{ name: string; notnull: number }>(`SELECT name, "notnull" FROM pragma_table_info('sessions')`).toArray(),
			);
			expect(columns.find((column) => column.name === 'authenticated_at_ms')).toMatchObject({ notnull: 0 });

			// The insert the Worker before this change made, as a rollback would run it.
			const older = `${username}.${'p'.repeat(43)}`;
			const madeAtMs = Date.now() - 20 * MINUTE_MS;
			const olderHash = await hashSessionToken(older);
			await sql(username, (storage) => {
				storage.exec(`INSERT INTO sessions (token_hash, created_at_ms, last_used_at_ms) VALUES (?, ?, ?)`, olderHash, madeAtMs, madeAtMs);
			});
			expect((await getMe(older)).username).toBe(username);
			expect(await security(older)).toMatchObject({ sessionCount: 2, freshSignIn: false });
		});

		it('knows when a sign-in is fresh and when a session has run out', () => {
			const nowMs = 1_000 * DAY_MS;
			expect(requireFreshSignIn({ authenticatedAtMs: nowMs - ACCOUNT_LIMITS.freshSignInMs }, nowMs)).toBeNull();
			expect(requireFreshSignIn({ authenticatedAtMs: nowMs - ACCOUNT_LIMITS.freshSignInMs - 1 }, nowMs)).toMatchObject({
				ok: false,
				code: 'REAUTH_REQUIRED',
			});
			expect(sessionHasExpired({ lastUsedAtMs: nowMs, authenticatedAtMs: nowMs - ACCOUNT_LIMITS.sessionMaxAgeMs }, nowMs)).toBe(false);
			expect(sessionHasExpired({ lastUsedAtMs: nowMs, authenticatedAtMs: nowMs - ACCOUNT_LIMITS.sessionMaxAgeMs - 1 }, nowMs)).toBe(true);
			expect(sessionHasExpired({ lastUsedAtMs: nowMs - ACCOUNT_LIMITS.sessionIdleMs - 1, authenticatedAtMs: nowMs }, nowMs)).toBe(true);
			expect(ACCOUNT_LIMITS.sessionMaxAgeMs).toBe(60 * DAY_MS);
			expect(ACCOUNT_LIMITS.freshSignInMs).toBe(10 * MINUTE_MS);
		});
	});

	describe('security answers', () => {
		it('list sign-in methods, sessions and whether this sign-in is fresh', async () => {
			const username = uniqueUsername('view');
			const { token } = await signup(username);
			expect(await security(token)).toEqual({
				methods: { password: true, passkeys: 0, google: false },
				sessionCount: 1,
				freshSignIn: true,
				masterKeySignIn: true,
			});

			await signedIn(username);
			await makeSessionStale(username, token, 11 * MINUTE_MS);
			expect(await security(token)).toMatchObject({ sessionCount: 2, freshSignIn: false, masterKeySignIn: false });
			await expectError(await call('GET', '/accounts/me/security', { token: `${username}.${'x'.repeat(43)}` }), 401, 'UNAUTHORIZED');
			await expectError(await call('GET', '/accounts/me/security'), 401, 'UNAUTHORIZED');
		});
	});

	describe('changing the password', () => {
		it('checks the current password, gives this browser a new token and signs out every other session', async () => {
			const username = uniqueUsername('change');
			const here = browserId();
			const elsewhere = browserId();
			const created = await call('POST', '/accounts', { body: { username, password: PASSWORD }, device: here });
			expect(created.status).toBe(201);
			const { token } = await readJson<SessionBody>(created);
			const other = await signedIn(username, { device: elsewhere });
			const address = uniqueAddress();

			const wrong = await expectError(
				await call('POST', '/accounts/me/password', { token, address, body: { currentPassword: 'not it', newPassword: NEW_PASSWORD } }),
				403,
				'WRONG_PASSWORD',
			);
			expect(wrong.error).toBe('That current password isn’t right.');
			await getMe(token);
			await getMe(other.token);

			const changed = await call('POST', '/accounts/me/password', {
				token,
				address,
				device: here,
				body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
			});
			expect(changed.status).toBe(200);
			const answer = await readJson<AccountSecurityView & { token: string }>(changed);
			expect(answer).toEqual({
				methods: { password: true, passkeys: 0, google: false },
				sessionCount: 1,
				freshSignIn: true,
				masterKeySignIn: true,
				token: expect.any(String),
			});
			// The old token ends with every other session, so a copy of it is
			// worth nothing (security finding F2); this browser carries on with
			// the new one.
			expect(answer.token).not.toBe(token);
			await getMe(answer.token);
			await expectError(await call('GET', '/accounts/me', { token }), 401, 'UNAUTHORIZED');
			await expectError(await call('GET', '/accounts/me', { token: other.token }), 401, 'UNAUTHORIZED');
			await expectError(await signIn(username, PASSWORD), 401, 'INVALID_CREDENTIALS');
			expect((await signIn(username, NEW_PASSWORD)).status).toBe(200);

			const known = await sql(username, (storage) =>
				storage.exec<{ device_key: string }>(`SELECT device_key FROM known_browsers`).toArray(),
			);
			const hereKey = await deviceKey(new Request('https://example.com', { headers: { 'X-Device': here } }));
			expect(known.map((row) => row.device_key)).toEqual([hereKey]);
		});

		it('counts wrong current passwords against the network, like sign-in failures', async () => {
			const username = uniqueUsername('chguess');
			const { token } = await signup(username);
			const network = uniqueAddress();
			for (let attempt = 0; attempt < ACCOUNT_LIMITS.maxFailedLogins; attempt += 1) {
				await expectError(
					await call('POST', '/accounts/me/password', {
						token,
						address: network,
						body: { currentPassword: `guess-${attempt}`, newPassword: NEW_PASSWORD },
					}),
					403,
					'WRONG_PASSWORD',
				);
			}
			await expectError(
				await call('POST', '/accounts/me/password', {
					token,
					address: network,
					body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
				}),
				429,
				'RATE_LIMITED',
			);
			await getMe(token);
		});

		it('keeps a stolen session from guessing past the account-wide lock, even with the owner’s browser id', async () => {
			const username = uniqueUsername('chlock');
			const owner = browserId();
			const created = await call('POST', '/accounts', { body: { username, password: PASSWORD }, device: owner });
			expect(created.status).toBe(201);
			const { token } = await readJson<SessionBody>(created);
			await lockTheWholeAccount(username);
			const change = { currentPassword: PASSWORD, newPassword: NEW_PASSWORD };

			const thief = await call('POST', '/accounts/me/password', { token, device: browserId(), address: uniqueAddress(), body: change });
			expect((await expectError(thief, 429, 'RATE_LIMITED')).error).toBe('Too many tries. Wait a few minutes and try again.');
			expect(Number(thief.headers.get('Retry-After'))).toBeGreaterThan(0);
			await expectError(
				await call('POST', '/accounts/me/password', { token, address: uniqueAddress(), body: change }),
				429,
				'RATE_LIMITED',
			);
			expect((await signIn(username, PASSWORD, { device: owner, address: uniqueAddress() })).status).toBe(200);

			// The browser id sits next to the token in the browser's storage, so it lets no one past the lock here (third review).
			const withOwnersBrowser = await call('POST', '/accounts/me/password', {
				token,
				device: owner,
				address: uniqueAddress(),
				body: change,
			});
			expect((await expectError(withOwnersBrowser, 429, 'RATE_LIMITED')).error).toBe('Too many tries. Wait a few minutes and try again.');
			expect((await signIn(username, PASSWORD, { device: owner, address: uniqueAddress() })).status).toBe(200);
		});

		it('ends a sign-in that checked the old password while the change was being saved', async () => {
			const username = uniqueUsername('chrace');
			const { token } = await signup(username);
			const held = holdNextPasswordCheck();

			const racing = signIn(username, PASSWORD, { address: uniqueAddress() });
			await held.reached();
			const changed = await call('POST', '/accounts/me/password', {
				token,
				address: uniqueAddress(),
				body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
			});
			expect(changed.status).toBe(200);
			held.release();

			await expectError(await racing, 401, 'INVALID_CREDENTIALS');
			expect(await countRows(username, 'sessions')).toBe(1);
			await getMe((await readJson<{ token: string }>(changed)).token);
			expect((await signIn(username, NEW_PASSWORD, { address: uniqueAddress() })).status).toBe(200);
		});

		it('refuses a missing session, a bad body and a body that is not JSON', async () => {
			const username = uniqueUsername('changebad');
			const { token } = await signup(username);
			const body = { currentPassword: PASSWORD, newPassword: NEW_PASSWORD };
			await expectError(await call('POST', '/accounts/me/password', { body }), 401, 'UNAUTHORIZED');
			await expectError(await call('POST', '/accounts/me/password', { token, body: { ...body, extra: 1 } }), 400, 'INVALID_INPUT');
			const short = await expectError(
				await call('POST', '/accounts/me/password', { token, body: { currentPassword: PASSWORD, newPassword: 'short' } }),
				400,
				'INVALID_INPUT',
			);
			expect(short.error).toContain('8');
			expect(short.error).not.toMatch(/newPassword|currentPassword|:/);
			await expectError(await call('POST', '/accounts/me/password', { token, body, contentType: 'text/plain' }), 415, 'INVALID_INPUT');
			await expectError(await call('POST', '/accounts/me/password', { token }), 415, 'INVALID_INPUT');
			expect((await signIn(username, PASSWORD)).status).toBe(200);
		});
	});

	describe('signing out other devices', () => {
		it('works without a body from a fresh sign-in and keeps this session', async () => {
			const username = uniqueUsername('others');
			const { token } = await signup(username);
			const other = await signedIn(username);

			const response = await call('POST', '/accounts/me/sign-out-others', { token });
			expect(response.status).toBe(200);
			expect(await readJson<AccountSecurityView>(response)).toMatchObject({ sessionCount: 1, freshSignIn: true });
			await getMe(token);
			await expectError(await call('GET', '/accounts/me', { token: other.token }), 401, 'UNAUTHORIZED');
		});

		it('asks for a fresh sign-in with the password first, and a new sign-in from this browser replaces the old session', async () => {
			const username = uniqueUsername('reauth');
			const device = browserId();
			const { token: old } = await signup(username);
			const other = await signedIn(username);
			await makeSessionStale(username, old, ACCOUNT_LIMITS.freshSignInMs + MINUTE_MS);

			const asked = await expectError(await call('POST', '/accounts/me/sign-out-others', { token: old }), 403, 'MASTER_KEY_REQUIRED');
			expect(asked.error).toBe('To do this, sign in again with your password.');
			await getMe(old);
			await getMe(other.token);

			const fresh = await signedIn(username, { device });
			expect((await call('POST', '/accounts/me/sign-out-others', { token: fresh.token, device })).status).toBe(200);
			await getMe(fresh.token);
			await expectError(await call('GET', '/accounts/me', { token: old }), 401, 'UNAUTHORIZED');
			await expectError(await call('GET', '/accounts/me', { token: other.token }), 401, 'UNAUTHORIZED');
		});
	});

	describe('routes', () => {
		it('answer wrong methods with 405 and missing sessions with 401', async () => {
			const security = await call('POST', '/accounts/me/security');
			expect(security.status).toBe(405);
			expect(security.headers.get('Allow')).toBe('GET');
			for (const [path, allow] of [
				['/accounts/me/password', 'POST, DELETE'],
				['/accounts/me/sign-out-others', 'POST'],
			] as const) {
				const wrong = await call('GET', path);
				expect(wrong.status).toBe(405);
				expect(wrong.headers.get('Allow')).toBe(allow);
			}
			await expectError(await call('POST', '/accounts/me/sign-out-others'), 401, 'UNAUTHORIZED');
		});
	});
});
