import type { PasskeyView } from '@drawing-games/protocol';

/** Whether a passkey lives on one device or syncs between them, as the authenticator reports it. */
export type PasskeyDeviceType = 'singleDevice' | 'multiDevice';

export interface StoredPasskey {
	/** The account's own short id, used in addresses. */
	readonly id: string;
	/** The authenticator's credential id, base64url. */
	readonly credentialId: string;
	/** The COSE public key, base64url. */
	readonly publicKey: string;
	readonly counter: number;
	readonly transports: readonly string[];
	readonly deviceType: PasskeyDeviceType;
	readonly backedUp: boolean;
	readonly nickname: string;
	readonly createdAtMs: number;
	readonly lastUsedAtMs: number | null;
}

type PasskeyRow = {
	id: string;
	credential_id: string;
	public_key: string;
	counter: number;
	transports_json: string;
	device_type: string;
	backed_up: number;
	nickname: string;
	created_at_ms: number;
	last_used_at_ms: number | null;
};

const PASSKEY_COLUMNS =
	'id, credential_id, public_key, counter, transports_json, device_type, backed_up, nickname, created_at_ms, last_used_at_ms';

function parseTransports(json: string): string[] {
	try {
		const value: unknown = JSON.parse(json);
		return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
	} catch {
		return [];
	}
}

function fromRow(row: PasskeyRow): StoredPasskey {
	return {
		id: row.id,
		credentialId: row.credential_id,
		publicKey: row.public_key,
		counter: row.counter,
		transports: parseTransports(row.transports_json),
		deviceType: row.device_type === 'multiDevice' ? 'multiDevice' : 'singleDevice',
		backedUp: row.backed_up === 1,
		nickname: row.nickname,
		createdAtMs: row.created_at_ms,
		lastUsedAtMs: row.last_used_at_ms,
	};
}

/** Oldest first, so the list keeps its order as passkeys are added. */
export function listPasskeys(sql: SqlStorage): StoredPasskey[] {
	return sql.exec<PasskeyRow>(`SELECT ${PASSKEY_COLUMNS} FROM passkeys ORDER BY created_at_ms, rowid`).toArray().map(fromRow);
}

export function countPasskeys(sql: SqlStorage): number {
	return sql.exec<{ count: number }>(`SELECT count(*) AS count FROM passkeys`).one().count;
}

export function findPasskey(sql: SqlStorage, id: string): StoredPasskey | null {
	const [row] = sql.exec<PasskeyRow>(`SELECT ${PASSKEY_COLUMNS} FROM passkeys WHERE id = ?`, id).toArray();
	return row === undefined ? null : fromRow(row);
}

export function findPasskeyByCredentialId(sql: SqlStorage, credentialId: string): StoredPasskey | null {
	const [row] = sql.exec<PasskeyRow>(`SELECT ${PASSKEY_COLUMNS} FROM passkeys WHERE credential_id = ?`, credentialId).toArray();
	return row === undefined ? null : fromRow(row);
}

export function insertPasskey(sql: SqlStorage, passkey: StoredPasskey): void {
	sql.exec(
		`INSERT INTO passkeys (${PASSKEY_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		passkey.id,
		passkey.credentialId,
		passkey.publicKey,
		passkey.counter,
		JSON.stringify(passkey.transports),
		passkey.deviceType,
		passkey.backedUp ? 1 : 0,
		passkey.nickname,
		passkey.createdAtMs,
		passkey.lastUsedAtMs,
	);
}

export function renamePasskey(sql: SqlStorage, id: string, nickname: string): void {
	sql.exec(`UPDATE passkeys SET nickname = ? WHERE id = ?`, nickname, id);
}

export function deletePasskey(sql: SqlStorage, id: string): void {
	sql.exec(`DELETE FROM passkeys WHERE id = ?`, id);
}

/**
 * Removes every passkey and any registration under way (decision t), and
 * answers the credential ids removed, whose pointers the caller unlinks next.
 */
export function deleteEveryPasskey(sql: SqlStorage): string[] {
	const credentialIds = listPasskeys(sql).map((passkey) => passkey.credentialId);
	sql.exec(`DELETE FROM passkeys`);
	sql.exec(`DELETE FROM passkey_registration`);
	return credentialIds;
}

/** After a sign-in: the authenticator's new counter, when it was used, and whether it is backed up now. */
export function recordPasskeyUse(sql: SqlStorage, id: string, use: { counter: number; backedUp: boolean; atMs: number }): void {
	sql.exec(
		`UPDATE passkeys SET counter = ?, backed_up = ?, last_used_at_ms = ? WHERE id = ?`,
		use.counter,
		use.backedUp ? 1 : 0,
		use.atMs,
		id,
	);
}

export function passkeyView(passkey: StoredPasskey): PasskeyView {
	return {
		id: passkey.id,
		nickname: passkey.nickname,
		createdAtMs: passkey.createdAtMs,
		lastUsedAtMs: passkey.lastUsedAtMs,
		backedUp: passkey.backedUp,
	};
}

/** Stores the challenge of a new registration for one session, replacing any earlier one. */
export function putRegistrationChallenge(sql: SqlStorage, challenge: string, sessionTokenHash: string, expiresAtMs: number): void {
	sql.exec(
		`INSERT INTO passkey_registration (id, challenge, session_token_hash, expires_at_ms) VALUES (1, ?, ?, ?)
		ON CONFLICT (id) DO UPDATE SET challenge = excluded.challenge, session_token_hash = excluded.session_token_hash,
			expires_at_ms = excluded.expires_at_ms`,
		challenge,
		sessionTokenHash,
		expiresAtMs,
	);
}

/**
 * Single use: the session that asked uses the challenge up with its first
 * attempt, in time or not. Another session gets nothing and cannot spoil it.
 */
export function takeRegistrationChallenge(sql: SqlStorage, sessionTokenHash: string, nowMs: number): string | null {
	const [row] = sql
		.exec<{ challenge: string; session_token_hash: string; expires_at_ms: number }>(
			`SELECT challenge, session_token_hash, expires_at_ms FROM passkey_registration WHERE id = 1`,
		)
		.toArray();
	if (row === undefined || row.session_token_hash !== sessionTokenHash) return null;
	sql.exec(`DELETE FROM passkey_registration WHERE id = 1`);
	return nowMs < row.expires_at_ms ? row.challenge : null;
}
