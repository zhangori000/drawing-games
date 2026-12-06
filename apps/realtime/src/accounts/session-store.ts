import { SIGN_IN_WAYS, type SignInWay } from '@drawing-games/protocol';

import { ACCOUNT_LIMITS } from './limits';

/**
 * authenticated_at_ms is NULL in a session written by a Worker from before the
 * column (a rollback) or mid-migration; such a session signed in when it was
 * made.
 */
const SIGNED_IN_AT = 'COALESCE(authenticated_at_ms, created_at_ms)';

export interface StoredSession {
	readonly tokenHash: string;
	readonly createdAtMs: number;
	readonly lastUsedAtMs: number;
	/** When the player last proved who they are for this session: the real sign-in, not a later use. */
	readonly authenticatedAtMs: number;
	/**
	 * Which kind of way in that sign-in used (ADR 0015, decision t), or null
	 * for a session stored before it was kept, which never counts as the
	 * master key.
	 */
	readonly signedInWith: SignInWay | null;
}

type SessionRow = {
	token_hash: string;
	created_at_ms: number;
	last_used_at_ms: number;
	authenticated_at_ms: number;
	signed_in_with: string | null;
};

function signInWayOf(value: string | null): SignInWay | null {
	return SIGN_IN_WAYS.find((way) => way === value) ?? null;
}

/**
 * The order sessions are kept in once an account has more than
 * `maxSessions`: those that signed in with the password, then Google, then a
 * passkey or an unknown way, most recently used first within each, so the
 * last ones go. The master key is the
 * password when the account has one, else Google (decision t), so sign-ins
 * with a way in a thief added can never push the owner's master-key session
 * out (master-key review, MK-A1). An account with only passkeys keeps
 * least-recently-used order among its passkey sessions.
 */
const KEEP_ORDER = `CASE signed_in_with WHEN 'password' THEN 0 WHEN 'google' THEN 1 ELSE 2 END, last_used_at_ms DESC, rowid DESC`;

/**
 * Starts a session that signed in just now with `signedInWith`. A session
 * that takes another's place keeps that one's sign-in: pass its time. The
 * new session always stays; past the cap, the others go in KEEP_ORDER.
 */
export function insertSession(
	sql: SqlStorage,
	tokenHash: string,
	nowMs: number,
	signedInWith: SignInWay | null,
	authenticatedAtMs = nowMs,
): void {
	deleteExpiredSessions(sql, nowMs);
	sql.exec(
		`INSERT INTO sessions (token_hash, created_at_ms, last_used_at_ms, authenticated_at_ms, signed_in_with) VALUES (?, ?, ?, ?, ?)`,
		tokenHash,
		nowMs,
		nowMs,
		authenticatedAtMs,
		signedInWith,
	);
	sql.exec(
		`DELETE FROM sessions WHERE token_hash IN (
			SELECT token_hash FROM sessions WHERE token_hash <> ? ORDER BY ${KEEP_ORDER} LIMIT -1 OFFSET ?
		)`,
		tokenHash,
		ACCOUNT_LIMITS.maxSessions - 1,
	);
}

/**
 * A session ends 180 days after its last use, and 60 days after its sign-in
 * however often it is used, so a stolen token stops working on its own.
 */
export function sessionHasExpired(session: Pick<StoredSession, 'lastUsedAtMs' | 'authenticatedAtMs'>, nowMs: number): boolean {
	return nowMs - session.lastUsedAtMs > ACCOUNT_LIMITS.sessionIdleMs || nowMs - session.authenticatedAtMs > ACCOUNT_LIMITS.sessionMaxAgeMs;
}

export function isFreshSignIn(session: Pick<StoredSession, 'authenticatedAtMs'>, nowMs: number): boolean {
	return nowMs - session.authenticatedAtMs <= ACCOUNT_LIMITS.freshSignInMs;
}

export function touchSession(sql: SqlStorage, tokenHash: string, nowMs: number): StoredSession | null {
	const [row] = sql
		.exec<SessionRow>(
			`SELECT token_hash, created_at_ms, last_used_at_ms, ${SIGNED_IN_AT} AS authenticated_at_ms, signed_in_with FROM sessions WHERE token_hash = ?`,
			tokenHash,
		)
		.toArray();
	if (row === undefined) return null;
	const stored: StoredSession = {
		tokenHash: row.token_hash,
		createdAtMs: row.created_at_ms,
		lastUsedAtMs: row.last_used_at_ms,
		authenticatedAtMs: row.authenticated_at_ms,
		signedInWith: signInWayOf(row.signed_in_with),
	};
	if (sessionHasExpired(stored, nowMs)) {
		deleteSession(sql, tokenHash);
		return null;
	}
	const lastUsedAtMs = Math.max(nowMs, row.last_used_at_ms);
	sql.exec(`UPDATE sessions SET last_used_at_ms = ? WHERE token_hash = ?`, lastUsedAtMs, tokenHash);
	return { ...stored, lastUsedAtMs };
}

