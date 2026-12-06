import {
	COMMUNITY_LIMITS,
	COMMUNITY_TOPICS,
	type CommunityLike,
	type CommunityPack,
	type CommunityPackList,
	type CommunityPackSummary,
	type CommunityReportReason,
	type CommunityReportedPack,
	type CommunitySort,
	type CommunityTopic,
	type CommunityWord,
} from '@drawing-games/protocol';
import { DurableObject } from 'cloudflare:workers';

import type { Env } from '../env';
import { sendAlert, type Alert, type AlertDelivery } from '../load/alerts';
import type { LoadSnapshot } from '../load/load-gauge';
import { adminPageUrl } from '../load/links';
import { LoadWatch } from '../load/watch';
import { describeError } from '../room/log';
import { reportUsage } from '../usage/client';
import { meterSql } from '../usage/metered-sql';
import { UsageTally, utcDay } from '../usage/tally';
import { likePattern, searchTextOf, type CleanPack } from './clean';

export const PACK_LIBRARY_NAME = 'library';

export const PACK_LIBRARY_LIMITS = Object.freeze({
	sharesPerDevicePerDay: 5,
	/** Browser ids are free to invent; addresses are not. */
	sharesPerNetworkPerDay: 10,
	packsPerDevice: 50,
	/** Packs one connection may have shared in the last `networkPackWindowDays` days. */
	packsPerNetwork: 100,
	/**
	 * A rolling window, so a school or office address that many people share
	 * does not fill the cap for good.
	 */
	networkPackWindowDays: 30,
	/** Reports the developer's list shows per pack, newest first; the total is shown too. */
	reportsShownPerPack: 20,
	/** New packs a day across the whole site, so a flood cannot fill the library or the daily write cap. */
	newPacksPerDay: 300,
	/** A pack is hidden once this many browsers, */
	reportsThatHide: 3,
	/** on at least this many different internet connections, have reported it. */
	reportNetworksThatHide: 3,
	/**
	 * Packs one connection's reports can help hide in 24 hours. Later reports
	 * are still kept for the developer's list, but hide nothing, so three
	 * networks cannot empty the library (review finding F5).
	 */
	reportedPacksCountedPerNetworkPerDay: 5,
	/**
	 * The developer gets an alert once reports hide more than this many packs
	 * within a day. A day, not an hour, so hiding a few packs every hour
	 * cannot stay under it (third review, R2-report-hide-alert-paced-under).
	 */
	reportHidesPerDayBeforeAlert: 10,
	/**
	 * Once half the site's new packs for the day are used, each connection may
	 * share only this many a day, so a few networks cannot fill the rest
	 * (review finding F10).
	 */
	sharesPerNetworkOnBusyDay: 3,
	trendingDays: 7,
	playDaysKept: 30,
	/** Play marks only need today; yesterday's stay until the next day's tidy-up. */
	playMarkDaysKept: 2,
});

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const USAGE_FLUSH_DELAY_MS = 20_000;
/** Packs whose words are moved per step of the one-time migration, so memory stays small. */
const MIGRATION_BATCH = 100;
/** Stands for the network of likes made before networks were recorded: each browser counts as its own. */
const LEGACY_NETWORK_PREFIX = 'legacy:';
/** Stored in library_meta once every pack's words have been copied into pack_words. */
const WORDS_COPIED_KEY = 'words_copied';

export interface PackOwner {
	readonly deviceHash: string;
	readonly networkHash: string;
	readonly ownerHash: string;
	readonly maker: string | null;
}

export type ShareRefusal =
	| { readonly code: 'TOO_MANY_TODAY' | 'TOO_MANY'; readonly by: 'device' | 'network' }
	| { readonly code: 'SHARING_FULL' | 'NOT_FOUND' | 'NOT_OWNER' };

export type ShareResult = { readonly ok: true; readonly pack: CommunityPack } | ({ readonly ok: false } & ShareRefusal);

export type ReviewResult = 'done' | 'NOT_FOUND' | 'CHANGED';

export interface PackQuery {
	readonly query: string;
	readonly topics: readonly CommunityTopic[];
	readonly sort: CommunitySort;
	readonly withDefinitions: boolean;
	readonly kidFriendly: boolean;
	readonly offset: number;
}

type SummaryRow = {
	id: string;
	title: string;
	description: string;
	topics: string;
	kid_friendly: number;
	has_definitions: number;
	maker: string | null;
	device_hash: string;
	word_count: number;
	plays: number;
	likes: number;
	trend: number;
	created_at: number;
	updated_at: number;
	hidden: number;
	needs_review: number;
};

/** Everything a list shows. The words live in their own table, so a list or count never reads them. */
const SUMMARY_COLUMNS = `p.id, p.title, p.description, p.topics, p.kid_friendly, p.has_definitions, p.maker, p.device_hash,
	p.word_count, p.plays, p.likes, p.trend, p.created_at, p.updated_at, p.hidden, p.needs_review`;

/**
 * Rankings count internet connections, not browsers: one like per network,
 * and one play per network per day (ADR 0016's borrowed-browser reasoning,
 * review finding 5). The counts people see stay per browser.
 */
const ORDER_BY: Readonly<Record<CommunitySort, string>> = Object.freeze({
	played: 'p.play_networks DESC, p.like_networks DESC, p.created_at DESC',
	new: 'p.created_at DESC',
	liked: 'p.like_networks DESC, p.play_networks DESC, p.created_at DESC',
	trending: 'p.trend DESC, p.play_networks DESC, p.created_at DESC',
});

