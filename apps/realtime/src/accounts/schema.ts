const SEEN_REPORTS_TABLE = `CREATE TABLE IF NOT EXISTS seen_reports (
	word_id TEXT PRIMARY KEY,
	last_reported_at_ms INTEGER NOT NULL
)`;

const SCHEMA_STATEMENTS: readonly string[] = [
	`CREATE TABLE IF NOT EXISTS account (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		username TEXT NOT NULL,
		display_name TEXT NOT NULL,
		password_hash TEXT NOT NULL,
		password_salt TEXT NOT NULL,
		password_iterations INTEGER NOT NULL,
		created_at_ms INTEGER NOT NULL,
		stats_json TEXT NOT NULL
	)`,
	`CREATE TABLE IF NOT EXISTS sessions (
		token_hash TEXT PRIMARY KEY,
		created_at_ms INTEGER NOT NULL,
		last_used_at_ms INTEGER NOT NULL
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

export function migrateAccountSchema(sql: SqlStorage): void {
	addSeenReportsToAccountStoredBeforeThem(sql);
	addClientKeyToFailedLoginsStoredBeforeIt(sql);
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