/**
 * Records that this session signed in just now with `signedInWith`, as when
 * a player types their first password into Add a password: they could sign
 * in with it at once anyway (master-key review, X8).
 */
export function markSessionSignedIn(sql: SqlStorage, tokenHash: string, nowMs: number, signedInWith: SignInWay): void {
	sql.exec(
		`UPDATE sessions SET signed_in_with = ?, authenticated_at_ms = ?, last_used_at_ms = max(last_used_at_ms, ?) WHERE token_hash = ?`,
		signedInWith,
		nowMs,
		nowMs,
		tokenHash,
	);
}

/**
 * Ends every session, the caller's too, and starts the one with this new
 * token in its place (security finding F2): a thief holding a copy of the old
 * token loses it. Call inside the caller's transaction.
 */
export function replaceEverySession(
	sql: SqlStorage,
	tokenHash: string,
	nowMs: number,
	signedInWith: SignInWay | null,
	authenticatedAtMs = nowMs,
): void {
	sql.exec(`DELETE FROM sessions`);
	insertSession(sql, tokenHash, nowMs, signedInWith, authenticatedAtMs);
}

export function sessionExists(sql: SqlStorage, tokenHash: string): boolean {
	return sql.exec(`SELECT 1 FROM sessions WHERE token_hash = ?`, tokenHash).toArray().length > 0;
}

export function deleteSession(sql: SqlStorage, tokenHash: string): void {
	sql.exec(`DELETE FROM sessions WHERE token_hash = ?`, tokenHash);
}

export function deleteSessionsOtherThan(sql: SqlStorage, tokenHash: string): void {
	sql.exec(`DELETE FROM sessions WHERE token_hash <> ?`, tokenHash);
}

export function countLiveSessions(sql: SqlStorage, nowMs: number): number {
	deleteExpiredSessions(sql, nowMs);
	return sql.exec<{ count: number }>(`SELECT count(*) AS count FROM sessions`).one().count;
}

function deleteExpiredSessions(sql: SqlStorage, nowMs: number): void {
	sql.exec(
		`DELETE FROM sessions WHERE last_used_at_ms < ? OR ${SIGNED_IN_AT} < ?`,
		nowMs - ACCOUNT_LIMITS.sessionIdleMs,
		nowMs - ACCOUNT_LIMITS.sessionMaxAgeMs,
	);
}

/**
 * What recent failed sign-ins mean for the next attempt from one network.
 * Each lock is the time left until it lifts, or null when it is not on.
 */
export interface FailedLoginState {
	/** This network failed too often: it waits, whichever browser it uses. */
	readonly networkLockedForMs: number | null;
	/** Failures across many networks: browsers that never proved the password here wait it out. */
	readonly accountLockedForMs: number | null;
	/** Failures from this network still inside the window. */
	readonly networkFailures: number;
}

export function failedLoginState(sql: SqlStorage, clientKey: string, nowMs: number): FailedLoginState {
	forgetExpiredFailedLogins(sql, nowMs);
	return {
		networkLockedForMs: lockedForMs(nthNewestFailureOfClientAtMs(sql, clientKey, ACCOUNT_LIMITS.maxFailedLogins), nowMs),
		accountLockedForMs: lockedForMs(nthNewestFailureOfAnyClientAtMs(sql, ACCOUNT_LIMITS.maxFailedLoginsAcrossAddresses), nowMs),
		networkFailures: sql.exec<{ count: number }>(`SELECT count(*) AS count FROM failed_logins WHERE client_key = ?`, clientKey).one().count,
	};
}

function lockedForMs(lockingFailureAtMs: number | null, nowMs: number): number | null {
	if (lockingFailureAtMs === null) return null;
	return Math.max(1, lockingFailureAtMs + ACCOUNT_LIMITS.failedLoginWindowMs - nowMs);
}