/** Tables in their current shape. preparePackLibrary also brings older tables up to it. */
function createTables(sql: SqlStorage): void {
	sql.exec(`CREATE TABLE IF NOT EXISTS packs (
		id TEXT PRIMARY KEY,
		title TEXT NOT NULL,
		description TEXT NOT NULL,
		topics TEXT NOT NULL,
		kid_friendly INTEGER NOT NULL,
		has_definitions INTEGER NOT NULL,
		maker TEXT,
		owner_hash TEXT NOT NULL,
		device_hash TEXT NOT NULL,
		network_hash TEXT NOT NULL DEFAULT '',
		words TEXT NOT NULL DEFAULT '[]',
		word_count INTEGER NOT NULL,
		search_text TEXT NOT NULL,
		plays INTEGER NOT NULL DEFAULT 0,
		likes INTEGER NOT NULL DEFAULT 0,
		play_networks INTEGER NOT NULL DEFAULT 0,
		like_networks INTEGER NOT NULL DEFAULT 0,
		trend INTEGER NOT NULL DEFAULT 0,
		created_at INTEGER NOT NULL,
		updated_at INTEGER NOT NULL,
		hidden INTEGER NOT NULL DEFAULT 0,
		cleared INTEGER NOT NULL DEFAULT 0,
		needs_review INTEGER NOT NULL DEFAULT 0,
		reports_hid_at INTEGER
	) WITHOUT ROWID`);
	sql.exec(`CREATE TABLE IF NOT EXISTS pack_words (
		pack_id TEXT PRIMARY KEY,
		words TEXT NOT NULL
	)`);
	sql.exec(`CREATE TABLE IF NOT EXISTS pack_likes (
		pack_id TEXT NOT NULL,
		device_hash TEXT NOT NULL,
		network_hash TEXT NOT NULL DEFAULT '',
		PRIMARY KEY (pack_id, device_hash)
	) WITHOUT ROWID`);
	sql.exec(`CREATE TABLE IF NOT EXISTS pack_days (
		pack_id TEXT NOT NULL,
		day TEXT NOT NULL,
		plays INTEGER NOT NULL DEFAULT 0,
		networks INTEGER NOT NULL DEFAULT 0,
		PRIMARY KEY (pack_id, day)
	) WITHOUT ROWID`);
	sql.exec(`CREATE TABLE IF NOT EXISTS pack_reports (
		pack_id TEXT NOT NULL,
		device_hash TEXT NOT NULL,
		network_hash TEXT NOT NULL DEFAULT '',
		reason TEXT NOT NULL,
		note TEXT NOT NULL,
		at INTEGER NOT NULL,
		counts INTEGER NOT NULL DEFAULT 1,
		PRIMARY KEY (pack_id, device_hash)
	) WITHOUT ROWID`);
	sql.exec(`CREATE TABLE IF NOT EXISTS play_marks (
		day TEXT NOT NULL,
		pack_id TEXT NOT NULL,
		device_hash TEXT NOT NULL,
		network_hash TEXT NOT NULL,
		PRIMARY KEY (day, pack_id, device_hash)
	) WITHOUT ROWID`);
	sql.exec(`CREATE TABLE IF NOT EXISTS library_meta (
		key TEXT PRIMARY KEY,
		value TEXT NOT NULL
	) WITHOUT ROWID`);
}

function createIndexes(sql: SqlStorage): void {
	sql.exec(`CREATE INDEX IF NOT EXISTS packs_by_device ON packs (device_hash, created_at)`);
	sql.exec(`CREATE INDEX IF NOT EXISTS packs_by_network ON packs (network_hash, created_at)`);
	sql.exec(`CREATE INDEX IF NOT EXISTS pack_likes_by_network ON pack_likes (pack_id, network_hash)`);
	sql.exec(`CREATE INDEX IF NOT EXISTS play_marks_by_network ON play_marks (day, pack_id, network_hash)`);
	sql.exec(`CREATE INDEX IF NOT EXISTS pack_reports_by_network ON pack_reports (network_hash, at)`);
}

function columnsOf(sql: SqlStorage, table: string): Set<string> {
	return new Set(
		sql
			.exec<{ name: string }>(`SELECT name FROM pragma_table_info(?)`, table)
			.toArray()
			.map((row) => row.name),
	);
}

/** Adds the columns a table is missing and says which ones were added. */
function addMissingColumns(sql: SqlStorage, table: string, columns: Readonly<Record<string, string>>): Set<string> {
	const present = columnsOf(sql, table);
	const added = new Set<string>();
	for (const [name, definition] of Object.entries(columns)) {
		if (present.has(name)) continue;
		sql.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
		added.add(name);
	}
	return added;
}

/**
 * Copies each pack's words from the packs table (the shape before 2026-12-05)
 * into pack_words, rebuilding the bounded search text on the way. packs.words
 * stays: this release writes every pack's words to both, so the Worker before
 * it still works after a rollback (docs/runbooks/library-scaling.md says when
 * to drop it). A marker in library_meta, not the column, makes this run once.
 */
