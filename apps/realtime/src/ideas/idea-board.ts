import {
	IDEA_LIMITS,
	type Idea,
	type IdeaComment,
	type IdeaCommentList,
	type IdeaLike,
	type IdeaList,
	type IdeaLookup,
	type IdeaMergeResult,
	type IdeaSort,
	type IdeaStatus,
	type IdeaSuggestionList,
	type IdeaTopic,
} from '@drawing-games/protocol';
import { DurableObject } from 'cloudflare:workers';

import type { Env } from '../env';
import type { LoadSnapshot } from '../load/load-gauge';
import { LoadWatch } from '../load/watch';
import {
	LOOKS_ALIKE_SCORE,
	ideaWords,
	matchStrength,
	pairKey,
	similarity,
	suggestPairs,
	type IdeaWords,
	type ScoredPair,
} from './similarity';

export const IDEA_BOARD_NAME = 'ideas';

/** The newest ideas compared for look-alikes; older ones are still listed and readable. */
export const IDEAS_COMPARED_FOR_LOOKALIKES = 2000;

const DAY_MS = 24 * 60 * 60 * 1000;
const OWNER_OF_DEVELOPER_REPLIES = 'developer';

type IdeaRow = {
	id: string;
	title: string;
	details: string;
	topic: string;
	status: string;
	note: string;
	author: string | null;
	owner: string;
	created_at: number;
	root_id: string;
	merged_into: string | null;
	hidden: number;
	likes: number;
	like_networks: number;
	own_likes: number;
	comments: number;
};

type CommentRow = {
	id: string;
	idea_id: string;
	root_id: string;
	body: string;
	author: string | null;
	owner: string;
	developer: number;
	hidden: number;
	created_at: number;
};

const IDEA_COLUMNS =
	'id, title, details, topic, status, note, author, owner, created_at, root_id, merged_into, hidden, likes, like_networks, own_likes, comments';
const COMMENT_COLUMNS = 'id, idea_id, root_id, body, author, owner, developer, hidden, created_at';
const LISTED = 'merged_into IS NULL AND hidden = 0';

export type IdeaRefusal = 'not-found' | 'not-yours' | 'taken' | 'too-many' | 'network-too-many' | 'same-idea' | 'not-merged';

/** Stands for the network of likes made before networks were recorded: each browser counts as its own. */
const LEGACY_NETWORK_PREFIX = 'legacy:';
export type IdeaResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly reason: IdeaRefusal };

function done<T>(value: T): IdeaResult<T> {
	return { ok: true, value };
}

function refused(reason: IdeaRefusal): { readonly ok: false; readonly reason: IdeaRefusal } {
	return { ok: false, reason };
}

export interface IdeaListQuery {
	readonly sort: IdeaSort;
	readonly statuses: readonly IdeaStatus[];
	readonly topics: readonly IdeaTopic[];
	readonly offset: number;
	readonly device: string | null;
	readonly includeHidden: boolean;
}

export interface NewIdea {
	readonly id: string;
	readonly title: string;
	readonly details: string;
	readonly topic: IdeaTopic;
	readonly author: string | null;
	readonly owner: string;
	/** The hashed internet connection it came from, for the per-network daily cap. */
	readonly network: string;
}

export interface NewComment {
	readonly id: string;
	readonly ideaId: string;
	readonly text: string;
	readonly author: string | null;
	readonly owner: string | null;
	readonly network: string;
	readonly developer: boolean;
}

