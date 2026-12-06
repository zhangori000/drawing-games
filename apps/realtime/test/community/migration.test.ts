import { env, evictDurableObject, runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

import { MAX_SEARCH_TEXT_LENGTH, cleanPackDraft } from '../../src/community/clean';
import { preparePackLibrary, type PackQuery } from '../../src/community/pack-library';
import { createIdeaSchema } from '../../src/ideas/idea-board';
import { utcDay } from '../../src/usage/tally';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The PackLibrary tables exactly as they were before 2026-12-05, words inside packs. */
const OLD_PACK_LIBRARY_SCHEMA = [
	`CREATE TABLE packs (
		id TEXT PRIMARY KEY,
		title TEXT NOT NULL,
		description TEXT NOT NULL,
		topics TEXT NOT NULL,
		kid_friendly INTEGER NOT NULL,
		has_definitions INTEGER NOT NULL,
		maker TEXT,
		owner_hash TEXT NOT NULL,
		device_hash TEXT NOT NULL,
		words TEXT NOT NULL,
		word_count INTEGER NOT NULL,
		search_text TEXT NOT NULL,
		plays INTEGER NOT NULL DEFAULT 0,
		likes INTEGER NOT NULL DEFAULT 0,
		created_at INTEGER NOT NULL,
		updated_at INTEGER NOT NULL,
		hidden INTEGER NOT NULL DEFAULT 0,
		cleared INTEGER NOT NULL DEFAULT 0
	) WITHOUT ROWID`,
	`CREATE INDEX packs_by_device ON packs (device_hash, created_at)`,
	`CREATE TABLE pack_likes (
		pack_id TEXT NOT NULL,
		device_hash TEXT NOT NULL,
		PRIMARY KEY (pack_id, device_hash)
	) WITHOUT ROWID`,
	`CREATE TABLE pack_days (
		pack_id TEXT NOT NULL,
		day TEXT NOT NULL,
		plays INTEGER NOT NULL DEFAULT 0,
		PRIMARY KEY (pack_id, day)
	) WITHOUT ROWID`,
	`CREATE TABLE pack_reports (
		pack_id TEXT NOT NULL,
		device_hash TEXT NOT NULL,
		reason TEXT NOT NULL,
		note TEXT NOT NULL,
		at INTEGER NOT NULL,
		PRIMARY KEY (pack_id, device_hash)
	) WITHOUT ROWID`,
];

const PACK_LIBRARY_TABLES = ['packs', 'pack_words', 'pack_likes', 'pack_days', 'pack_reports', 'play_marks', 'pack_shares', 'library_meta'];

/** The IdeaBoard tables exactly as they were before 2026-12-05, with no networks. */
const OLD_IDEA_SCHEMA = [
	`CREATE TABLE ideas (
		id TEXT PRIMARY KEY,
		title TEXT NOT NULL,
		details TEXT NOT NULL,
		topic TEXT NOT NULL,
		status TEXT NOT NULL DEFAULT 'posted',
		note TEXT NOT NULL DEFAULT '',
		author TEXT,
		owner TEXT NOT NULL,
		created_at INTEGER NOT NULL,
		root_id TEXT NOT NULL,
		merged_into TEXT,
		hidden INTEGER NOT NULL DEFAULT 0,
		likes INTEGER NOT NULL DEFAULT 0,
		own_likes INTEGER NOT NULL DEFAULT 0,
		comments INTEGER NOT NULL DEFAULT 0
	) WITHOUT ROWID`,
	`CREATE INDEX ideas_most_liked ON ideas (likes DESC, created_at DESC) WHERE merged_into IS NULL AND hidden = 0`,
	`CREATE INDEX ideas_newest ON ideas (created_at DESC) WHERE merged_into IS NULL AND hidden = 0`,
	`CREATE INDEX ideas_by_root ON ideas (root_id)`,
	`CREATE INDEX ideas_by_owner ON ideas (owner, created_at)`,
	`CREATE TABLE idea_likes (
		idea_id TEXT NOT NULL,
		device TEXT NOT NULL,
		root_id TEXT NOT NULL,
		created_at INTEGER NOT NULL,
		PRIMARY KEY (idea_id, device)
	) WITHOUT ROWID`,
	`CREATE INDEX idea_likes_by_root ON idea_likes (root_id, device)`,
	`CREATE TABLE idea_comments (
		id TEXT PRIMARY KEY,
		idea_id TEXT NOT NULL,
		root_id TEXT NOT NULL,
		body TEXT NOT NULL,
		author TEXT,
		owner TEXT NOT NULL,
		developer INTEGER NOT NULL DEFAULT 0,
		hidden INTEGER NOT NULL DEFAULT 0,
		created_at INTEGER NOT NULL
	) WITHOUT ROWID`,
	`CREATE INDEX idea_comments_by_root ON idea_comments (root_id, developer DESC, created_at DESC)`,
	`CREATE INDEX idea_comments_by_owner ON idea_comments (owner, created_at)`,
	`CREATE TABLE idea_history (
		seq INTEGER PRIMARY KEY AUTOINCREMENT,
		idea_id TEXT NOT NULL,
		at INTEGER NOT NULL,
		status TEXT NOT NULL,
		note TEXT NOT NULL DEFAULT ''
	)`,
	`CREATE INDEX idea_history_by_idea ON idea_history (idea_id, seq)`,
	`CREATE TABLE idea_apart (
		a TEXT NOT NULL,
		b TEXT NOT NULL,
		PRIMARY KEY (a, b)
	) WITHOUT ROWID`,
];

const IDEA_TABLES = ['ideas', 'idea_likes', 'idea_comments', 'idea_history', 'idea_apart'];

function columns(sql: SqlStorage, table: string): string[] {
	return sql
		.exec<{ name: string }>(`SELECT name FROM pragma_table_info(?)`, table)
		.toArray()
		.map((row) => row.name);
}

function indexes(sql: SqlStorage, table: string): string[] {
	return sql
		.exec<{ name: string }>(`SELECT name FROM pragma_index_list(?)`, table)
		.toArray()
		.map((row) => row.name);
}

const wordsOf = (terms: readonly string[]) => JSON.stringify(terms.map((term) => ({ term, definition: null })));

const LONG_TERMS = Array.from({ length: 300 }, (_, index) => `longword${String(index).padStart(3, '0')}xx`);

const QUERY: PackQuery = { query: '', topics: [], sort: 'trending', withDefinitions: false, kidFriendly: false, offset: 0 };

describe('bringing a live PackLibrary up to date', () => {
	it('moves words to their own table and fills the new columns from an old library with rows in it', async () => {
		const stub = env.PACK_LIBRARY.getByName(`migration-${crypto.randomUUID()}`);
		const nowMs = Date.now();
		const today = utcDay(nowMs);

		await runInDurableObject(stub, (_library, state) => {
			const sql = state.storage.sql;
			for (const table of PACK_LIBRARY_TABLES) sql.exec(`DROP TABLE IF EXISTS ${table}`);
			for (const statement of OLD_PACK_LIBRARY_SCHEMA) sql.exec(statement);
			const insert = `INSERT INTO packs (id, title, description, topics, kid_friendly, has_definitions, maker, owner_hash, device_hash, words, word_count, search_text, plays, likes, created_at, updated_at, hidden, cleared)
				VALUES (?, ?, ?, ?, 1, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`;
			sql.exec(
				insert,
				'oldpack01',
				'Kitchen',
				'Pots and pans',
				',fun,',
				'Ana',
				'owner1',
				'dev-maker',
				wordsOf(['kettle', 'whisk', 'ladle']),
				3,
				'kitchen pots and pans fun kettle whisk ladle',
				4,
				2,
				nowMs - 2 * 60 * 60 * 1000,
				nowMs - 60_000,
				0,
			);
			sql.exec(
				insert,
				'oldpack02',
				'Long one',
				'',
				',',
				null,
				'owner2',
				'dev-maker',
				wordsOf(LONG_TERMS),
				300,
				`long one ${LONG_TERMS.join(' ')}`,
				1,
				0,
				nowMs - 3 * DAY_MS,
				nowMs - 3 * DAY_MS,
				0,
			);
			sql.exec(
				insert,
				'oldpack03',
				'Reported',
				'',
				',',
				null,
				'owner3',
				'dev-other',
				wordsOf(['one', 'two', 'three']),
				3,
				'reported',
				0,
				0,
				nowMs - 5 * DAY_MS,
				nowMs - 5 * DAY_MS,
				1,
			);
			sql.exec(`INSERT INTO pack_likes (pack_id, device_hash) VALUES ('oldpack01', 'dev1'), ('oldpack01', 'dev2')`);
			sql.exec(
				`INSERT INTO pack_days (pack_id, day, plays) VALUES ('oldpack01', ?, 3), ('oldpack01', ?, 1), ('oldpack02', ?, 1)`,
				today,
				utcDay(nowMs - 2 * DAY_MS),
				utcDay(nowMs - 10 * DAY_MS),
			);
			sql.exec(`INSERT INTO pack_reports (pack_id, device_hash, reason, note, at) VALUES ('oldpack03', 'devx', 'spam', '', ?)`, nowMs);
		});

		// A new instance runs the constructor, and with it the migration, on the old tables.
		await evictDurableObject(stub);
		const listed = await stub.list(QUERY);
		expect(listed.packs.map((pack) => [pack.id, pack.playsThisWeek, pack.plays, pack.likes])).toEqual([
			['oldpack01', 4, 4, 2],
			['oldpack02', 0, 1, 0],
		]);
		const kitchen = await stub.get('oldpack01', null, null);
		expect(kitchen?.words.map((word) => word.term)).toEqual(['kettle', 'whisk', 'ladle']);

		const shape = await runInDurableObject(stub, (_library, state) => {
			const sql = state.storage.sql;
			return {
				packColumns: columns(sql, 'packs'),
				words: sql.exec<{ pack_id: string }>(`SELECT pack_id FROM pack_words ORDER BY pack_id`).toArray(),
				packs: sql
					.exec<{
						id: string;
						search_text: string;
						like_networks: number;
						play_networks: number;
						network_hash: string;
						needs_review: number;
					}>(`SELECT id, search_text, like_networks, play_networks, network_hash, needs_review FROM packs ORDER BY id`)
					.toArray(),
				likes: sql.exec<{ network_hash: string }>(`SELECT network_hash FROM pack_likes ORDER BY device_hash`).toArray(),
				days: sql.exec<{ plays: number; networks: number }>(`SELECT plays, networks FROM pack_days`).toArray(),
				reports: sql.exec<{ network_hash: string }>(`SELECT network_hash FROM pack_reports`).toArray(),
				shares: sql.exec<{ device_hash: string }>(`SELECT device_hash FROM pack_shares`).toArray(),
				marker: sql.exec<{ value: string }>(`SELECT value FROM library_meta WHERE key = 'words_copied'`).toArray(),
				wordsKept: sql
					.exec<{ id: string; same: number }>(
						`SELECT p.id, p.words = w.words AS same FROM packs p JOIN pack_words w ON w.pack_id = p.id ORDER BY p.id`,
					)
					.toArray(),
			};
		});
		// The column stays so the Worker before this one still works after a rollback (decision e).
		expect(shape.packColumns).toContain('words');
		expect(shape.marker).toEqual([{ value: '1' }]);
		expect(shape.wordsKept).toEqual([
			{ id: 'oldpack01', same: 1 },
			{ id: 'oldpack02', same: 1 },
			{ id: 'oldpack03', same: 1 },
		]);
		expect(shape.packColumns).toEqual(expect.arrayContaining(['network_hash', 'play_networks', 'like_networks', 'trend', 'needs_review']));
		expect(shape.words.map((row) => row.pack_id)).toEqual(['oldpack01', 'oldpack02', 'oldpack03']);
		const [first, second] = shape.packs;
		expect(first).toMatchObject({ like_networks: 2, play_networks: 4, network_hash: '', needs_review: 0 });
		expect(first?.search_text).toBe('kitchen pots and pans fun ana kettle whisk ladle');
		expect(second?.search_text.length).toBeLessThanOrEqual(MAX_SEARCH_TEXT_LENGTH);
		expect(second?.search_text).toContain('longword000xx');
		expect(second?.search_text).not.toContain('longword299xx');
		expect(shape.likes.map((row) => row.network_hash)).toEqual(['legacy:dev1', 'legacy:dev2']);
		expect(shape.days.every((day) => day.networks === day.plays)).toBe(true);
		expect(shape.reports).toEqual([{ network_hash: '' }]);
		// Only today's share still counts toward today's caps.
		expect(shape.shares).toEqual([{ device_hash: 'dev-maker' }]);

		// A like after the move counts a new network on top of the old likes.
		expect(await stub.like('oldpack01', 'dev3', 'network-a')).toEqual({ likes: 3, likedByMe: true });

		// Running it again, as every new instance's constructor does, changes
		// nothing. (Evicting again would wait 20 s for the usage report.)
		const again = await runInDurableObject(stub, (_library, state) => {
			preparePackLibrary(state.storage, state.storage.sql, Date.now());
			preparePackLibrary(state.storage, state.storage.sql, Date.now());
			return {
				shares: state.storage.sql.exec(`SELECT COUNT(*) AS total FROM pack_shares`).one().total,
				likes: state.storage.sql.exec(`SELECT likes, like_networks FROM packs WHERE id = 'oldpack01'`).one(),
				words: state.storage.sql.exec(`SELECT COUNT(*) AS total FROM pack_words`).one().total,
			};
		});
		expect(again).toEqual({ shares: 1, likes: { likes: 3, like_networks: 3 }, words: 3 });
	});

	it('writes words to both places on share and change, and a rerun does not copy them again', async () => {
		const stub = env.PACK_LIBRARY.getByName(`dual-write-${crypto.randomUUID()}`);
		const draft = (terms: readonly string[]) => {
			const cleaned = cleanPackDraft({
				title: 'Garden',
				description: '',
				topics: [],
				kidFriendly: true,
				showName: false,
				words: terms.map((term) => ({ term, definition: null })),
			});
			if (!cleaned.ok) throw new Error('the test pack should be clean');
			return cleaned.pack;
		};
		const shared = await stub.share(draft(['spade', 'rake', 'hose', 'shed', 'seeds', 'trowel']), {
			deviceHash: 'maker',
			networkHash: 'home',
			ownerHash: 'owner',
			maker: null,
		});
		if (!shared.ok) throw new Error('the share should work');
		const stored = () =>
			runInDurableObject(stub, (_library, state) =>
				state.storage.sql
					.exec<{ inPacks: string; inPackWords: string }>(
						`SELECT p.words AS inPacks, w.words AS inPackWords FROM packs p JOIN pack_words w ON w.pack_id = p.id WHERE p.id = ?`,
						shared.pack.id,
					)
					.one(),
			);
		const afterShare = await stored();
		expect(JSON.parse(afterShare.inPacks).map((word: { term: string }) => word.term)).toEqual([
			'spade',
			'rake',
			'hose',
			'shed',
			'seeds',
			'trowel',
		]);
		expect(afterShare.inPackWords).toBe(afterShare.inPacks);

		const changed = await stub.change(shared.pack.id, 'owner', draft(['tulip', 'daisy', 'rose', 'fern', 'moss', 'ivy']), null, 'maker');
		expect(changed.ok).toBe(true);
		const afterChange = await stored();
		expect(JSON.parse(afterChange.inPacks).map((word: { term: string }) => word.term)).toEqual([
			'tulip',
			'daisy',
			'rose',
			'fern',
			'moss',
			'ivy',
		]);
		expect(afterChange.inPackWords).toBe(afterChange.inPacks);

		// A rerun, as each new instance does, leaves pack_words alone: the marker, not the column, decides.
		const rerun = await runInDurableObject(stub, (_library, state) => {
			state.storage.sql.exec(`UPDATE pack_words SET words = '[]' WHERE pack_id = ?`, shared.pack.id);
			preparePackLibrary(state.storage, state.storage.sql, Date.now());
			return state.storage.sql.exec<{ words: string }>(`SELECT words FROM pack_words WHERE pack_id = ?`, shared.pack.id).one().words;
		});
		expect(rerun).toBe('[]');
		// Reads come from packs.words, which the Worker before this one also keeps up to date.
		expect((await stub.get(shared.pack.id, null, null))?.words.map((word) => word.term)).toEqual([
			'tulip',
			'daisy',
			'rose',
			'fern',
			'moss',
			'ivy',
		]);
	});

	it('puts the words column back from pack_words in a library made without it', async () => {
		const stub = env.PACK_LIBRARY.getByName(`no-words-column-${crypto.randomUUID()}`);
		const nowMs = Date.now();
		await runInDurableObject(stub, (_library, state) => {
			const sql = state.storage.sql;
			for (const table of PACK_LIBRARY_TABLES) sql.exec(`DROP TABLE IF EXISTS ${table}`);
			for (const statement of OLD_PACK_LIBRARY_SCHEMA) sql.exec(statement.replace('words TEXT NOT NULL,', ''));
			sql.exec(`CREATE TABLE pack_words (pack_id TEXT PRIMARY KEY, words TEXT NOT NULL)`);
			sql.exec(
				`INSERT INTO packs (id, title, description, topics, kid_friendly, has_definitions, owner_hash, device_hash, word_count, search_text, created_at, updated_at)
				 VALUES ('nocolumn1', 'Birds', '', ',', 0, 0, 'owner', 'device', 3, 'birds', ?, ?)`,
				nowMs,
				nowMs,
			);
			sql.exec(`INSERT INTO pack_words (pack_id, words) VALUES ('nocolumn1', ?)`, wordsOf(['robin', 'wren', 'finch']));
		});

		await evictDurableObject(stub);
		expect((await stub.get('nocolumn1', null, null))?.words.map((word) => word.term)).toEqual(['robin', 'wren', 'finch']);
		const shape = await runInDurableObject(stub, (_library, state) => ({
			columns: columns(state.storage.sql, 'packs'),
			words: state.storage.sql.exec<{ words: string }>(`SELECT words FROM packs WHERE id = 'nocolumn1'`).one().words,
		}));
		expect(shape.columns).toContain('words');
		expect(shape.words).toBe(wordsOf(['robin', 'wren', 'finch']));
	});

	it('moves every pack’s words exactly as stored across several batches, unreadable ones included', async () => {
		const stub = env.PACK_LIBRARY.getByName(`migration-batches-${crypto.randomUUID()}`);
		const nowMs = Date.now();
		const PACKS = 250;
		const wordsFor = (index: number) =>
			index === 137 ? '{not json, kept as it was' : wordsOf([`alpha${index}`, `beta${index}`, `gamma${index}`, 'shared word', 'zz top']);
		await runInDurableObject(stub, (_library, state) => {
			const sql = state.storage.sql;
			for (const table of PACK_LIBRARY_TABLES) sql.exec(`DROP TABLE IF EXISTS ${table}`);
			for (const statement of OLD_PACK_LIBRARY_SCHEMA) sql.exec(statement);
			for (let index = 0; index < PACKS; index += 1) {
				sql.exec(
					`INSERT INTO packs (id, title, description, topics, kid_friendly, has_definitions, owner_hash, device_hash, words, word_count, search_text, created_at, updated_at)
					 VALUES (?, ?, '', ',', 0, 0, 'owner', 'device', ?, 5, 'old', ?, ?)`,
					// Ids that sort in a different order from how they were made.
					`p${((index * 7919) % 1000).toString().padStart(4, '0')}x${index}`,
					`Pack ${index}`,
					wordsFor(index),
					nowMs - 5 * DAY_MS,
					nowMs - 5 * DAY_MS,
				);
			}
		});

		await evictDurableObject(stub);
		await stub.list(QUERY);
		const moved = await runInDurableObject(stub, (_library, state) =>
			state.storage.sql
				.exec<{ title: string; words: string }>(`SELECT p.title, w.words FROM packs p JOIN pack_words w ON w.pack_id = p.id`)
				.toArray(),
		);
		expect(moved).toHaveLength(PACKS);
		for (const row of moved) {
			const index = Number(row.title.slice('Pack '.length));
			expect(row.words, row.title).toBe(wordsFor(index));
		}
	});

	it('creates the current shape in an empty library', async () => {
		const stub = env.PACK_LIBRARY.getByName(`fresh-${crypto.randomUUID()}`);
		const shape = await runInDurableObject(stub, (_library, state) => ({
			packs: columns(state.storage.sql, 'packs'),
			words: columns(state.storage.sql, 'pack_words'),
			marks: columns(state.storage.sql, 'play_marks'),
			shares: columns(state.storage.sql, 'pack_shares'),
		}));
		expect(shape.packs).toContain('words');
		expect(shape.words).toEqual(['pack_id', 'words']);
		expect(shape.marks).toEqual(['day', 'pack_id', 'device_hash', 'network_hash']);
		expect(shape.shares).toEqual(['at', 'device_hash', 'network_hash']);
	});
});

describe('bringing a live IdeaBoard up to date', () => {
	it('adds networks to an old board with ideas, likes and comments, and keeps the order', async () => {
		const stub = env.IDEA_BOARD.getByName(`migration-${crypto.randomUUID()}`);
		const nowMs = Date.now();
		await runInDurableObject(stub, (_board, state) => {
			const sql = state.storage.sql;
			for (const table of IDEA_TABLES) sql.exec(`DROP TABLE IF EXISTS ${table}`);
			for (const statement of OLD_IDEA_SCHEMA) sql.exec(statement);
			const insert = `INSERT INTO ideas (id, title, details, topic, owner, created_at, root_id, likes, own_likes, comments) VALUES (?, ?, '', 'other', ?, ?, ?, ?, ?, ?)`;
			sql.exec(insert, 'idea_old_aaaa01', 'Bigger brushes', 'owner-a', nowMs - 3000, 'idea_old_aaaa01', 3, 3, 1);
			sql.exec(insert, 'idea_old_bbbb02', 'Night mode', 'owner-b', nowMs - 2000, 'idea_old_bbbb02', 1, 1, 0);
			sql.exec(
				`INSERT INTO idea_likes (idea_id, device, root_id, created_at) VALUES
					('idea_old_aaaa01', 'dev1', 'idea_old_aaaa01', ?), ('idea_old_aaaa01', 'dev2', 'idea_old_aaaa01', ?),
					('idea_old_aaaa01', 'dev5', 'idea_old_aaaa01', ?), ('idea_old_bbbb02', 'dev1', 'idea_old_bbbb02', ?)`,
				nowMs,
				nowMs,
				nowMs,
				nowMs,
			);
			sql.exec(
				`INSERT INTO idea_comments (id, idea_id, root_id, body, owner, created_at) VALUES ('comment_old_01', 'idea_old_aaaa01', 'idea_old_aaaa01', 'Yes please', 'owner-b', ?)`,
				nowMs,
			);
		});

		await evictDurableObject(stub);
		const list = await stub.list({ sort: 'liked', statuses: [], topics: [], offset: 0, device: null, includeHidden: false });
		expect(list.ideas.map((idea) => [idea.id, idea.likes])).toEqual([
			['idea_old_aaaa01', 3],
			['idea_old_bbbb02', 1],
		]);

		const shape = await runInDurableObject(stub, (_board, state) => {
			const sql = state.storage.sql;
			return {
				ideaColumns: columns(sql, 'ideas'),
				commentColumns: columns(sql, 'idea_comments'),
				ideaIndexes: indexes(sql, 'ideas'),
				networks: sql
					.exec<{ id: string; like_networks: number; network: string }>(`SELECT id, like_networks, network FROM ideas ORDER BY id`)
					.toArray(),
				likes: sql.exec<{ network: string }>(`SELECT network FROM idea_likes ORDER BY idea_id, device`).toArray(),
			};
		});
		expect(shape.ideaColumns).toEqual(expect.arrayContaining(['network', 'like_networks']));
		expect(shape.commentColumns).toContain('network');
		expect(shape.ideaIndexes).toContain('ideas_most_liked_networks');
		expect(shape.ideaIndexes).not.toContain('ideas_most_liked');
		expect(shape.networks).toEqual([
			{ id: 'idea_old_aaaa01', like_networks: 3, network: '' },
			{ id: 'idea_old_bbbb02', like_networks: 1, network: '' },
		]);
		expect(shape.likes.map((row) => row.network)).toEqual(['legacy:dev1', 'legacy:dev2', 'legacy:dev5', 'legacy:dev1']);

		// Two new likes from one network lift "Night mode" by one network, not
		// two: it shows 3 likes, as many as "Bigger brushes", but stays below it.
		await stub.setLike('idea_old_bbbb02', 'dev3', 'network-a', true);
		await stub.setLike('idea_old_bbbb02', 'dev4', 'network-a', true);
		const after = await stub.list({ sort: 'liked', statuses: [], topics: [], offset: 0, device: null, includeHidden: false });
		expect(after.ideas.map((idea) => [idea.id, idea.likes])).toEqual([
			['idea_old_aaaa01', 3],
			['idea_old_bbbb02', 3],
		]);

		await runInDurableObject(stub, (_board, state) => createIdeaSchema(state.storage, state.storage.sql));
		await evictDurableObject(stub);
		const again = await runInDurableObject(stub, (_board, state) =>
			state.storage.sql.exec(`SELECT likes, like_networks FROM ideas WHERE id = 'idea_old_bbbb02'`).one(),
		);
		expect(again).toEqual({ likes: 3, like_networks: 2 });
	});
});
