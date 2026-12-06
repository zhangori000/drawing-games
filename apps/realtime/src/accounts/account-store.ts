import type { AccountStats } from '@drawing-games/game-core';

import type { StoredPassword } from './crypto';
import { parseStoredStats } from './stats';

export interface AccountRecord {
	readonly username: string;
	readonly displayName: string;
	readonly password: StoredPassword;
	readonly createdAtMs: number;
	readonly stats: AccountStats;
	/** The random id passkeys know this account by (base64url), or null before the first one. */
	readonly webAuthnUserId: string | null;
	/** The linked Google account number (`sub`), or null. Never an email. */
	readonly googleSub: string | null;
}

type AccountRow = {
	username: string;
	display_name: string;
	password_hash: string;
	password_salt: string;
	password_iterations: number;
	created_at_ms: number;
	stats_json: string;
	webauthn_user_id: string | null;
	google_sub: string | null;
};

export function readAccount(sql: SqlStorage): AccountRecord | null {
	const [row] = sql
		.exec<AccountRow>(
			`SELECT username, display_name, password_hash, password_salt, password_iterations, created_at_ms, stats_json, webauthn_user_id, google_sub
			FROM account WHERE id = 1`,
		)
		.toArray();
	if (row === undefined) return null;
	return {
		username: row.username,
		displayName: row.display_name,
		password: { hash: row.password_hash, salt: row.password_salt, iterations: row.password_iterations },
		createdAtMs: row.created_at_ms,
		stats: parseStoredStats(row.stats_json),
		webAuthnUserId: row.webauthn_user_id,
		googleSub: row.google_sub,
	};
}

export function insertAccount(sql: SqlStorage, account: AccountRecord): void {
	sql.exec(
		`INSERT INTO account (id, username, display_name, password_hash, password_salt, password_iterations, created_at_ms, stats_json, webauthn_user_id, google_sub)
		VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		account.username,
		account.displayName,
		account.password.hash,
		account.password.salt,
		account.password.iterations,
		account.createdAtMs,
		JSON.stringify(account.stats),
		account.webAuthnUserId,
		account.googleSub,
	);
}

export function writeDisplayName(sql: SqlStorage, displayName: string): void {
	sql.exec(`UPDATE account SET display_name = ? WHERE id = 1`, displayName);
}

export function writePassword(sql: SqlStorage, password: StoredPassword): void {
	sql.exec(
		`UPDATE account SET password_hash = ?, password_salt = ?, password_iterations = ? WHERE id = 1`,
		password.hash,
		password.salt,
		password.iterations,
	);
}

export function writeStats(sql: SqlStorage, stats: AccountStats): void {
	sql.exec(`UPDATE account SET stats_json = ? WHERE id = 1`, JSON.stringify(stats));
}

/**
 * Gives the account its WebAuthn user id the first time a passkey is added,
 * and returns the one it has. Every passkey of the account carries the same
 * id, so a second request never replaces it.
 */
export function ensureWebAuthnUserId(sql: SqlStorage, candidate: string): string {
	sql.exec(`UPDATE account SET webauthn_user_id = ? WHERE id = 1 AND webauthn_user_id IS NULL`, candidate);
	return sql.exec<{ id: string }>(`SELECT webauthn_user_id AS id FROM account WHERE id = 1`).one().id;
}

/** Links a Google account number to the account, or unlinks it with null. */
export function writeGoogleSub(sql: SqlStorage, sub: string | null): void {
	sql.exec(`UPDATE account SET google_sub = ? WHERE id = 1`, sub);
}