function createIdeaTables(sql: SqlStorage): void {
	sql.exec(`CREATE TABLE IF NOT EXISTS ideas (
		id TEXT PRIMARY KEY,
		title TEXT NOT NULL,
		details TEXT NOT NULL,
		topic TEXT NOT NULL,
		status TEXT NOT NULL DEFAULT 'posted',
		note TEXT NOT NULL DEFAULT '',
		author TEXT,
		owner TEXT NOT NULL,
		network TEXT NOT NULL DEFAULT '',
		created_at INTEGER NOT NULL,
		root_id TEXT NOT NULL,
		merged_into TEXT,
		hidden INTEGER NOT NULL DEFAULT 0,
		likes INTEGER NOT NULL DEFAULT 0,
		like_networks INTEGER NOT NULL DEFAULT 0,
		own_likes INTEGER NOT NULL DEFAULT 0,
		comments INTEGER NOT NULL DEFAULT 0
	) WITHOUT ROWID`);
	sql.exec(`CREATE TABLE IF NOT EXISTS idea_likes (
		idea_id TEXT NOT NULL,
		device TEXT NOT NULL,
		network TEXT NOT NULL DEFAULT '',
		root_id TEXT NOT NULL,
		created_at INTEGER NOT NULL,
		PRIMARY KEY (idea_id, device)
	) WITHOUT ROWID`);
	sql.exec(`CREATE TABLE IF NOT EXISTS idea_comments (
		id TEXT PRIMARY KEY,
		idea_id TEXT NOT NULL,
		root_id TEXT NOT NULL,
		body TEXT NOT NULL,
		author TEXT,
		owner TEXT NOT NULL,
		network TEXT NOT NULL DEFAULT '',
		developer INTEGER NOT NULL DEFAULT 0,
		hidden INTEGER NOT NULL DEFAULT 0,
		created_at INTEGER NOT NULL
	) WITHOUT ROWID`);
	sql.exec(`CREATE TABLE IF NOT EXISTS idea_history (
		seq INTEGER PRIMARY KEY AUTOINCREMENT,
		idea_id TEXT NOT NULL,
		at INTEGER NOT NULL,
		status TEXT NOT NULL,
		note TEXT NOT NULL DEFAULT ''
	)`);
	sql.exec(`CREATE TABLE IF NOT EXISTS idea_apart (
		a TEXT NOT NULL,
		b TEXT NOT NULL,
		PRIMARY KEY (a, b)
	) WITHOUT ROWID`);
}

function createIdeaIndexes(sql: SqlStorage): void {
	// "Most liked" counts internet connections; the old index sorted by browsers.
	sql.exec(`DROP INDEX IF EXISTS ideas_most_liked`);
	sql.exec(
		`CREATE INDEX IF NOT EXISTS ideas_most_liked_networks ON ideas (like_networks DESC, likes DESC, created_at DESC) WHERE ${LISTED}`,
	);
	sql.exec(`CREATE INDEX IF NOT EXISTS ideas_newest ON ideas (created_at DESC) WHERE ${LISTED}`);
	sql.exec(`CREATE INDEX IF NOT EXISTS ideas_by_root ON ideas (root_id)`);
	sql.exec(`CREATE INDEX IF NOT EXISTS ideas_by_owner ON ideas (owner, created_at)`);
	sql.exec(`CREATE INDEX IF NOT EXISTS ideas_by_network ON ideas (network, created_at)`);
	sql.exec(`CREATE INDEX IF NOT EXISTS idea_likes_by_root ON idea_likes (root_id, device)`);
	sql.exec(`CREATE INDEX IF NOT EXISTS idea_likes_by_root_network ON idea_likes (root_id, network)`);
	sql.exec(`CREATE INDEX IF NOT EXISTS idea_comments_by_root ON idea_comments (root_id, developer DESC, created_at DESC)`);
	sql.exec(`CREATE INDEX IF NOT EXISTS idea_comments_by_owner ON idea_comments (owner, created_at)`);
	sql.exec(`CREATE INDEX IF NOT EXISTS idea_comments_by_network ON idea_comments (network, created_at)`);
	sql.exec(`CREATE INDEX IF NOT EXISTS idea_history_by_idea ON idea_history (idea_id, seq)`);
}

function columnsOf(sql: SqlStorage, table: string): Set<string> {
	return new Set(
		sql
			.exec<{ name: string }>(`SELECT name FROM pragma_table_info(?)`, table)
			.toArray()
			.map((row) => row.name),
	);
}

/** Adds a column the table is missing; true when it was added just now. */
function addMissingColumn(sql: SqlStorage, table: string, name: string, definition: string): boolean {
	if (columnsOf(sql, table).has(name)) return false;
	sql.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
	return true;
}

/**
 * Creates the board's tables, or brings a board made by an older version up
 * to date (the network columns added on 2026-12-05). Runs in the constructor
 * against live data on the first deploy, so every step checks what is already
 * there and can run any number of times, in one transaction.
 */
