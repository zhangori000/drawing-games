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
import { reportUsage } from '../usage/client';
import { meterSql } from '../usage/metered-sql';
import { UsageTally, utcDay } from '../usage/tally';
import { likePattern, searchTextOf, type CleanPack } from './clean';

export const PACK_LIBRARY_NAME = 'library';

export const PACK_LIBRARY_LIMITS = Object.freeze({
	sharesPerDevicePerDay: 5,
	packsPerDevice: 50,
	reportsThatHide: 3,
	trendingDays: 7,
	playDaysKept: 30,
	rememberedPlays: 5_000,
});

const DAY_MS = 24 * 60 * 60 * 1000;
const USAGE_FLUSH_DELAY_MS = 20_000;

export interface PackOwner {
	readonly deviceHash: string;
	readonly ownerHash: string;
	readonly maker: string | null;
}

export type ShareResult =
	| { readonly ok: true; readonly pack: CommunityPack }
	| { readonly ok: false; readonly code: 'TOO_MANY_TODAY' | 'TOO_MANY' | 'NOT_FOUND' | 'NOT_OWNER' };

export interface PackQuery {
	readonly query: string;
	readonly topics: readonly CommunityTopic[];
	readonly sort: CommunitySort;
	readonly withDefinitions: boolean;
	readonly kidFriendly: boolean;
	readonly offset: number;
}

type PackRow = {
	id: string;
	title: string;
	description: string;
	topics: string;
	kid_friendly: number;
	has_definitions: number;
	maker: string | null;
	owner_hash: string;
	device_hash: string;
	words: string;
	word_count: number;
	plays: number;
	likes: number;
	week_plays: number;
	created_at: number;
	updated_at: number;
	hidden: number;
};

const SUMMARY_COLUMNS = `p.id, p.title, p.description, p.topics, p.kid_friendly, p.has_definitions, p.maker, p.owner_hash, p.device_hash,
	p.word_count, p.plays, p.likes, p.created_at, p.updated_at, p.hidden,
	COALESCE((SELECT SUM(d.plays) FROM pack_days d WHERE d.pack_id = p.id AND d.day >= ?), 0) AS week_plays`;

const ORDER_BY: Readonly<Record<CommunitySort, string>> = Object.freeze({
	played: 'p.plays DESC, p.likes DESC, p.created_at DESC',
	new: 'p.created_at DESC',
	liked: 'p.likes DESC, p.plays DESC, p.created_at DESC',
	trending: 'week_plays DESC, p.plays DESC, p.created_at DESC',
});

