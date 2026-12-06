import { ACCOUNT_LIMITS } from './limits';

const SEEN_REPORTS_TABLE = `CREATE TABLE IF NOT EXISTS seen_reports (
	word_id TEXT PRIMARY KEY,
	last_reported_at_ms INTEGER NOT NULL
)`;

/**
 * Hashed X-Device keys of browsers that signed in successfully. They skip the
 * account-wide lock, so a stranger's failed guesses cannot lock the owner out
 * of a browser they already use (review finding 2).
 */
const KNOWN_BROWSERS_TABLE = `CREATE TABLE IF NOT EXISTS known_browsers (
	device_key TEXT PRIMARY KEY,
	last_signed_in_at_ms INTEGER NOT NULL
)`;

/**
 * Passkeys (ADR 0015). `id` is the account's own short id for the passkey, used
 * in addresses; `credential_id` is the authenticator's. The public key is the
 * COSE key the authenticator made, base64url. Nothing here can sign in alone.
 */
const PASSKEYS_TABLE = `CREATE TABLE IF NOT EXISTS passkeys (
	id TEXT PRIMARY KEY,
	credential_id TEXT NOT NULL UNIQUE,
	public_key TEXT NOT NULL,
	counter INTEGER NOT NULL,
	transports_json TEXT NOT NULL,
	device_type TEXT NOT NULL,
	backed_up INTEGER NOT NULL,
	nickname TEXT NOT NULL,
	created_at_ms INTEGER NOT NULL,
	last_used_at_ms INTEGER
)`;

/**
 * The one passkey registration under way: single use, for the session that
 * asked, until it expires. A new request replaces it.
 */
const PASSKEY_REGISTRATION_TABLE = `CREATE TABLE IF NOT EXISTS passkey_registration (
	id INTEGER PRIMARY KEY CHECK (id = 1),
	challenge TEXT NOT NULL,
	session_token_hash TEXT NOT NULL,
	expires_at_ms INTEGER NOT NULL
)`;

/**
 * Passkey sign-in challenges this account has accepted, each until it could
 * no longer be valid anyway. The challenge itself is signed by the Worker and
 * stored nowhere until it is used, so asking for one costs no storage.
 */
const USED_PASSKEY_CHALLENGES_TABLE = `CREATE TABLE IF NOT EXISTS used_passkey_challenges (
	challenge_id TEXT PRIMARY KEY,
	forget_at_ms INTEGER NOT NULL
)`;

const SCHEMA_STATEMENTS: readonly string[] = [
	// password_hash is empty once the owner removes the password, and in an
	// account made with Google (ADR 0015). webauthn_user_id is the random id
	// passkeys know the account by, made at the first passkey; NULL until then.
	// google_sub is the Google account number (`sub`) linked to the account,
	// or NULL; Google's email is never stored.
	`CREATE TABLE IF NOT EXISTS account (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		username TEXT NOT NULL,
		display_name TEXT NOT NULL,
		password_hash TEXT NOT NULL,
		password_salt TEXT NOT NULL,
		password_iterations INTEGER NOT NULL,
		created_at_ms INTEGER NOT NULL,
		stats_json TEXT NOT NULL,
		webauthn_user_id TEXT,
		google_sub TEXT
	)`,
	// authenticated_at_ms may be NULL, as in accounts migrated from before it
	// existed: both shapes stay the same, and a Worker rolled back to before
	// the column can still insert sessions. Readers fall back to created_at_ms.
	// signed_in_with is the kind of way in the session signed in with
	// ('password', 'passkey' or 'google', ADR 0015 decision t); NULL, as in
	// sessions from before it, is unknown and never counts as the master key.
	`CREATE TABLE IF NOT EXISTS sessions (
		token_hash TEXT PRIMARY KEY,
		created_at_ms INTEGER NOT NULL,
		last_used_at_ms INTEGER NOT NULL,
		authenticated_at_ms INTEGER,
		signed_in_with TEXT
	)`,
	`CREATE TABLE IF NOT EXISTS failed_logins (
		id INTEGER PRIMARY KEY,
		at_ms INTEGER NOT NULL,
		client_key TEXT
	)`,
	`CREATE TABLE IF NOT EXISTS word_events (
		id INTEGER PRIMARY KEY,
		word_id TEXT NOT NULL,
		role TEXT NOT NULL,
		room_code TEXT NOT NULL,
		at_ms INTEGER NOT NULL,
		event_json TEXT NOT NULL,
		UNIQUE (word_id, role, room_code, at_ms)
	)`,
	`CREATE INDEX IF NOT EXISTS word_events_newest ON word_events (at_ms DESC, id DESC)`,
	`CREATE TABLE IF NOT EXISTS drawn_words (
		word_id TEXT PRIMARY KEY,
		last_drawn_at_ms INTEGER NOT NULL
	)`,
	`CREATE TABLE IF NOT EXISTS matches (
		room_code TEXT NOT NULL,
		match_number INTEGER NOT NULL,
		ended_at_ms INTEGER NOT NULL,
		summary_json TEXT NOT NULL,
		PRIMARY KEY (room_code, match_number)
	)`,
	SEEN_REPORTS_TABLE,
	KNOWN_BROWSERS_TABLE,
	PASSKEYS_TABLE,
	PASSKEY_REGISTRATION_TABLE,
	USED_PASSKEY_CHALLENGES_TABLE,
];