export function createIdeaSchema(storage: DurableObjectStorage, sql: SqlStorage): void {
	storage.transactionSync(() => {
		createIdeaTables(sql);
		addMissingColumn(sql, 'ideas', 'network', `TEXT NOT NULL DEFAULT ''`);
		addMissingColumn(sql, 'idea_comments', 'network', `TEXT NOT NULL DEFAULT ''`);
		// Likes made before networks were recorded keep counting: each earlier
		// browser stands for its own network, so the order does not jump.
		if (addMissingColumn(sql, 'idea_likes', 'network', `TEXT NOT NULL DEFAULT ''`)) {
			sql.exec(`UPDATE idea_likes SET network = ? || device`, LEGACY_NETWORK_PREFIX);
		}
		if (addMissingColumn(sql, 'ideas', 'like_networks', 'INTEGER NOT NULL DEFAULT 0')) {
			sql.exec(`UPDATE ideas SET like_networks = (SELECT COUNT(DISTINCT l.network) FROM idea_likes l WHERE l.root_id = ideas.id)`);
		}
		createIdeaIndexes(sql);
	});
}

function marks(count: number): string {
	return Array.from({ length: count }, () => '?').join(', ');
}

function nextOffsetAfter(offset: number, pageSize: number, fetched: number): number | null {
	return fetched > pageSize ? offset + pageSize : null;
}

/**
 * The whole idea board: one actor, so likes, merges and counts change in one
 * place and in order.
 *
 * Every like and comment remembers the idea it was given to (idea_id) and the
 * idea it is shown under (root_id). A merge only changes root_id, so undoing
 * it puts everything back where it was.
 */