export function createPackLibrarySchema(sql: SqlStorage): void {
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
		words TEXT NOT NULL,
		word_count INTEGER NOT NULL,
		search_text TEXT NOT NULL,
		plays INTEGER NOT NULL DEFAULT 0,
		likes INTEGER NOT NULL DEFAULT 0,
		created_at INTEGER NOT NULL,
		updated_at INTEGER NOT NULL,
		hidden INTEGER NOT NULL DEFAULT 0,
		cleared INTEGER NOT NULL DEFAULT 0
	) WITHOUT ROWID`);
	sql.exec(`CREATE INDEX IF NOT EXISTS packs_by_device ON packs (device_hash, created_at)`);
	sql.exec(`CREATE TABLE IF NOT EXISTS pack_likes (
		pack_id TEXT NOT NULL,
		device_hash TEXT NOT NULL,
		PRIMARY KEY (pack_id, device_hash)
	) WITHOUT ROWID`);
	sql.exec(`CREATE TABLE IF NOT EXISTS pack_days (
		pack_id TEXT NOT NULL,
		day TEXT NOT NULL,
		plays INTEGER NOT NULL DEFAULT 0,
		PRIMARY KEY (pack_id, day)
	) WITHOUT ROWID`);
	sql.exec(`CREATE TABLE IF NOT EXISTS pack_reports (
		pack_id TEXT NOT NULL,
		device_hash TEXT NOT NULL,
		reason TEXT NOT NULL,
		note TEXT NOT NULL,
		at INTEGER NOT NULL,
		PRIMARY KEY (pack_id, device_hash)
	) WITHOUT ROWID`);
}

function topicsColumn(topics: readonly CommunityTopic[]): string {
	return topics.length === 0 ? ',' : `,${topics.join(',')},`;
}

function topicsOf(column: string): CommunityTopic[] {
	const stored = new Set(column.split(','));
	return COMMUNITY_TOPICS.filter((topic) => stored.has(topic));
}

function summaryOf(row: Omit<PackRow, 'words'>): CommunityPackSummary {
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
		playsThisWeek: Number(row.week_plays),
		createdAt: row.created_at,
		updatedAt: row.updated_at,
	};
}

function wordsOf(column: string): CommunityWord[] {
	try {
		const parsed = JSON.parse(column) as unknown;
		return Array.isArray(parsed) ? (parsed as CommunityWord[]) : [];
	} catch {
		return [];
	}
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
	private schemaReady = false;
	private usageFlushPlanned = false;
	private trimmedForDay: string | null = null;
	private readonly countedPlays = new Set<string>();

	async share(pack: CleanPack, owner: PackOwner): Promise<ShareResult> {
		const nowMs = this.begin();
		const mine = this.sql
			.exec<{ total: number; today: number }>(
				`SELECT COUNT(*) AS total, COALESCE(SUM(created_at >= ?), 0) AS today FROM packs WHERE device_hash = ?`,
				nowMs - DAY_MS,
				owner.deviceHash,
			)
			.one();
		if (Number(mine.today) >= PACK_LIBRARY_LIMITS.sharesPerDevicePerDay) return { ok: false, code: 'TOO_MANY_TODAY' };
		if (Number(mine.total) >= PACK_LIBRARY_LIMITS.packsPerDevice) return { ok: false, code: 'TOO_MANY' };
		const id = newPackId();
		this.sql.exec(
			`INSERT INTO packs (id, title, description, topics, kid_friendly, has_definitions, maker, owner_hash, device_hash, words, word_count, search_text, created_at, updated_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			id,
			pack.title,
			pack.description,
			topicsColumn(pack.topics),
			pack.kidFriendly ? 1 : 0,
			pack.words.some((word) => word.definition !== null) ? 1 : 0,
			owner.maker,
			owner.ownerHash,
			owner.deviceHash,
			JSON.stringify(pack.words),
			pack.words.length,
			searchTextOf(pack),
			nowMs,
			nowMs,
		);
		const saved = this.read(id, owner.deviceHash, nowMs);
		return saved === null ? { ok: false, code: 'NOT_FOUND' } : { ok: true, pack: saved };
	}

	async change(id: string, ownerHash: string, pack: CleanPack, maker: string | null, deviceHash: string | null): Promise<ShareResult> {
		const nowMs = this.begin();
		const owned = this.ownerHashOf(id);
		if (owned === null) return { ok: false, code: 'NOT_FOUND' };
		if (owned !== ownerHash) return { ok: false, code: 'NOT_OWNER' };
		this.sql.exec(
			`UPDATE packs SET title = ?, description = ?, topics = ?, kid_friendly = ?, has_definitions = ?, maker = ?, words = ?, word_count = ?, search_text = ?, updated_at = ? WHERE id = ?`,
			pack.title,
			pack.description,
			topicsColumn(pack.topics),
			pack.kidFriendly ? 1 : 0,
			pack.words.some((word) => word.definition !== null) ? 1 : 0,
			maker,
			JSON.stringify(pack.words),
			pack.words.length,
			searchTextOf(pack),
			nowMs,
			id,
		);
		const saved = this.read(id, deviceHash, nowMs, true);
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
		const nowMs = this.begin();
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
			.exec<Omit<PackRow, 'words'>>(
				`SELECT ${SUMMARY_COLUMNS} FROM packs p WHERE ${condition} ORDER BY ${ORDER_BY[query.sort]} LIMIT ? OFFSET ?`,
				this.weekStart(nowMs),
				...bindings,
				COMMUNITY_LIMITS.pageSize,
				query.offset,
			)
			.toArray();
		const nextOffset = query.offset + rows.length;
		return { packs: rows.map(summaryOf), total, nextOffset: nextOffset < total ? nextOffset : null };
	}

	async get(id: string, deviceHash: string | null, ownerHash: string | null): Promise<CommunityPack | null> {
		const nowMs = this.begin();
		const pack = this.read(id, deviceHash, nowMs, ownerHash !== null && this.ownerHashOf(id) === ownerHash);
		return pack === null || (pack.hidden && !pack.mine) ? null : pack;
	}

	async like(id: string, deviceHash: string): Promise<CommunityLike | null> {
		this.begin();
		if (!this.isPublic(id)) return null;
		const liked = this.sql.exec(`SELECT 1 FROM pack_likes WHERE pack_id = ? AND device_hash = ?`, id, deviceHash).toArray().length > 0;
		this.ctx.storage.transactionSync(() => {
			if (liked) this.sql.exec(`DELETE FROM pack_likes WHERE pack_id = ? AND device_hash = ?`, id, deviceHash);
			else this.sql.exec(`INSERT INTO pack_likes (pack_id, device_hash) VALUES (?, ?)`, id, deviceHash);
			this.sql.exec(`UPDATE packs SET likes = (SELECT COUNT(*) FROM pack_likes WHERE pack_id = ?) WHERE id = ?`, id, id);
		});
		const likes = Number(this.sql.exec<{ likes: number }>(`SELECT likes FROM packs WHERE id = ?`, id).one().likes);
		return { likes, likedByMe: !liked };
	}

	/** Counts one play per browser per pack per day, so a refresh never inflates it. */
	async countPlay(id: string, deviceHash: string | null): Promise<boolean> {
		const nowMs = this.begin();
		if (!this.isPublic(id)) return false;
		const day = utcDay(nowMs);
		const key = `${day}:${id}:${deviceHash ?? 'anonymous'}`;
		if (deviceHash !== null && this.countedPlays.has(key)) return true;
		if (this.countedPlays.size >= PACK_LIBRARY_LIMITS.rememberedPlays) this.countedPlays.clear();
		this.countedPlays.add(key);
		this.ctx.storage.transactionSync(() => {
			this.sql.exec(`UPDATE packs SET plays = plays + 1 WHERE id = ?`, id);
			this.sql.exec(
				`INSERT INTO pack_days (pack_id, day, plays) VALUES (?, ?, 1) ON CONFLICT (pack_id, day) DO UPDATE SET plays = plays + 1`,
				id,
				day,
			);
			if (this.trimmedForDay !== day) {
				this.sql.exec(`DELETE FROM pack_days WHERE day < ?`, utcDay(nowMs - PACK_LIBRARY_LIMITS.playDaysKept * DAY_MS));
				this.trimmedForDay = day;
			}
		});
		return true;
	}

	/** Records a report; enough different reporters hide the pack until the developer looks. */
	async report(id: string, deviceHash: string, reason: CommunityReportReason, note: string): Promise<boolean> {
		const nowMs = this.begin();
		if (!this.isPublic(id)) return false;
		this.ctx.storage.transactionSync(() => {
			this.sql.exec(
				`INSERT INTO pack_reports (pack_id, device_hash, reason, note, at) VALUES (?, ?, ?, ?, ?)
				 ON CONFLICT (pack_id, device_hash) DO UPDATE SET reason = excluded.reason, note = excluded.note, at = excluded.at`,
				id,
				deviceHash,
				reason,
				note,
				nowMs,
			);
			this.sql.exec(
				`UPDATE packs SET hidden = 1 WHERE id = ? AND cleared = 0 AND (SELECT COUNT(*) FROM pack_reports WHERE pack_id = ?) >= ?`,
				id,
				id,
				PACK_LIBRARY_LIMITS.reportsThatHide,
			);
		});
		return true;
	}

	async reported(): Promise<CommunityReportedPack[]> {
		const nowMs = this.begin();
		const rows = this.sql
			.exec<Omit<PackRow, 'words'>>(
				`SELECT ${SUMMARY_COLUMNS} FROM packs p WHERE p.id IN (SELECT pack_id FROM pack_reports) OR p.hidden = 1 ORDER BY p.hidden DESC, p.updated_at DESC LIMIT 100`,
				this.weekStart(nowMs),
			)
			.toArray();
		return rows.map((row) => ({
			pack: summaryOf(row),
			hidden: row.hidden === 1,
			reports: this.sql
				.exec<{ reason: CommunityReportReason; note: string; at: number }>(
					`SELECT reason, note, at FROM pack_reports WHERE pack_id = ? ORDER BY at DESC`,
					row.id,
				)
				.toArray()
				.map((report) => ({ reason: report.reason, note: report.note, at: report.at })),
		}));
	}

	/** The developer's decision on a reported pack. Restoring also clears its reports. */
	async review(id: string, action: 'hide' | 'restore' | 'remove'): Promise<boolean> {
		this.begin();
		if (this.ownerHashOf(id) === null) return false;
		if (action === 'remove') this.deletePack(id);
		else if (action === 'hide') this.sql.exec(`UPDATE packs SET hidden = 1, cleared = 0 WHERE id = ?`, id);
		else {
			this.ctx.storage.transactionSync(() => {
				this.sql.exec(`UPDATE packs SET hidden = 0, cleared = 1 WHERE id = ?`, id);
				this.sql.exec(`DELETE FROM pack_reports WHERE pack_id = ?`, id);
			});
		}
		return true;
	}

	private read(id: string, deviceHash: string | null, nowMs: number, ownerProved = false): CommunityPack | null {
		const row = this.sql
			.exec<PackRow>(`SELECT ${SUMMARY_COLUMNS}, p.words FROM packs p WHERE p.id = ?`, this.weekStart(nowMs), id)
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
			this.sql.exec(`DELETE FROM packs WHERE id = ?`, id);
		});
	}

	private weekStart(nowMs: number): string {
		return utcDay(nowMs - (PACK_LIBRARY_LIMITS.trendingDays - 1) * DAY_MS);
	}

	private begin(): number {
		const nowMs = Date.now();
		this.usage.count('doRequest', nowMs);
		if (!this.schemaReady) {
			createPackLibrarySchema(this.sql);
			this.schemaReady = true;
		}
		if (!this.usageFlushPlanned) {
			this.usageFlushPlanned = true;
			this.ctx.waitUntil(
				scheduler.wait(USAGE_FLUSH_DELAY_MS).then(() => {
					this.usageFlushPlanned = false;
					return reportUsage(this.env, this.usage.takeReport(Date.now(), true));
				}),
			);
		}
		return nowMs;
	}
}