function copyWordsOut(sql: SqlStorage): void {
	const copied = sql.exec<{ value: string }>(`SELECT value FROM library_meta WHERE key = ?`, WORDS_COPIED_KEY).toArray().length > 0;
	if (copied) return;
	if (!columnsOf(sql, 'packs').has('words')) {
		// A library made by a build that had already dropped the column: put it
		// back from pack_words, so a rollback finds every pack's words there.
		sql.exec(`ALTER TABLE packs ADD COLUMN words TEXT NOT NULL DEFAULT '[]'`);
		sql.exec(
			`UPDATE packs SET words = (SELECT w.words FROM pack_words w WHERE w.pack_id = packs.id) WHERE id IN (SELECT pack_id FROM pack_words)`,
		);
	} else {
		let after = '';
		for (;;) {
			const batch = sql
				.exec<{ id: string; title: string; description: string; topics: string; maker: string | null; words: string }>(
					`SELECT id, title, description, topics, maker, words FROM packs WHERE id > ? ORDER BY id LIMIT ?`,
					after,
					MIGRATION_BATCH,
				)
				.toArray();
			for (const row of batch) {
				sql.exec(`INSERT OR REPLACE INTO pack_words (pack_id, words) VALUES (?, ?)`, row.id, row.words);
				const searchText = searchTextOf(
					{ title: row.title, description: row.description, topics: topicsOf(row.topics), words: wordsOf(row.words) },
					row.maker,
				);
				sql.exec(`UPDATE packs SET search_text = ? WHERE id = ?`, searchText, row.id);
			}
			if (batch.length < MIGRATION_BATCH) break;
			after = batch[batch.length - 1]?.id ?? after;
		}
	}
	sql.exec(`INSERT INTO library_meta (key, value) VALUES (?, '1')`, WORDS_COPIED_KEY);
}

/**
 * Creates the library's tables, or brings a library made by an older version
 * up to date. Runs in the constructor, before any request, against live data
 * on the first deploy, so every step checks what is already there and can run
 * any number of times. One transaction: a failure leaves the old shape intact.
 */
export function preparePackLibrary(storage: DurableObjectStorage, sql: SqlStorage, nowMs: number): void {
	storage.transactionSync(() => {
		const hadShareLog = columnsOf(sql, 'pack_shares').size > 0;
		createTables(sql);
		copyWordsOut(sql);

		const packColumns = addMissingColumns(sql, 'packs', {
			network_hash: `TEXT NOT NULL DEFAULT ''`,
			play_networks: 'INTEGER NOT NULL DEFAULT 0',
			like_networks: 'INTEGER NOT NULL DEFAULT 0',
			trend: 'INTEGER NOT NULL DEFAULT 0',
			needs_review: 'INTEGER NOT NULL DEFAULT 0',
			// When reports hid the pack, for the developer's alert; NULL otherwise.
			reports_hid_at: 'INTEGER',
		});
		// Plays and likes made before networks were recorded keep counting:
		// every earlier browser stands for its own network.
		if (packColumns.has('play_networks')) sql.exec(`UPDATE packs SET play_networks = plays`);
		if (packColumns.has('like_networks')) sql.exec(`UPDATE packs SET like_networks = likes`);

		if (addMissingColumns(sql, 'pack_likes', { network_hash: `TEXT NOT NULL DEFAULT ''` }).size > 0) {
			sql.exec(`UPDATE pack_likes SET network_hash = ? || device_hash`, LEGACY_NETWORK_PREFIX);
		}
		if (addMissingColumns(sql, 'pack_days', { networks: 'INTEGER NOT NULL DEFAULT 0' }).size > 0) {
			sql.exec(`UPDATE pack_days SET networks = plays`);
		}
		// Earlier reports have no network; together they count as one unknown network.
		// Each earlier report keeps counting toward hiding.
		addMissingColumns(sql, 'pack_reports', { network_hash: `TEXT NOT NULL DEFAULT ''`, counts: 'INTEGER NOT NULL DEFAULT 1' });

		sql.exec(`CREATE TABLE IF NOT EXISTS pack_shares (
			at INTEGER NOT NULL,
			device_hash TEXT NOT NULL,
			network_hash TEXT NOT NULL
		)`);
		if (!hadShareLog) {
			// Today's shares so far still count toward today's caps.
			sql.exec(
				`INSERT INTO pack_shares (at, device_hash, network_hash) SELECT created_at, device_hash, network_hash FROM packs WHERE created_at >= ?`,
				nowMs - DAY_MS,
			);
		}

		createIndexes(sql);
	});
}

function topicsColumn(topics: readonly CommunityTopic[]): string {
	return topics.length === 0 ? ',' : `,${topics.join(',')},`;
}

function topicsOf(column: string): CommunityTopic[] {
	const stored = new Set(column.split(','));
	return COMMUNITY_TOPICS.filter((topic) => stored.has(topic));
}

function summaryOf(row: SummaryRow): CommunityPackSummary {
	return {
		id: row.id,
		title: row.title,
		description: row.description,
		topics: topicsOf(row.topics),
		kidFriendly: row.kid_friendly === 1,
		hasDefinitions: row.has_definitions === 1,
		maker: row.maker,
		wordCount: row.word_count,
		plays: row.plays,
		likes: row.likes,
		playsThisWeek: row.trend,
		createdAt: row.created_at,
		updatedAt: row.updated_at,
	};
}

