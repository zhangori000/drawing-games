const SCHEMA_STATEMENTS: readonly string[] = [
	`CREATE TABLE IF NOT EXISTS kv (
		key TEXT PRIMARY KEY,
		value TEXT NOT NULL
	)`,
	`CREATE TABLE IF NOT EXISTS sessions (
		token_hash TEXT PRIMARY KEY,
		member_id TEXT NOT NULL,
		created_at INTEGER NOT NULL
	)`,
	`CREATE INDEX IF NOT EXISTS sessions_by_member ON sessions (member_id)`,
	`CREATE TABLE IF NOT EXISTS canvases (
		canvas_id TEXT PRIMARY KEY,
		team TEXT NOT NULL,
		document TEXT NOT NULL,
		updated_at INTEGER NOT NULL
	)`,
	`CREATE TABLE IF NOT EXISTS canvas_retired_strokes (
		canvas_id TEXT PRIMARY KEY,
		team TEXT NOT NULL,
		stroke_ids TEXT NOT NULL
	) WITHOUT ROWID`,
	`CREATE TABLE IF NOT EXISTS commands (
		command_id TEXT PRIMARY KEY,
		member_id TEXT NOT NULL,
		signature TEXT NOT NULL,
		ack TEXT NOT NULL,
		created_at INTEGER NOT NULL
	)`,
	`CREATE INDEX IF NOT EXISTS commands_by_member ON commands (member_id)`,
];

export const ROOM_TABLE_INDEXES = { kv: 1, sessions: 2, canvases: 1, canvas_retired_strokes: 0, commands: 2 } as const;

export function roomSchemaExists(sql: SqlStorage): boolean {
	return sql.exec(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'kv'`).toArray().length > 0;
}

export function createRoomSchema(sql: SqlStorage): void {
	for (const statement of SCHEMA_STATEMENTS) sql.exec(statement);
}

export function upgradeSchemaOfRoomStoredByOlderCode(sql: SqlStorage): void {
	createRoomSchema(sql);
}

export function rowsWrittenByDeletingRoom(sql: SqlStorage): number {
	let rows = 0;
	for (const [table, indexes] of Object.entries(ROOM_TABLE_INDEXES)) {
		rows += sql.exec<{ total: number }>(`SELECT COUNT(*) AS total FROM ${table}`).one().total * (1 + indexes);
	}
	return rows;
}