function tableExists(sql: SqlStorage, name: string): boolean {
	return sql.exec(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`, name).toArray().length > 0;
}

export function accountSchemaExists(sql: SqlStorage): boolean {
	return tableExists(sql, 'account');
}

export function createAccountSchema(sql: SqlStorage): void {
	for (const statement of SCHEMA_STATEMENTS) sql.exec(statement);
}

function columnExists(sql: SqlStorage, table: string, column: string): boolean {
	return sql.exec(`SELECT 1 FROM pragma_table_info(?) WHERE name = ?`, table, column).toArray().length > 0;
}

/**
 * Brings an account stored by an older version up to date. Runs against live
 * data on every deploy, so each step checks first and is safe to repeat.
 * `nowMs` is the time of the migration.
 */
export function migrateAccountSchema(sql: SqlStorage, nowMs: number): void {
	addSeenReportsToAccountStoredBeforeThem(sql);
	addClientKeyToFailedLoginsStoredBeforeIt(sql);
	addSignInTimeToSessionsStoredBeforeIt(sql, nowMs);
	addKnownBrowsersToAccountStoredBeforeThem(sql);
	addPasskeysToAccountStoredBeforeThem(sql);
	addGoogleToAccountStoredBeforeIt(sql);
	addUsedPasskeyChallengesToAccountStoredBeforeThem(sql);
	addSignInWayToSessionsStoredBeforeIt(sql);
}

function addSeenReportsToAccountStoredBeforeThem(sql: SqlStorage): void {
	if (tableExists(sql, 'seen_reports')) return;
	sql.exec(SEEN_REPORTS_TABLE);
	sql.exec(
		`INSERT INTO seen_reports (word_id, last_reported_at_ms)
		SELECT word_id, max(at_ms) FROM word_events WHERE role = 'seen-report' GROUP BY word_id`,
	);
}

function addClientKeyToFailedLoginsStoredBeforeIt(sql: SqlStorage): void {
	if (columnExists(sql, 'failed_logins', 'client_key')) return;
	sql.exec(`ALTER TABLE failed_logins ADD COLUMN client_key TEXT`);
}

/**
 * The sign-in time given to sessions stored before it was kept: just older
 * than a fresh sign-in. It must never count as one, because the migration
 * runs when an account is first opened after the deploy, and that first
 * request may come from whoever holds an old, possibly stolen, token. A fresh
 * stamp would let that token add a passkey or remove the password at once.
 */
export function signInTimeForSessionsStoredBeforeItMs(nowMs: number): number {
	return nowMs - ACCOUNT_LIMITS.freshSignInMs - 1;
}

/**
 * Sessions made before the sign-in time was stored count from the migration,
 * not from when they were made: the 60-day limit must not sign anyone out on
 * the first deploy, because players have no account recovery yet. They get
 * almost 60 days from the account's first use after the deploy (never past
 * the 180-day idle limit), for example to add a passkey, and none of them
 * counts as a recent sign-in. The column's presence makes this run once. The
 * two statements run with no await between them, so the Durable Object
 * commits them together; readers fall back to created_at_ms for a NULL all
 * the same.
 */
function addSignInTimeToSessionsStoredBeforeIt(sql: SqlStorage, nowMs: number): void {
	if (columnExists(sql, 'sessions', 'authenticated_at_ms')) return;
	sql.exec(`ALTER TABLE sessions ADD COLUMN authenticated_at_ms INTEGER`);
	sql.exec(`UPDATE sessions SET authenticated_at_ms = ? WHERE authenticated_at_ms IS NULL`, signInTimeForSessionsStoredBeforeItMs(nowMs));
}

function addKnownBrowsersToAccountStoredBeforeThem(sql: SqlStorage): void {
	if (tableExists(sql, 'known_browsers')) return;
	sql.exec(KNOWN_BROWSERS_TABLE);
}

/**
 * Accounts from before passkeys get the WebAuthn user id column (empty until
 * their first passkey) and the two passkey tables, empty. Their password and
 * sessions are untouched.
 */
function addPasskeysToAccountStoredBeforeThem(sql: SqlStorage): void {
	if (!columnExists(sql, 'account', 'webauthn_user_id')) sql.exec(`ALTER TABLE account ADD COLUMN webauthn_user_id TEXT`);
	if (!tableExists(sql, 'passkeys')) sql.exec(PASSKEYS_TABLE);
	if (!tableExists(sql, 'passkey_registration')) sql.exec(PASSKEY_REGISTRATION_TABLE);
}

/**
 * Accounts from before Sign in with Google get an empty google_sub column:
 * no Google account is linked. Nothing else changes. It runs after the
 * passkey step, so the column order matches a new account's.
 */
function addGoogleToAccountStoredBeforeIt(sql: SqlStorage): void {
	if (!columnExists(sql, 'account', 'google_sub')) sql.exec(`ALTER TABLE account ADD COLUMN google_sub TEXT`);
}

/** Accounts from before signed passkey sign-in challenges get the empty used_passkey_challenges table. */
function addUsedPasskeyChallengesToAccountStoredBeforeThem(sql: SqlStorage): void {
	if (!tableExists(sql, 'used_passkey_challenges')) sql.exec(USED_PASSKEY_CHALLENGES_TABLE);
}

/**
 * Sessions from before the way in was kept get an empty signed_in_with: an
 * unknown way in, which never counts as the master key (decision t), so an
 * old session, possibly a stolen one, must sign in again with the password
 * (or Google) before it can remove a way in or sign anyone out. It runs after
 * the sign-in time step, so the column order matches a new account's.
 */
function addSignInWayToSessionsStoredBeforeIt(sql: SqlStorage): void {
	if (!columnExists(sql, 'sessions', 'signed_in_with')) sql.exec(`ALTER TABLE sessions ADD COLUMN signed_in_with TEXT`);
}

/** Whether this account accepted the passkey sign-in challenge before. */
export function passkeyChallengeWasUsed(sql: SqlStorage, challengeId: string): boolean {
	return sql.exec(`SELECT 1 FROM used_passkey_challenges WHERE challenge_id = ?`, challengeId).toArray().length > 0;
}

/** Marks a challenge used until `forgetAtMs`, when it is past its expiry anyway, and forgets older ones. */
export function markPasskeyChallengeUsed(sql: SqlStorage, challengeId: string, forgetAtMs: number, nowMs: number): void {
	sql.exec(`DELETE FROM used_passkey_challenges WHERE forget_at_ms <= ?`, nowMs);
	sql.exec(`INSERT OR IGNORE INTO used_passkey_challenges (challenge_id, forget_at_ms) VALUES (?, ?)`, challengeId, forgetAtMs);
}