function wordsOf(column: string | null): CommunityWord[] {
	if (column === null) return [];
	try {
		const parsed = JSON.parse(column) as unknown;
		return Array.isArray(parsed) ? (parsed as CommunityWord[]) : [];
	} catch {
		return [];
	}
}

const REPORT_HIDES_ALERT_KEY = 'community:report-hides';
const SHARING_HALF_ALERT_KEY = 'community:sharing-half';
const SHARING_FULL_ALERT_KEY = 'community:sharing-full';

function reportsPageLine(reportsPage: string | null): string {
	return reportsPage === null ? 'Reports: /admin/community on the web app.' : `Reports: ${reportsPage}`;
}

export function reportHidesAlert(hiddenLastDay: number, reportsPage: string | null): Alert {
	return {
		level: 'heads-up',
		title: `Reports hid ${hiddenLastDay} word packs in the last day`,
		body: [
			`Players' reports hid ${hiddenLastDay} community word packs in the last day. That many can mean someone is reporting packs to empty the library.`,
			'Next step: open the reports page, restore the packs that are fine, and remove the rest.',
			reportsPageLine(reportsPage),
		].join('\n'),
		...(reportsPage === null ? {} : { click: reportsPage }),
	};
}

export function sharingAlert(stage: 'half' | 'full', sharedToday: number, reportsPage: string | null): Alert {
	const limit = PACK_LIBRARY_LIMITS.newPacksPerDay;
	const full = stage === 'full';
	return {
		level: full ? 'wake-up' : 'heads-up',
		title: full ? `Sharing is full: ${limit} new word packs in 24 hours` : `Sharing: ${sharedToday} of ${limit} new word packs used today`,
		body: [
			full
				? `Players shared ${sharedToday} community word packs in the last 24 hours, the site's limit, so nobody can share until older shares age out.`
				: `Players shared ${sharedToday} of the ${limit} community word packs the site allows in 24 hours. Each network may now share ${PACK_LIBRARY_LIMITS.sharesPerNetworkOnBusyDay} a day.`,
			'If the New list is full of junk, someone may be filling it. Next step: open the reports page and remove junk packs.',
			reportsPageLine(reportsPage),
		].join('\n'),
		...(reportsPage === null ? {} : { click: reportsPage }),
	};
}

function newPackId(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(9));
	return btoa(String.fromCharCode(...bytes))
		.replace(/\+/g, '-')
		.replace(/\//g, '_');
}

/**
 * Every shared word pack, in one actor: the list people search, each pack's
 * words, likes, plays and reports. See ADR 0014 for why one actor and when to
 * split it.
 */
