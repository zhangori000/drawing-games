import type { UsageTally } from './tally';

export function meterSql(sql: SqlStorage, tally: UsageTally): SqlStorage {
	return {
		exec<T extends Record<string, SqlStorageValue>>(query: string, ...bindings: unknown[]): SqlStorageCursor<T> {
			const cursor = sql.exec<T>(query, ...bindings);
			tally.track(cursor);
			return cursor;
		},
		get databaseSize() {
			return sql.databaseSize;
		},
		get Cursor() {
			return sql.Cursor;
		},
		get Statement() {
			return sql.Statement;
		},
	};
}