export class IdeaBoard extends DurableObject<Env> {
	private readonly sql = this.ctx.storage.sql;
	/**
	 * The load gauge and its alerts (ADR 0017). Players' calls count toward it;
	 * the developer's tools and loadSnapshot() do not.
	 */
	private readonly load = new LoadWatch({
		object: 'idea-board',
		sql: this.sql,
		env: this.env,
		waitUntil: (promise) => this.ctx.waitUntil(promise),
	});
	private words: Map<string, IdeaWords> | null = null;
	private apart: Set<string> | null = null;
	private pairs: ScoredPair[] | null = null;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		createIdeaSchema(this.ctx.storage, this.sql);
	}

	async list(query: IdeaListQuery): Promise<IdeaList> {
		this.load.count(Date.now());
		const where = [query.includeHidden ? 'merged_into IS NULL' : LISTED];
		const bindings: string[] = [];
		if (query.statuses.length > 0) {
			where.push(`status IN (${marks(query.statuses.length)})`);
			bindings.push(...query.statuses);
		}
		if (query.topics.length > 0) {
			where.push(`topic IN (${marks(query.topics.length)})`);
			bindings.push(...query.topics);
		}
		// "Most liked" counts internet connections, so invented browser ids cannot push an idea up.
		const order = query.sort === 'new' ? 'created_at DESC, id' : 'like_networks DESC, likes DESC, created_at DESC, id';
		const pageSize = IDEA_LIMITS.pageSize;
		const rows = this.sql
			.exec<IdeaRow>(
				`SELECT ${IDEA_COLUMNS} FROM ideas WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ? OFFSET ?`,
				...bindings,
				pageSize + 1,
				query.offset,
			)
			.toArray();
		const total = this.sql
			.exec<{ total: number }>(`SELECT COUNT(*) AS total FROM ideas WHERE ${where.join(' AND ')}`, ...bindings)
			.one().total;
		const page = rows.slice(0, pageSize);
		return { ideas: this.toIdeas(page, query.device), total, nextOffset: nextOffsetAfter(query.offset, pageSize, rows.length) };
	}

	async lookup(id: string, device: string | null, includeHidden: boolean): Promise<IdeaLookup | null> {
		this.load.count(Date.now());
		const row = this.ideaRow(id);
		if (row === null) return null;
		if (row.merged_into !== null) {
			const root = this.ideaRow(row.root_id);
			return root !== null && (root.hidden === 0 || includeHidden) ? { movedTo: root.id } : null;
		}
		if (row.hidden !== 0 && !includeHidden) return null;
		const history = this.sql
			.exec<{ status: IdeaStatus; at: number; note: string }>(
				`SELECT status, at, note FROM idea_history WHERE idea_id = ? ORDER BY seq`,
				id,
			)
			.toArray()
			.map(({ status, at, note }) => ({ status, at, note }));
		const merged = this.sql
			.exec<Pick<IdeaRow, 'id' | 'title' | 'author' | 'created_at' | 'own_likes'>>(
				`SELECT id, title, author, created_at, own_likes FROM ideas WHERE root_id = ? AND id <> ? AND hidden = 0
				 ORDER BY own_likes DESC, created_at LIMIT ?`,
				id,
				id,
				IDEA_LIMITS.maxMergedShown,
			)
			.toArray()
			.map((other) => ({ id: other.id, title: other.title, author: other.author, createdAt: other.created_at, likes: other.own_likes }));
		return {
			idea: this.toIdeas([row], device)[0] as Idea,
			ownLikes: row.own_likes,
			history,
			merged,
			comments: this.commentPage(row, 0, device, includeHidden),
		};
	}

	async comments(id: string, offset: number, device: string | null, includeHidden: boolean): Promise<IdeaCommentList | null> {
		this.load.count(Date.now());
		const root = this.shownIdea(id, includeHidden);
		return root === null ? null : this.commentPage(root, offset, device, includeHidden);
	}

	/** Ideas that read like this draft, best match first. */
	async similar(title: string, details: string, device: string | null): Promise<Idea[]> {
		this.load.count(Date.now());
		const draft = ideaWords(title, details);
		if (draft.all.size === 0) return [];
		const matches: { id: string; score: number }[] = [];
		for (const [id, words] of this.comparedWords()) {
			const score = similarity(draft, words);
			if (score >= LOOKS_ALIKE_SCORE) matches.push({ id, score });
		}
		matches.sort((left, right) => right.score - left.score || (left.id < right.id ? -1 : 1));
		const rows = this.ideaRows(matches.slice(0, IDEA_LIMITS.maxSimilar).map((match) => match.id));
		return this.toIdeas(rows, device);
	}

	/** Posting the same id again from the same browser returns the idea already made. */
	async post(input: NewIdea): Promise<IdeaResult<Idea>> {
		this.load.count(Date.now());
		const nowMs = Date.now();
		const existing = this.ideaRow(input.id);
		if (existing !== null)
			return existing.owner === input.owner ? done(this.toIdeas([existing], input.owner)[0] as Idea) : refused('taken');
		const today = this.sql
			.exec<{ total: number }>(`SELECT COUNT(*) AS total FROM ideas WHERE owner = ? AND created_at > ?`, input.owner, nowMs - DAY_MS)
			.one().total;
		if (today >= IDEA_LIMITS.maxIdeasPerBrowserPerDay) return refused('too-many');
		const fromNetwork = this.sql
			.exec<{ total: number }>(`SELECT COUNT(*) AS total FROM ideas WHERE network = ? AND created_at > ?`, input.network, nowMs - DAY_MS)
			.one().total;
		if (fromNetwork >= IDEA_LIMITS.maxIdeasPerNetworkPerDay) return refused('network-too-many');
		this.ctx.storage.transactionSync(() => {
			this.sql.exec(
				`INSERT INTO ideas (id, title, details, topic, author, owner, network, created_at, root_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				input.id,
				input.title,
				input.details,
				input.topic,
				input.author,
				input.owner,
				input.network,
				nowMs,
				input.id,
			);
			this.sql.exec(`INSERT INTO idea_history (idea_id, at, status) VALUES (?, ?, 'posted')`, input.id, nowMs);
		});
		this.words?.set(input.id, ideaWords(input.title, input.details));
		this.pairs = null;
		return done(this.toIdeas([this.ideaRow(input.id) as IdeaRow], input.owner)[0] as Idea);
	}

	/** The poster takes their idea down. Ideas merged into it become their own ideas again. */
	async remove(id: string, device: string): Promise<IdeaResult<null>> {
		this.load.count(Date.now());
		const row = this.ideaRow(id);
		if (row === null) return refused('not-found');
		if (row.owner !== device) return refused('not-yours');
		this.ctx.storage.transactionSync(() => {
			if (row.merged_into !== null) this.separate(row);
			for (const child of this.sql.exec<IdeaRow>(`SELECT ${IDEA_COLUMNS} FROM ideas WHERE merged_into = ?`, id).toArray()) {
				this.separate(child);
			}
			this.sql.exec(`DELETE FROM idea_likes WHERE root_id = ?`, id);
			this.sql.exec(`DELETE FROM idea_comments WHERE root_id = ?`, id);
			this.sql.exec(`DELETE FROM idea_history WHERE idea_id = ?`, id);
			this.sql.exec(`DELETE FROM idea_apart WHERE a = ? OR b = ?`, id, id);
			this.sql.exec(`DELETE FROM ideas WHERE id = ?`, id);
		});
		this.forgetLookalikes();
		return done(null);
	}

	/**
	 * One like per browser for an idea and everything merged into it. Setting it
	 * twice changes nothing. The network it came from is kept, so "Most liked"
	 * counts each internet connection once.
	 */
	async setLike(id: string, device: string, network: string, liked: boolean): Promise<IdeaResult<IdeaLike>> {
		this.load.count(Date.now());
		const root = this.shownIdea(id, false);
		if (root === null) return refused('not-found');
		const given = this.sql
			.exec<{ idea_id: string; network: string }>(
				`SELECT idea_id, network FROM idea_likes WHERE root_id = ? AND device = ?`,
				root.id,
				device,
			)
			.toArray();
		let likes = root.likes;
		if (liked && given.length === 0) {
			this.ctx.storage.transactionSync(() => {
				const newNetwork = this.networkLiked(root.id, network) ? 0 : 1;
				this.sql.exec(
					`INSERT INTO idea_likes (idea_id, device, network, root_id, created_at) VALUES (?, ?, ?, ?, ?)`,
					root.id,
					device,
					network,
					root.id,
					Date.now(),
				);
				this.sql.exec(
					`UPDATE ideas SET likes = likes + 1, own_likes = own_likes + 1, like_networks = like_networks + ? WHERE id = ?`,
					newNetwork,
					root.id,
				);
			});
			likes += 1;
		}
		if (!liked && given.length > 0) {
			this.ctx.storage.transactionSync(() => {
				this.sql.exec(`DELETE FROM idea_likes WHERE root_id = ? AND device = ?`, root.id, device);
				for (const like of given) this.sql.exec(`UPDATE ideas SET own_likes = MAX(own_likes - 1, 0) WHERE id = ?`, like.idea_id);
				const networksGone = new Set(given.map((like) => like.network).filter((gone) => !this.networkLiked(root.id, gone))).size;
				this.sql.exec(
					`UPDATE ideas SET likes = MAX(likes - 1, 0), like_networks = MAX(like_networks - ?, 0) WHERE id = ?`,
					networksGone,
					root.id,
				);
			});
			likes = Math.max(likes - 1, 0);
		}
		return done({ id: root.id, likes, likedByMe: liked });
	}

	async addComment(input: NewComment): Promise<IdeaResult<IdeaComment>> {
		this.load.count(Date.now());
		const nowMs = Date.now();
		const root = this.shownIdea(input.ideaId, input.developer);
		if (root === null) return refused('not-found');
		const owner = input.developer ? OWNER_OF_DEVELOPER_REPLIES : input.owner;
		if (owner === null) return refused('not-yours');
		const existing = this.commentRow(input.id);
		if (existing !== null) {
			return existing.owner === owner && existing.root_id === root.id ? done(this.toComment(existing, input.owner)) : refused('taken');
		}
		if (!input.developer) {
			const today = this.sql
				.exec<{ total: number }>(`SELECT COUNT(*) AS total FROM idea_comments WHERE owner = ? AND created_at > ?`, owner, nowMs - DAY_MS)
				.one().total;
			if (today >= IDEA_LIMITS.maxCommentsPerBrowserPerDay) return refused('too-many');
			const fromNetwork = this.sql
				.exec<{ total: number }>(
					`SELECT COUNT(*) AS total FROM idea_comments WHERE network = ? AND developer = 0 AND created_at > ?`,
					input.network,
					nowMs - DAY_MS,
				)
				.one().total;
			if (fromNetwork >= IDEA_LIMITS.maxCommentsPerNetworkPerDay) return refused('network-too-many');
		}
		this.ctx.storage.transactionSync(() => {
			this.sql.exec(
				`INSERT INTO idea_comments (id, idea_id, root_id, body, author, owner, network, developer, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				input.id,
				root.id,
				root.id,
				input.text,
				input.author,
				owner,
				input.network,
				input.developer ? 1 : 0,
				nowMs,
			);
			this.sql.exec(`UPDATE ideas SET comments = comments + 1 WHERE id = ?`, root.id);
		});
		return done(this.toComment(this.commentRow(input.id) as CommentRow, input.owner));
	}

	async removeComment(ideaId: string, commentId: string, device: string): Promise<IdeaResult<null>> {
		this.load.count(Date.now());
		const comment = this.commentUnder(ideaId, commentId);
		if (comment === null) return refused('not-found');
		if (comment.owner !== device) return refused('not-yours');
		this.ctx.storage.transactionSync(() => {
			this.sql.exec(`DELETE FROM idea_comments WHERE id = ?`, commentId);
			if (comment.hidden === 0) this.sql.exec(`UPDATE ideas SET comments = MAX(comments - 1, 0) WHERE id = ?`, comment.root_id);
		});
		return done(null);
	}

	async setCommentHidden(ideaId: string, commentId: string, hidden: boolean): Promise<IdeaResult<null>> {
		const comment = this.commentUnder(ideaId, commentId);
		if (comment === null) return refused('not-found');
		if ((comment.hidden !== 0) === hidden) return done(null);
		this.ctx.storage.transactionSync(() => {
			this.sql.exec(`UPDATE idea_comments SET hidden = ? WHERE id = ?`, hidden ? 1 : 0, commentId);
			this.sql.exec(`UPDATE ideas SET comments = MAX(comments + ?, 0) WHERE id = ?`, hidden ? -1 : 1, comment.root_id);
		});
		return done(null);
	}

	/** A new status adds a step to the idea's timeline; the same status again only changes its note. */
	async setStatus(id: string, status: IdeaStatus, note: string): Promise<IdeaResult<null>> {
		const row = this.ideaRow(id);
		if (row === null) return refused('not-found');
		const nowMs = Date.now();
		this.ctx.storage.transactionSync(() => {
			this.sql.exec(`UPDATE ideas SET status = ?, note = ? WHERE id = ?`, status, note, id);
			if (row.status === status) {
				this.sql.exec(`UPDATE idea_history SET note = ? WHERE seq = (SELECT MAX(seq) FROM idea_history WHERE idea_id = ?)`, note, id);
			} else {
				this.sql.exec(`INSERT INTO idea_history (idea_id, at, status, note) VALUES (?, ?, ?, ?)`, id, nowMs, status, note);
			}
		});
		return done(null);
	}

	async setHidden(id: string, hidden: boolean): Promise<IdeaResult<null>> {
		if (this.ideaRow(id) === null) return refused('not-found');
		this.sql.exec(`UPDATE ideas SET hidden = ? WHERE id = ?`, hidden ? 1 : 0, id);
		this.forgetLookalikes();
		return done(null);
	}

	/** For /admin/load: the developer's own checks never count toward the gauge. */
	async loadSnapshot(): Promise<LoadSnapshot> {
		return this.load.snapshot(Date.now());
	}

	/** Pairs of listed ideas that read alike and have not been merged or marked "not the same". */
	async suggestions(offset: number): Promise<IdeaSuggestionList> {
		this.pairs ??= suggestPairs(this.comparedWords(), this.pairsKeptApart());
		const pageSize = IDEA_LIMITS.suggestionPageSize;
		const page = this.pairs.slice(offset, offset + pageSize);
		const rows = new Map(this.ideaRows([...new Set(page.flatMap((pair) => [pair.a, pair.b]))]).map((row) => [row.id, row]));
		const pairs = page.flatMap((pair) => {
			const a = rows.get(pair.a);
			const b = rows.get(pair.b);
			if (a === undefined || b === undefined) return [];
			const keep = ideaToKeep(a, b);
			const merge = keep === a ? b : a;
			const [keepIdea, mergeIdea] = this.toIdeas([keep, merge], null) as [Idea, Idea];
			return [{ keep: keepIdea, merge: mergeIdea, score: pair.score, strength: matchStrength(pair.score) }];
		});
		return { pairs, total: this.pairs.length, nextOffset: offset + pageSize < this.pairs.length ? offset + pageSize : null };
	}

	/** Keeps the idea with more likes and shows the other one's likes and comments under it. */
	async merge(a: string, b: string): Promise<IdeaResult<IdeaMergeResult>> {
		if (a === b) return refused('same-idea');
		const first = this.ideaRow(a);
		const second = this.ideaRow(b);
		if (first === null || second === null || first.merged_into !== null || second.merged_into !== null) return refused('not-found');
		const keep = ideaToKeep(first, second);
		const gone = keep === first ? second : first;
		this.ctx.storage.transactionSync(() => {
			this.sql.exec(`UPDATE ideas SET merged_into = ? WHERE id = ?`, keep.id, gone.id);
			this.sql.exec(`UPDATE ideas SET root_id = ? WHERE root_id = ?`, keep.id, gone.id);
			this.sql.exec(`UPDATE idea_likes SET root_id = ? WHERE root_id = ?`, keep.id, gone.id);
			this.sql.exec(`UPDATE idea_comments SET root_id = ? WHERE root_id = ?`, keep.id, gone.id);
			this.recount(keep.id);
		});
		this.words?.delete(gone.id);
		this.pairs = null;
		return done({ keptId: keep.id, mergedId: gone.id });
	}

	/** Undoes a merge: the idea is listed on its own again, with the likes and comments it brought. */
	async unmerge(id: string): Promise<IdeaResult<IdeaMergeResult>> {
		const row = this.ideaRow(id);
		if (row === null) return refused('not-found');
		if (row.merged_into === null) return refused('not-merged');
		const keptId = row.root_id;
		this.ctx.storage.transactionSync(() => this.separate(row));
		this.forgetLookalikes();
		return done({ keptId, mergedId: id });
	}

	/** "Not the same": stop suggesting this pair. Setting it back is the undo. */
	async setApart(a: string, b: string, apart: boolean): Promise<IdeaResult<null>> {
		if (a === b) return refused('same-idea');
		if (this.ideaRow(a) === null || this.ideaRow(b) === null) return refused('not-found');
		const [low, high] = a < b ? [a, b] : [b, a];
		if (apart) this.sql.exec(`INSERT OR IGNORE INTO idea_apart (a, b) VALUES (?, ?)`, low, high);
		else this.sql.exec(`DELETE FROM idea_apart WHERE a = ? AND b = ?`, low, high);
		if (apart) this.apart?.add(pairKey(a, b));
		else this.apart?.delete(pairKey(a, b));
		this.pairs = null;
		return done(null);
	}

	private networkLiked(rootId: string, network: string): boolean {
		return this.sql.exec(`SELECT 1 FROM idea_likes WHERE root_id = ? AND network = ? LIMIT 1`, rootId, network).toArray().length > 0;
	}

	private ideaRow(id: string): IdeaRow | null {
		return this.sql.exec<IdeaRow>(`SELECT ${IDEA_COLUMNS} FROM ideas WHERE id = ?`, id).toArray()[0] ?? null;
	}

	/** Rows for these ids, in the order the ids were given. */
	private ideaRows(ids: readonly string[]): IdeaRow[] {
		if (ids.length === 0) return [];
		const rows = this.sql.exec<IdeaRow>(`SELECT ${IDEA_COLUMNS} FROM ideas WHERE id IN (${marks(ids.length)})`, ...ids).toArray();
		const byId = new Map(rows.map((row) => [row.id, row]));
		return ids.flatMap((id) => byId.get(id) ?? []);
	}

	/** The idea a reader sees for this id: itself, or the idea it was merged into. */
	private shownIdea(id: string, includeHidden: boolean): IdeaRow | null {
		const row = this.ideaRow(id);
		if (row === null) return null;
		const root = row.merged_into === null ? row : this.ideaRow(row.root_id);
		return root !== null && (root.hidden === 0 || includeHidden) ? root : null;
	}

	private commentRow(id: string): CommentRow | null {
		return this.sql.exec<CommentRow>(`SELECT ${COMMENT_COLUMNS} FROM idea_comments WHERE id = ?`, id).toArray()[0] ?? null;
	}

	private commentUnder(ideaId: string, commentId: string): CommentRow | null {
		const root = this.shownIdea(ideaId, true);
		const comment = this.commentRow(commentId);
		return root !== null && comment !== null && comment.root_id === root.id ? comment : null;
	}

	private commentPage(root: IdeaRow, offset: number, device: string | null, includeHidden: boolean): IdeaCommentList {
		const pageSize = IDEA_LIMITS.commentPageSize;
		const visible = includeHidden ? '' : 'AND hidden = 0';
		const rows = this.sql
			.exec<CommentRow>(
				`SELECT ${COMMENT_COLUMNS} FROM idea_comments WHERE root_id = ? ${visible}
				 ORDER BY developer DESC, created_at DESC, id LIMIT ? OFFSET ?`,
				root.id,
				pageSize + 1,
				offset,
			)
			.toArray();
		const total = includeHidden
			? this.sql.exec<{ total: number }>(`SELECT COUNT(*) AS total FROM idea_comments WHERE root_id = ?`, root.id).one().total
			: root.comments;
		return {
			comments: rows.slice(0, pageSize).map((row) => this.toComment(row, device)),
			total,
			nextOffset: nextOffsetAfter(offset, pageSize, rows.length),
		};
	}

	private toComment(row: CommentRow, device: string | null): IdeaComment {
		return {
			id: row.id,
			text: row.body,
			author: row.author,
			developer: row.developer !== 0,
			createdAt: row.created_at,
			mine: device !== null && row.developer === 0 && row.owner === device,
			hidden: row.hidden !== 0,
		};
	}

	private toIdeas(rows: readonly IdeaRow[], device: string | null): Idea[] {
		const liked = new Set<string>();
		if (device !== null && rows.length > 0) {
			const likes = this.sql.exec<{ root_id: string }>(
				`SELECT DISTINCT root_id FROM idea_likes WHERE device = ? AND root_id IN (${marks(rows.length)})`,
				device,
				...rows.map((row) => row.root_id),
			);
			for (const like of likes) liked.add(like.root_id);
		}
		return rows.map((row) => ({
			id: row.id,
			title: row.title,
			details: row.details,
			topic: row.topic as IdeaTopic,
			status: row.status as IdeaStatus,
			author: row.author,
			likes: row.likes,
			comments: row.comments,
			createdAt: row.created_at,
			likedByMe: liked.has(row.root_id),
			mine: device !== null && row.owner === device,
			hidden: row.hidden !== 0,
		}));
	}

	/**
	 * Makes a merged idea its own idea again, taking back the likes and comments
	 * that were given to it and to anything merged into it earlier.
	 */
	private separate(row: IdeaRow): void {
		const formerRoot = row.root_id;
		const family = [row.id];
		for (let index = 0; index < family.length; index += 1) {
			for (const child of this.sql.exec<{ id: string }>(`SELECT id FROM ideas WHERE merged_into = ?`, family[index])) family.push(child.id);
		}
		this.sql.exec(`UPDATE ideas SET merged_into = NULL WHERE id = ?`, row.id);
		for (const member of family) {
			this.sql.exec(`UPDATE ideas SET root_id = ? WHERE id = ?`, row.id, member);
			this.sql.exec(`UPDATE idea_likes SET root_id = ? WHERE idea_id = ?`, row.id, member);
			this.sql.exec(`UPDATE idea_comments SET root_id = ? WHERE idea_id = ?`, row.id, member);
		}
		this.recount(row.id);
		this.recount(formerRoot);
	}

	/**
	 * Counts again what is shown under an idea: one like per browser, one per
	 * network for the ranking, and the comments that are not hidden.
	 */
	private recount(id: string): void {
		this.sql.exec(
			`UPDATE ideas SET
				likes = (SELECT COUNT(DISTINCT device) FROM idea_likes WHERE root_id = ?),
				like_networks = (SELECT COUNT(DISTINCT network) FROM idea_likes WHERE root_id = ?),
				comments = (SELECT COUNT(*) FROM idea_comments WHERE root_id = ? AND hidden = 0)
			 WHERE id = ?`,
			id,
			id,
			id,
			id,
		);
	}

	private comparedWords(): Map<string, IdeaWords> {
		if (this.words !== null) return this.words;
		const words = new Map<string, IdeaWords>();
		const rows = this.sql.exec<Pick<IdeaRow, 'id' | 'title' | 'details'>>(
			`SELECT id, title, details FROM ideas WHERE ${LISTED} ORDER BY created_at DESC LIMIT ?`,
			IDEAS_COMPARED_FOR_LOOKALIKES,
		);
		for (const row of rows) words.set(row.id, ideaWords(row.title, row.details));
		this.words = words;
		return words;
	}

	private pairsKeptApart(): Set<string> {
		if (this.apart !== null) return this.apart;
		const apart = new Set<string>();
		for (const row of this.sql.exec<{ a: string; b: string }>(`SELECT a, b FROM idea_apart`)) apart.add(pairKey(row.a, row.b));
		this.apart = apart;
		return apart;
	}

	private forgetLookalikes(): void {
		this.words = null;
		this.pairs = null;
	}
}

/** More likes wins; on a tie the older idea, so the first to ask keeps the thread. */
function ideaToKeep(a: IdeaRow, b: IdeaRow): IdeaRow {
	if (a.likes !== b.likes) return a.likes > b.likes ? a : b;
	if (a.created_at !== b.created_at) return a.created_at < b.created_at ? a : b;
	return a.id < b.id ? a : b;
}