function nthNewestFailureOfClientAtMs(sql: SqlStorage, clientKey: string, n: number): number | null {
	const [row] = sql
		.exec<{ at_ms: number }>(
			`SELECT at_ms FROM failed_logins WHERE client_key = ? ORDER BY at_ms DESC, id DESC LIMIT 1 OFFSET ?`,
			clientKey,
			n - 1,
		)
		.toArray();
	return row?.at_ms ?? null;
}

function nthNewestFailureOfAnyClientAtMs(sql: SqlStorage, n: number): number | null {
	const [row] = sql
		.exec<{ at_ms: number }>(`SELECT at_ms FROM failed_logins ORDER BY at_ms DESC, id DESC LIMIT 1 OFFSET ?`, n - 1)
		.toArray();
	return row?.at_ms ?? null;
}

export function recordFailedLogin(sql: SqlStorage, clientKey: string, nowMs: number): void {
	sql.exec(`INSERT INTO failed_logins (at_ms, client_key) VALUES (?, ?)`, nowMs, clientKey);
}

export function clearFailedLoginsOfClient(sql: SqlStorage, clientKey: string): void {
	sql.exec(`DELETE FROM failed_logins WHERE client_key = ?`, clientKey);
}

export function forgetExpiredFailedLogins(sql: SqlStorage, nowMs: number): void {
	sql.exec(`DELETE FROM failed_logins WHERE at_ms <= ?`, nowMs - ACCOUNT_LIMITS.failedLoginWindowMs);
}

export function newestFailedLoginAtMs(sql: SqlStorage): number | null {
	return sql.exec<{ newest: number | null }>(`SELECT MAX(at_ms) AS newest FROM failed_logins`).one().newest;
}

/** A hashed X-Device key (see device.ts): 64 lower-case hex characters. */
const DEVICE_KEY = /^[0-9a-f]{64}$/;

export function isDeviceKey(value: unknown): value is string {
	return typeof value === 'string' && DEVICE_KEY.test(value);
}

/**
 * Whether this browser proved the password here (sign-up, a password sign-in
 * or a password change) within the last 60 days. A browser id copied from a
 * computer the owner once used stops skipping the account-wide lock on its
 * own. A passkey or Google sign-in never makes a browser known (third
 * master-key review, R3-ATK-2): otherwise a thief's passkey could sign in with
 * 20 invented browser ids, push every browser the owner uses out of the list,
 * and with the lock held on leave a password-only owner no way back in.
 */
export function isKnownBrowser(sql: SqlStorage, deviceKey: string, nowMs: number): boolean {
	return (
		sql
			.exec(
				`SELECT 1 FROM known_browsers WHERE device_key = ? AND last_signed_in_at_ms >= ?`,
				deviceKey,
				nowMs - ACCOUNT_LIMITS.knownBrowserMaxAgeMs,
			)
			.toArray().length > 0
	);
}

/**
 * Remembers a browser that just proved the password, keeping only the newest
 * few and forgetting any past their 60 days. Call it only after the password
 * was checked; see isKnownBrowser.
 */
export function rememberBrowser(sql: SqlStorage, deviceKey: string, nowMs: number): void {
	sql.exec(`DELETE FROM known_browsers WHERE last_signed_in_at_ms < ?`, nowMs - ACCOUNT_LIMITS.knownBrowserMaxAgeMs);
	sql.exec(
		`INSERT INTO known_browsers (device_key, last_signed_in_at_ms) VALUES (?, ?)
		ON CONFLICT (device_key) DO UPDATE SET last_signed_in_at_ms = max(last_signed_in_at_ms, excluded.last_signed_in_at_ms)`,
		deviceKey,
		nowMs,
	);
	sql.exec(
		`DELETE FROM known_browsers WHERE device_key IN (
			SELECT device_key FROM known_browsers ORDER BY last_signed_in_at_ms DESC, rowid DESC LIMIT -1 OFFSET ?
		)`,
		ACCOUNT_LIMITS.maxKnownBrowsers,
	);
}

/**
 * After a password change, "sign out other devices", or removing a passkey,
 * every passkey or the password, only the browser that asked stays known: a browser someone else signed in from loses its way
 * around the account-wide lock.
 */
export function forgetBrowsersOtherThan(sql: SqlStorage, deviceKey: string | null): void {
	if (deviceKey === null) sql.exec(`DELETE FROM known_browsers`);
	else sql.exec(`DELETE FROM known_browsers WHERE device_key <> ?`, deviceKey);
}