export class PackLibrary extends DurableObject<Env> {
	private readonly usage = new UsageTally(0);
	private readonly sql = meterSql(this.ctx.storage.sql, this.usage);
	/** The load gauge and its alerts (ADR 0017). Its own rows go through the metered storage. */
	private readonly load = new LoadWatch({
		object: 'library',
		sql: this.sql,
		env: this.env,
		waitUntil: (promise) => this.ctx.waitUntil(promise),
	});
	private usageFlushPlanned = false;
	private tidiedForDay: string | null = null;
	/** The test seam for the library's own alerts (reports hiding packs, sharing filling up). */
	private alertSender: (alert: Alert) => Promise<AlertDelivery> = (alert) => sendAlert(this.env, alert);

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		preparePackLibrary(this.ctx.storage, this.sql, Date.now());
	}

	async share(pack: CleanPack, owner: PackOwner): Promise<ShareResult> {
		const nowMs = this.begin();
		const today = this.sql
			.exec<{ site: number; device: number; network: number }>(
				`SELECT COUNT(*) AS site, COALESCE(SUM(device_hash = ?), 0) AS device, COALESCE(SUM(network_hash = ?), 0) AS network
				 FROM pack_shares WHERE at >= ?`,
				owner.deviceHash,
				owner.networkHash,
				nowMs - DAY_MS,
			)
			.one();
		const busyDay = Number(today.site) >= PACK_LIBRARY_LIMITS.newPacksPerDay / 2;
		const networkLimit = busyDay ? PACK_LIBRARY_LIMITS.sharesPerNetworkOnBusyDay : PACK_LIBRARY_LIMITS.sharesPerNetworkPerDay;
		if (Number(today.device) >= PACK_LIBRARY_LIMITS.sharesPerDevicePerDay) return { ok: false, code: 'TOO_MANY_TODAY', by: 'device' };
		if (Number(today.network) >= networkLimit) return { ok: false, code: 'TOO_MANY_TODAY', by: 'network' };
		const byDevice = this.countPacks('device_hash', owner.deviceHash);
		if (byDevice >= PACK_LIBRARY_LIMITS.packsPerDevice) return { ok: false, code: 'TOO_MANY', by: 'device' };
		const byNetwork = this.countPacks('network_hash', owner.networkHash, nowMs - PACK_LIBRARY_LIMITS.networkPackWindowDays * DAY_MS);
		if (byNetwork >= PACK_LIBRARY_LIMITS.packsPerNetwork) return { ok: false, code: 'TOO_MANY', by: 'network' };
		if (Number(today.site) >= PACK_LIBRARY_LIMITS.newPacksPerDay) return { ok: false, code: 'SHARING_FULL' };

		const id = newPackId();
		this.ctx.storage.transactionSync(() => {
			this.sql.exec(
				`INSERT INTO packs (id, title, description, topics, kid_friendly, has_definitions, maker, owner_hash, device_hash, network_hash, words, word_count, search_text, created_at, updated_at)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				id,
				pack.title,
				pack.description,
				topicsColumn(pack.topics),
				pack.kidFriendly ? 1 : 0,
				pack.words.some((word) => word.definition !== null) ? 1 : 0,
				owner.maker,
				owner.ownerHash,
				owner.deviceHash,
				owner.networkHash,
				JSON.stringify(pack.words),
				pack.words.length,
				searchTextOf(pack, owner.maker),
				nowMs,
				nowMs,
			);
			// Both places, for rollback safety (see copyWordsOut).
			this.sql.exec(`INSERT INTO pack_words (pack_id, words) VALUES (?, ?)`, id, JSON.stringify(pack.words));
			this.sql.exec(`INSERT INTO pack_shares (at, device_hash, network_hash) VALUES (?, ?, ?)`, nowMs, owner.deviceHash, owner.networkHash);
		});
		this.alertWhenSharingFills(Number(today.site) + 1, nowMs);
		const saved = this.read(id, owner.deviceHash);
		return saved === null ? { ok: false, code: 'NOT_FOUND' } : { ok: true, pack: saved };
	}

	/**
	 * The maker's edit. Any edit makes reports count again (a restored pack is
	 * no longer cleared), and an edit after the developer restored it puts it
	 * back on the developer's list, so a clean pack cannot be swapped for abuse.
	 */
	async change(id: string, ownerHash: string, pack: CleanPack, maker: string | null, deviceHash: string | null): Promise<ShareResult> {
		const nowMs = this.begin();
		const owned = this.ownerHashOf(id);
		if (owned === null) return { ok: false, code: 'NOT_FOUND' };
		if (owned !== ownerHash) return { ok: false, code: 'NOT_OWNER' };
		this.ctx.storage.transactionSync(() => {
			this.sql.exec(
				`UPDATE packs SET title = ?, description = ?, topics = ?, kid_friendly = ?, has_definitions = ?, maker = ?, words = ?, word_count = ?, search_text = ?, updated_at = ?,
					needs_review = CASE WHEN cleared = 1 THEN 1 ELSE needs_review END, cleared = 0
				 WHERE id = ?`,
				pack.title,
				pack.description,
				topicsColumn(pack.topics),
				pack.kidFriendly ? 1 : 0,
				pack.words.some((word) => word.definition !== null) ? 1 : 0,
				maker,
				JSON.stringify(pack.words),
				pack.words.length,
				searchTextOf(pack, maker),
				nowMs,
				id,
			);
			this.sql.exec(`INSERT OR REPLACE INTO pack_words (pack_id, words) VALUES (?, ?)`, id, JSON.stringify(pack.words));
		});
		const saved = this.read(id, deviceHash, true);
		return saved === null ? { ok: false, code: 'NOT_FOUND' } : { ok: true, pack: saved };
	}

	async stopSharing(id: string, ownerHash: string): Promise<'removed' | 'NOT_FOUND' | 'NOT_OWNER'> {
		this.begin();
		const owned = this.ownerHashOf(id);
		if (owned === null) return 'NOT_FOUND';
		if (owned !== ownerHash) return 'NOT_OWNER';
		this.deletePack(id);
		return 'removed';
	}

	async list(query: PackQuery): Promise<CommunityPackList> {
		this.begin();
		const where: string[] = ['p.hidden = 0'];
		const bindings: unknown[] = [];
		if (query.query.length > 0) {
			where.push(`p.search_text LIKE ? ESCAPE '\\'`);
			bindings.push(likePattern(query.query));
		}
		if (query.topics.length > 0) {
			where.push(`(${query.topics.map(() => `p.topics LIKE ?`).join(' OR ')})`);
			for (const topic of query.topics) bindings.push(`%,${topic},%`);
		}
		if (query.withDefinitions) where.push('p.has_definitions = 1');
		if (query.kidFriendly) where.push('p.kid_friendly = 1');
		const condition = where.join(' AND ');
		const total = Number(
			this.sql.exec<{ total: number }>(`SELECT COUNT(*) AS total FROM packs p WHERE ${condition}`, ...bindings).one().total,
		);
		const rows = this.sql
			.exec<SummaryRow>(
				`SELECT ${SUMMARY_COLUMNS} FROM packs p WHERE ${condition} ORDER BY ${ORDER_BY[query.sort]} LIMIT ? OFFSET ?`,
				...bindings,
				COMMUNITY_LIMITS.pageSize,
				query.offset,
			)
			.toArray();
		const nextOffset = query.offset + rows.length;
		return { packs: rows.map(summaryOf), total, nextOffset: nextOffset < total ? nextOffset : null };
	}

	/**
	 * One pack with its words. A hidden pack is shown only to its maker and,
	 * with `forDeveloper`, to the developer, who has to read it before saying
	 * it is fine.
	 */
	async get(id: string, deviceHash: string | null, ownerHash: string | null, forDeveloper = false): Promise<CommunityPack | null> {
		this.begin();
		const pack = this.read(id, deviceHash, ownerHash !== null && this.ownerHashOf(id) === ownerHash);
		return pack === null || (pack.hidden && !pack.mine && !forDeveloper) ? null : pack;
	}

	/** One like per browser. The network it came from is kept, so rankings count each network once. */
	async like(id: string, deviceHash: string, networkHash: string): Promise<CommunityLike | null> {
		this.begin();
		if (!this.isPublic(id)) return null;
		const given = this.sql
			.exec<{ network_hash: string }>(`SELECT network_hash FROM pack_likes WHERE pack_id = ? AND device_hash = ?`, id, deviceHash)
			.toArray()[0];
		this.ctx.storage.transactionSync(() => {
			if (given !== undefined) {
				this.sql.exec(`DELETE FROM pack_likes WHERE pack_id = ? AND device_hash = ?`, id, deviceHash);
				const networkLeft = this.networkLiked(id, given.network_hash) ? 0 : 1;
				this.sql.exec(
					`UPDATE packs SET likes = MAX(likes - 1, 0), like_networks = MAX(like_networks - ?, 0) WHERE id = ?`,
					networkLeft,
					id,
				);
			} else {
				const newNetwork = this.networkLiked(id, networkHash) ? 0 : 1;
				this.sql.exec(`INSERT INTO pack_likes (pack_id, device_hash, network_hash) VALUES (?, ?, ?)`, id, deviceHash, networkHash);
				this.sql.exec(`UPDATE packs SET likes = likes + 1, like_networks = like_networks + ? WHERE id = ?`, newNetwork, id);
			}
		});
		const likes = Number(this.sql.exec<{ likes: number }>(`SELECT likes FROM packs WHERE id = ?`, id).one().likes);
		return { likes, likedByMe: given === undefined };
	}

	/**
	 * Counts one play per browser per pack per day, so a refresh never inflates
	 * it, and one per network per day for rankings. The marks are stored, so a
	 * restart or a flood of plays never forgets who already counted.
	 */
	async countPlay(id: string, deviceHash: string, networkHash: string): Promise<boolean> {
		const nowMs = this.begin();
		if (!this.isPublic(id)) return false;
		const day = utcDay(nowMs);
		const counted =
			this.sql.exec(`SELECT 1 FROM play_marks WHERE day = ? AND pack_id = ? AND device_hash = ?`, day, id, deviceHash).toArray().length > 0;
		if (counted) return true;
		const newNetwork =
			this.sql.exec(`SELECT 1 FROM play_marks WHERE day = ? AND pack_id = ? AND network_hash = ? LIMIT 1`, day, id, networkHash).toArray()
				.length === 0
				? 1
				: 0;
		this.ctx.storage.transactionSync(() => {
			this.sql.exec(
				`INSERT INTO play_marks (day, pack_id, device_hash, network_hash) VALUES (?, ?, ?, ?)`,
				day,
				id,
				deviceHash,
				networkHash,
			);
			this.sql.exec(
				`UPDATE packs SET plays = plays + 1, play_networks = play_networks + ?, trend = trend + ? WHERE id = ?`,
				newNetwork,
				newNetwork,
				id,
			);
			this.sql.exec(
				`INSERT INTO pack_days (pack_id, day, plays, networks) VALUES (?, ?, 1, ?)
				 ON CONFLICT (pack_id, day) DO UPDATE SET plays = plays + 1, networks = networks + excluded.networks`,
				id,
				day,
				newNetwork,
			);
		});
		return true;
	}

	/**
	 * Records a report. A pack is hidden until the developer looks once enough
	 * browsers on enough different networks reported it, so a script inventing
	 * browser ids from one address cannot hide a pack. Each network's reports
	 * help hide only a few packs a day (review finding F5). The bar is the same
	 * for every pack: play and like counts are easy to inflate, so they never
	 * raise it (security finding F6). Every report is kept for the
	 * developer's list either way.
	 */
	async report(id: string, deviceHash: string, networkHash: string, reason: CommunityReportReason, note: string): Promise<boolean> {
		const nowMs = this.begin();
		if (!this.isPublic(id)) return false;
		let hidNow = false;
		this.ctx.storage.transactionSync(() => {
			const countedToday = Number(
				this.sql
					.exec<{ packs: number }>(
						`SELECT COUNT(DISTINCT pack_id) AS packs FROM pack_reports WHERE network_hash = ? AND at >= ? AND counts = 1 AND pack_id <> ?`,
						networkHash,
						nowMs - DAY_MS,
						id,
					)
					.one().packs,
			);
			const counts = countedToday < PACK_LIBRARY_LIMITS.reportedPacksCountedPerNetworkPerDay ? 1 : 0;
			this.sql.exec(
				`INSERT INTO pack_reports (pack_id, device_hash, network_hash, reason, note, at, counts) VALUES (?, ?, ?, ?, ?, ?, ?)
				 ON CONFLICT (pack_id, device_hash) DO UPDATE SET network_hash = excluded.network_hash, reason = excluded.reason, note = excluded.note, at = excluded.at, counts = excluded.counts`,
				id,
				deviceHash,
				networkHash,
				reason,
				note,
				nowMs,
				counts,
			);
			const reporters = this.sql
				.exec<{ devices: number; networks: number }>(
					`SELECT COUNT(*) AS devices, COUNT(DISTINCT network_hash) AS networks FROM pack_reports WHERE pack_id = ? AND counts = 1`,
					id,
				)
				.one();
			if (
				Number(reporters.devices) >= PACK_LIBRARY_LIMITS.reportsThatHide &&
				Number(reporters.networks) >= PACK_LIBRARY_LIMITS.reportNetworksThatHide
			) {
				const hid = this.sql.exec(`UPDATE packs SET hidden = 1, reports_hid_at = ? WHERE id = ? AND cleared = 0 AND hidden = 0`, nowMs, id);
				hidNow = hid.rowsWritten > 0;
			}
		});
		if (hidNow) this.alertWhenReportsHideMany(nowMs);
		return true;
	}

	/** At most one alert an hour while reports have hidden more packs within a day than one honest crowd would. */
	private alertWhenReportsHideMany(nowMs: number): void {
		const hidden = Number(
			this.sql.exec<{ total: number }>(`SELECT COUNT(*) AS total FROM packs WHERE hidden = 1 AND reports_hid_at >= ?`, nowMs - DAY_MS).one()
				.total,
		);
		if (hidden <= PACK_LIBRARY_LIMITS.reportHidesPerDayBeforeAlert) return;
		this.sendLibraryAlert(REPORT_HIDES_ALERT_KEY, HOUR_MS, nowMs, reportHidesAlert(hidden, adminPageUrl(this.env, '/admin/community')));
	}

	/** Alerts once a day as the site's new packs for the day pass half, and again when they run out. */
	private alertWhenSharingFills(sharedToday: number, nowMs: number): void {
		const limit = PACK_LIBRARY_LIMITS.newPacksPerDay;
		const link = adminPageUrl(this.env, '/admin/community');
		if (sharedToday >= limit) this.sendLibraryAlert(SHARING_FULL_ALERT_KEY, DAY_MS, nowMs, sharingAlert('full', sharedToday, link));
		else if (sharedToday >= limit / 2)
			this.sendLibraryAlert(SHARING_HALF_ALERT_KEY, DAY_MS, nowMs, sharingAlert('half', sharedToday, link));
	}

	/** Sends an alert unless it went out within `cooldownMs`, or its last send failed a few minutes ago. Never throws. */
	private sendLibraryAlert(key: string, cooldownMs: number, nowMs: number, alert: Alert): void {
		try {
			const cooldowns = this.load.cooldowns;
			const sentAtMs = cooldowns.lastSentMs(key, nowMs);
			if (sentAtMs !== null && nowMs >= sentAtMs && nowMs - sentAtMs < cooldownMs) return;
			if (cooldowns.retryHeldBack(key, nowMs)) return;
			this.ctx.waitUntil(cooldowns.send(key, nowMs, () => this.alertSender(alert)));
		} catch (error) {
			console.warn('community: alert failed', describeError(error));
		}
	}

	/**
	 * Packs for the developer: reported, hidden, or edited after the developer
	 * restored them. Each lists its newest 20 reports and how many there are.
	 */
	async reported(): Promise<CommunityReportedPack[]> {
		this.begin({ countLoad: false });
		const rows = this.sql
			.exec<SummaryRow>(
				`SELECT ${SUMMARY_COLUMNS} FROM packs p
				 WHERE p.id IN (SELECT pack_id FROM pack_reports) OR p.hidden = 1 OR p.needs_review = 1
				 ORDER BY p.hidden DESC, p.needs_review DESC, p.updated_at DESC LIMIT 100`,
			)
			.toArray();
		return rows.map((row) => ({
			pack: summaryOf(row),
			hidden: row.hidden === 1,
			editedAfterRestore: row.needs_review === 1,
			reports: this.sql
				.exec<{ reason: CommunityReportReason; note: string; at: number }>(
					`SELECT reason, note, at FROM pack_reports WHERE pack_id = ? ORDER BY at DESC LIMIT ?`,
					row.id,
					PACK_LIBRARY_LIMITS.reportsShownPerPack,
				)
				.toArray()
				.map((report) => ({ reason: report.reason, note: report.note, at: report.at })),
			reportCount: Number(
				this.sql.exec<{ total: number }>(`SELECT COUNT(*) AS total FROM pack_reports WHERE pack_id = ?`, row.id).one().total,
			),
		}));
	}

	/**
	 * The developer's decision on a reported pack. Restoring also clears its
	 * reports and stops reports hiding it until the next edit, so it applies
	 * only to the version the developer saw: `seenUpdatedAt` is that version's
	 * updatedAt, and a pack edited since answers CHANGED.
	 */
	async review(id: string, action: 'hide' | 'restore' | 'remove', seenUpdatedAt: number | null = null): Promise<ReviewResult> {
		this.begin({ countLoad: false });
		const updatedAt = this.sql.exec<{ updated_at: number }>(`SELECT updated_at FROM packs WHERE id = ?`, id).toArray()[0]?.updated_at;
		if (updatedAt === undefined) return 'NOT_FOUND';
		if (action === 'restore' && seenUpdatedAt !== null && seenUpdatedAt !== updatedAt) return 'CHANGED';
		if (action === 'remove') this.deletePack(id);
		else if (action === 'hide') this.sql.exec(`UPDATE packs SET hidden = 1, cleared = 0, needs_review = 0 WHERE id = ?`, id);
		else {
			this.ctx.storage.transactionSync(() => {
				this.sql.exec(`UPDATE packs SET hidden = 0, cleared = 1, needs_review = 0 WHERE id = ?`, id);
				this.sql.exec(`DELETE FROM pack_reports WHERE pack_id = ?`, id);
			});
		}
		return 'done';
	}

	/**
	 * One pack with its words. This release reads packs.words, the copy both
	 * this Worker and the one before it write, so a pack edited during a
	 * rollback still shows its newest words.
	 */
	private read(id: string, deviceHash: string | null, ownerProved = false): CommunityPack | null {
		const row = this.sql
			.exec<SummaryRow & { words: string | null }>(`SELECT ${SUMMARY_COLUMNS}, p.words FROM packs p WHERE p.id = ?`, id)
			.toArray()[0];
		if (row === undefined) return null;
		const likedByMe =
			deviceHash !== null &&
			this.sql.exec(`SELECT 1 FROM pack_likes WHERE pack_id = ? AND device_hash = ?`, id, deviceHash).toArray().length > 0;
		return {
			...summaryOf(row),
			words: wordsOf(row.words),
			likedByMe,
			mine: ownerProved || (deviceHash !== null && row.device_hash === deviceHash),
			hidden: row.hidden === 1,
		};
	}

	/** Packs shared from this browser or connection that are still shared, made at or after `sinceMs`. */
	private countPacks(column: 'device_hash' | 'network_hash', value: string, sinceMs = 0): number {
		return Number(
			this.sql.exec<{ total: number }>(`SELECT COUNT(*) AS total FROM packs WHERE ${column} = ? AND created_at >= ?`, value, sinceMs).one()
				.total,
		);
	}

	private networkLiked(id: string, networkHash: string): boolean {
		return this.sql.exec(`SELECT 1 FROM pack_likes WHERE pack_id = ? AND network_hash = ? LIMIT 1`, id, networkHash).toArray().length > 0;
	}

	private ownerHashOf(id: string): string | null {
		return this.sql.exec<{ owner_hash: string }>(`SELECT owner_hash FROM packs WHERE id = ?`, id).toArray()[0]?.owner_hash ?? null;
	}

	private isPublic(id: string): boolean {
		return this.sql.exec(`SELECT 1 FROM packs WHERE id = ? AND hidden = 0`, id).toArray().length > 0;
	}

	private deletePack(id: string): void {
		this.ctx.storage.transactionSync(() => {
			this.sql.exec(`DELETE FROM pack_likes WHERE pack_id = ?`, id);
			this.sql.exec(`DELETE FROM pack_days WHERE pack_id = ?`, id);
			this.sql.exec(`DELETE FROM pack_reports WHERE pack_id = ?`, id);
			this.sql.exec(`DELETE FROM pack_words WHERE pack_id = ?`, id);
			this.sql.exec(`DELETE FROM packs WHERE id = ?`, id);
		});
	}

	/**
	 * Once a day: forget old play marks, play days and share records, and
	 * recount each pack's Trending number for the new 7-day window. The day it
	 * last ran is stored, so a restart does not repeat the work.
	 */
	private tidyForDay(nowMs: number): void {
		const today = utcDay(nowMs);
		if (this.tidiedForDay === today) return;
		const done = this.sql.exec<{ value: string }>(`SELECT value FROM library_meta WHERE key = 'tidied_for_day'`).toArray()[0]?.value;
		if (done !== today) {
			const weekStart = utcDay(nowMs - (PACK_LIBRARY_LIMITS.trendingDays - 1) * DAY_MS);
			const weekPlays = `COALESCE((SELECT SUM(d.networks) FROM pack_days d WHERE d.pack_id = packs.id AND d.day >= ?), 0)`;
			this.ctx.storage.transactionSync(() => {
				this.sql.exec(`DELETE FROM play_marks WHERE day < ?`, utcDay(nowMs - (PACK_LIBRARY_LIMITS.playMarkDaysKept - 1) * DAY_MS));
				this.sql.exec(`DELETE FROM pack_days WHERE day < ?`, utcDay(nowMs - PACK_LIBRARY_LIMITS.playDaysKept * DAY_MS));
				this.sql.exec(`DELETE FROM pack_shares WHERE at < ?`, nowMs - DAY_MS);
				this.sql.exec(`UPDATE packs SET trend = ${weekPlays} WHERE trend <> ${weekPlays}`, weekStart, weekStart);
				this.sql.exec(
					`INSERT INTO library_meta (key, value) VALUES ('tidied_for_day', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
					today,
				);
			});
		}
		this.tidiedForDay = today;
	}

	/**
	 * For /admin/load. A billed request, so it counts as usage, but the
	 * developer's own checks never count toward the load gauge.
	 */
	async loadSnapshot(): Promise<LoadSnapshot> {
		const nowMs = Date.now();
		this.usage.count('doRequest', nowMs);
		this.planUsageFlush();
		return this.load.snapshot(nowMs);
	}

	/** Every request starts here. The developer's own reviews pass countLoad: false. */
	private begin({ countLoad = true }: { readonly countLoad?: boolean } = {}): number {
		const nowMs = Date.now();
		this.usage.count('doRequest', nowMs);
		if (countLoad) this.load.count(nowMs);
		this.tidyForDay(nowMs);
		this.planUsageFlush();
		return nowMs;
	}

	private planUsageFlush(): void {
		if (this.usageFlushPlanned) return;
		this.usageFlushPlanned = true;
		this.ctx.waitUntil(
			scheduler.wait(USAGE_FLUSH_DELAY_MS).then(() => {
				this.usageFlushPlanned = false;
				return reportUsage(this.env, this.usage.takeReport(Date.now(), true));
			}),
		);
	}
}
