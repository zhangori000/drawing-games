import { ROOM_STATE_VERSION, type MatchState, type RoomState } from '@drawing-games/game-core';

type CoreState = Omit<RoomState, 'members' | 'match' | 'wordMemory' | 'bots'>;
type MatchWithoutHistory = Omit<MatchState, 'history'>;

interface StatePart {
	readonly key: string;
	readonly unchanged: (prev: RoomState, next: RoomState) => boolean;
	readonly encode: (state: RoomState) => unknown;
}

const KEY_PREFIX = 'state.';

function encodeCore({ members: _members, match: _match, wordMemory: _wordMemory, bots: _bots, ...core }: RoomState): CoreState {
	return core;
}

function sameReference(select: (state: RoomState) => unknown): StatePart['unchanged'] {
	return (prev, next) => select(prev) === select(next);
}

function shallowEqual(left: object, right: object): boolean {
	const leftFields = left as Readonly<Record<string, unknown>>;
	const rightFields = right as Readonly<Record<string, unknown>>;
	const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
	for (const key of keys) if (leftFields[key] !== rightFields[key]) return false;
	return true;
}

const PARTS: readonly StatePart[] = [
	{ key: 'core', unchanged: (prev, next) => shallowEqual(encodeCore(prev), encodeCore(next)), encode: encodeCore },
	{ key: 'members', unchanged: sameReference((state) => state.members), encode: (state) => state.members },
	{
		key: 'match',
		unchanged: sameReference((state) => state.match),
		encode: (state): MatchWithoutHistory | null => {
			if (state.match === null) return null;
			const { history: _history, ...rest } = state.match;
			return rest;
		},
	},
	{
		key: 'history',
		unchanged: sameReference((state) => state.match?.history ?? null),
		encode: (state) => state.match?.history ?? null,
	},
	{ key: 'wordMemory', unchanged: sameReference((state) => state.wordMemory), encode: (state) => state.wordMemory },
	{ key: 'bots', unchanged: sameReference((state) => state.bots), encode: (state) => state.bots },
];

export function saveRoomState(sql: SqlStorage, prev: RoomState | null, next: RoomState): void {
	for (const part of PARTS) {
		if (prev !== null && part.unchanged(prev, next)) continue;
		sql.exec(
			`INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
			KEY_PREFIX + part.key,
			JSON.stringify(part.encode(next)),
		);
	}
}

export function loadRoomState(sql: SqlStorage): RoomState | null {
	const values = new Map<string, unknown>();
	for (const row of sql.exec<{ key: string; value: string }>(`SELECT key, value FROM kv WHERE key LIKE 'state.%'`)) {
		values.set(row.key.slice(KEY_PREFIX.length), JSON.parse(row.value) as unknown);
	}
	if (!values.has('core')) return null;

	const core = values.get('core') as CoreState;
	if (core.version !== ROOM_STATE_VERSION) throw new Error(`Unsupported stored room state version ${String(core.version)}`);
	const match = (values.get('match') ?? null) as MatchWithoutHistory | null;
	const history = (values.get('history') ?? []) as MatchState['history'];
	return {
		...core,
		members: values.get('members') as RoomState['members'],
		wordMemory: values.get('wordMemory') as RoomState['wordMemory'],
		bots: values.get('bots') as RoomState['bots'],
		match: match === null ? null : { ...match, history },
	};
}
