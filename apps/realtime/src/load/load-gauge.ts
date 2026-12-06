import { describeError } from '../room/log';

/**
 * How busy one Durable Object is, against Cloudflare's soft limit (ADR 0017).
 *
 * Every Durable Object runs on one thread. Cloudflare's limits page gives each
 * one "a soft limit of 1,000 requests per second"; past it, requests queue and
 * then fail with "Durable Object is overloaded" errors. The gauge counts the
 * requests an object handles, per second, so the owner hears about it long
 * before that.
 *
 * Counting is in memory: a ring of per-second counters covering the last
 * hour. Storage gets one row per hour that had traffic, written when the hour
 * ends, so history survives a restart without spending the free plan's
 * 100,000 rows written a day. One more write is allowed when the hour's
 * busiest second first reaches a new level (at most four an hour, and only
 * under real load), so a burst is kept even if the object is shut down
 * before its hour ends. A quiet hour cut short by a shutdown is not kept.
 */

const SECOND_MS = 1_000;
const HOUR_MS = 60 * 60 * SECOND_MS;
const DAY_MS = 24 * HOUR_MS;

/** Cloudflare's documented soft limit for one Durable Object, in requests a second. */
export const DURABLE_OBJECT_SOFT_LIMIT_PER_SECOND = 1_000;

/** From quiet to nearly refusing. Each level starts at a share of the soft limit (LOAD_LEVEL_STARTS). */
export const LOAD_LEVELS = ['calm', 'watch', 'heads-up', 'wake-up', 'critical'] as const;

export type LoadLevel = (typeof LOAD_LEVELS)[number];

export type AlertingLoadLevel = Exclude<LoadLevel, 'calm'>;

export const ALERTING_LOAD_LEVELS: readonly AlertingLoadLevel[] = ['watch', 'heads-up', 'wake-up', 'critical'];

/**
 * Where each level starts, as a share of the soft limit, judged on the
 * 10-second average:
 * - watch (10%, 100 a second): busier than this site has ever been; nothing to do yet.
 * - heads-up (25%, 250): turn on the list cache.
 * - wake-up (50%, 500): the owner wants to be woken to start the migration.
 * - critical (80%, 800): shed writes now; overload errors are close.
 */
export const LOAD_LEVEL_STARTS: Readonly<Record<AlertingLoadLevel, number>> = Object.freeze({
	watch: 0.1,
	'heads-up': 0.25,
	'wake-up': 0.5,
	critical: 0.8,
});

/** perSecondNow averages this many seconds, the current one included, so one busy second does not raise the level. */
export const LOAD_AVERAGE_SECONDS = 10;

/** The ring buffer covers the last hour, one counter a second. */
export const LOAD_SECONDS_KEPT = 3_600;

/** peakSecondLastMinute looks back this far. */
export const LOAD_PEAK_MINUTE_SECONDS = 60;

/** Stored hours are deleted after this many days. */
export const LOAD_HOURS_KEPT_DAYS = 14;

/** A snapshot lists hours from today and the 6 days before it, enough for a 7-day strip. */
export const LOAD_RECENT_DAYS = 7;

/** After storage refuses a write, the gauge waits this long before trying again instead of failing every request. */
export const LOAD_SAVE_RETRY_MS = 60_000;

/**
 * Hours stored by one INSERT. Each row binds three values, and Cloudflare
 * allows 100 bound parameters per query, so a backlog after a long refusal
 * goes in batches (the rest on the next request) instead of failing forever.
 */
export const LOAD_ROWS_PER_WRITE = 30;

export interface LoadHour {
	readonly hourStartMs: number;
	/** The busiest single second of the hour. */
	readonly peakPerSecond: number;
	readonly requests: number;
}

export interface LoadSnapshot {
	/** Requests a second, averaged over the last 10 seconds. */
	readonly perSecondNow: number;
	readonly peakSecondLastMinute: number;
	readonly peakSecondLastHour: number;
	/** The busiest second since midnight UTC. */
	readonly peakToday: number;
	/** Hours with traffic since midnight UTC 6 days ago, oldest first, the current hour included. */
	readonly recentHours: readonly LoadHour[];
}

export function loadLevelOf(perSecond: number): LoadLevel {
	const share = perSecond / DURABLE_OBJECT_SOFT_LIMIT_PER_SECOND;
	let level: LoadLevel = 'calm';
	for (const candidate of ALERTING_LOAD_LEVELS) if (share >= LOAD_LEVEL_STARTS[candidate]) level = candidate;
	return level;
}

export function loadLevelRank(level: LoadLevel): number {
	return LOAD_LEVELS.indexOf(level);
}

/** A share of the soft limit, as a percentage with one decimal. */
export function percentOfSoftLimit(perSecond: number): number {
	return Math.round((perSecond / DURABLE_OBJECT_SOFT_LIMIT_PER_SECOND) * 1_000) / 10;
}

export function utcMidnight(nowMs: number): number {
	return Math.floor(nowMs / DAY_MS) * DAY_MS;
}

export function createLoadSchema(sql: SqlStorage): void {
	sql.exec(`CREATE TABLE IF NOT EXISTS load_hours (
		hour_start_ms INTEGER PRIMARY KEY,
		peak_per_second INTEGER NOT NULL,
		requests INTEGER NOT NULL
	) WITHOUT ROWID`);
	sql.exec(`CREATE TABLE IF NOT EXISTS alert_cooldowns (
		alert_key TEXT PRIMARY KEY,
		sent_at_ms INTEGER NOT NULL
	) WITHOUT ROWID`);
}

/**
 * The gauge's two tables in one object's storage. They are new tables, so
 * creating them never touches the object's existing rows. Creation is tried
 * when the object starts and again before each use, because storage that has
 * used up its daily writes refuses even this; the gauge then stays in memory.
 */
export class LoadTables {
	private created = false;

	constructor(readonly sql: SqlStorage | null) {
		this.ready();
	}

	ready(): boolean {
		if (this.created) return true;
		if (this.sql === null) return false;
		try {
			createLoadSchema(this.sql);
			this.created = true;
		} catch (error) {
			console.warn('load: could not create the load tables', describeError(error));
		}
		return this.created;
	}
}

interface OpenHour {
	readonly hour: number;
	requests: number;
	peak: number;
	/** Requests of this hour already in storage, from a level checkpoint. */
	savedRequests: number;
	savedLevel: LoadLevel;
}

type HourRow = { hour_start_ms: number; peak_per_second: number; requests: number };

function addHour(hours: Map<number, LoadHour>, { hourStartMs, peakPerSecond, requests }: LoadHour): void {
	const known = hours.get(hourStartMs);
	hours.set(hourStartMs, {
		hourStartMs,
		peakPerSecond: Math.max(known?.peakPerSecond ?? 0, peakPerSecond),
		requests: (known?.requests ?? 0) + requests,
	});
}

export class LoadGauge {
	private readonly counts = new Uint32Array(LOAD_SECONDS_KEPT);
	private readonly seconds = new Float64Array(LOAD_SECONDS_KEPT).fill(-1);
	private open: OpenHour | null = null;
	/** Hours that ended and are not stored yet. Their requests are what storage does not have yet. */
	private finished: LoadHour[] = [];
	/** Stored totals per hour, read once per object lifetime. */
	private history: Map<number, LoadHour> | null = null;
	private retryAtMs = 0;
	private trimmedForDay: number | null = null;

	constructor(private readonly tables: LoadTables = new LoadTables(null)) {}

	/** One handled request. Memory only; call persist() to store finished hours. */
	count(nowMs: number): void {
		const second = Math.floor(nowMs / SECOND_MS);
		const hour = Math.floor(nowMs / HOUR_MS);
		if (this.open !== null && this.open.hour !== hour) this.finishOpenHour();
		this.open ??= { hour, requests: 0, peak: 0, savedRequests: 0, savedLevel: 'calm' };
		const slot = second % LOAD_SECONDS_KEPT;
		if (this.seconds[slot] !== second) {
			this.seconds[slot] = second;
			this.counts[slot] = 0;
		}
		const inThisSecond = (this.counts[slot] ?? 0) + 1;
		this.counts[slot] = inThisSecond;
		this.open.requests += 1;
		if (inThisSecond > this.open.peak) this.open.peak = inThisSecond;
	}

	/** Requests a second over the last LOAD_AVERAGE_SECONDS seconds, the current one included. */
	perSecondNow(nowMs: number): number {
		return Math.round((this.sumOfLast(LOAD_AVERAGE_SECONDS, nowMs) / LOAD_AVERAGE_SECONDS) * 10) / 10;
	}

	/**
	 * Stores what is due: hours that ended, and the current hour when its
	 * busiest second has just reached a new level. Cheap when nothing is due.
	 * Stores at most LOAD_ROWS_PER_WRITE hours a call, oldest first. Never
	 * throws: a refused write is kept in memory and tried again after
	 * LOAD_SAVE_RETRY_MS.
	 */
	persist(nowMs: number): void {
		const sql = this.tables.sql;
		if (sql === null || nowMs < this.retryAtMs) return;
		const open = this.open;
		const checkpoint =
			open !== null && open.requests > open.savedRequests && loadLevelRank(loadLevelOf(open.peak)) > loadLevelRank(open.savedLevel)
				? { hourStartMs: open.hour * HOUR_MS, peakPerSecond: open.peak, requests: open.requests - open.savedRequests }
				: null;
		if (this.finished.length === 0 && checkpoint === null) return;

		// Hours past the kept window would only be deleted again.
		const oldestKeptMs = this.oldestKeptMs(nowMs);
		this.finished = this.finished.filter((hour) => hour.hourStartMs >= oldestKeptMs);
		const due = new Map<number, LoadHour>();
		for (const hour of this.finished) addHour(due, hour);
		if (checkpoint !== null) addHour(due, checkpoint);
		if (due.size === 0) return;
		const rows = [...due.values()].sort((left, right) => left.hourStartMs - right.hourStartMs).slice(0, LOAD_ROWS_PER_WRITE);
		try {
			if (!this.tables.ready()) throw new Error('the load tables are not there');
			const history = this.loadHistory(nowMs);
			sql.exec(
				`INSERT INTO load_hours (hour_start_ms, peak_per_second, requests) VALUES ${rows.map(() => '(?, ?, ?)').join(', ')}
				 ON CONFLICT (hour_start_ms) DO UPDATE SET
					peak_per_second = MAX(peak_per_second, excluded.peak_per_second),
					requests = requests + excluded.requests`,
				...rows.flatMap((row) => [row.hourStartMs, row.peakPerSecond, row.requests]),
			);
			for (const row of rows) addHour(history, row);
		} catch (error) {
			this.retryAtMs = nowMs + LOAD_SAVE_RETRY_MS;
			console.warn('load: could not store load hours', describeError(error));
			return;
		}
		const written = new Set(rows.map((row) => row.hourStartMs));
		this.finished = this.finished.filter((hour) => !written.has(hour.hourStartMs));
		if (open !== null && checkpoint !== null && written.has(checkpoint.hourStartMs)) {
			open.savedRequests = open.requests;
			open.savedLevel = loadLevelOf(open.peak);
		}
		this.trimOncePerDay(nowMs);
	}

	snapshot(nowMs: number): LoadSnapshot {
		const nowSecond = Math.floor(nowMs / SECOND_MS);
		let peakSecondLastMinute = 0;
		let peakSecondLastHour = 0;
		for (let back = 0; back < LOAD_SECONDS_KEPT; back += 1) {
			const count = this.countAt(nowSecond - back);
			if (count > peakSecondLastHour) peakSecondLastHour = count;
			if (back < LOAD_PEAK_MINUTE_SECONDS && count > peakSecondLastMinute) peakSecondLastMinute = count;
		}

		const today = utcMidnight(nowMs);
		const firstHourStartMs = today - (LOAD_RECENT_DAYS - 1) * DAY_MS;
		const hours = new Map<number, LoadHour>();
		for (const hour of this.storedHours(nowMs).values()) addHour(hours, hour);
		for (const hour of this.finished) addHour(hours, hour);
		const open = this.open;
		if (open !== null && open.requests > 0) {
			addHour(hours, { hourStartMs: open.hour * HOUR_MS, peakPerSecond: open.peak, requests: open.requests - open.savedRequests });
		}
		const recentHours = [...hours.values()]
			.filter((hour) => hour.hourStartMs >= firstHourStartMs && hour.requests > 0)
			.sort((left, right) => left.hourStartMs - right.hourStartMs);
		const peakToday = recentHours.reduce((peak, hour) => (hour.hourStartMs >= today ? Math.max(peak, hour.peakPerSecond) : peak), 0);

		return { perSecondNow: this.perSecondNow(nowMs), peakSecondLastMinute, peakSecondLastHour, peakToday, recentHours };
	}

	private finishOpenHour(): void {
		const open = this.open;
		this.open = null;
		if (open === null || open.requests <= open.savedRequests) return;
		this.finished.push({ hourStartMs: open.hour * HOUR_MS, peakPerSecond: open.peak, requests: open.requests - open.savedRequests });
	}

	private countAt(second: number): number {
		const slot = ((second % LOAD_SECONDS_KEPT) + LOAD_SECONDS_KEPT) % LOAD_SECONDS_KEPT;
		return this.seconds[slot] === second ? (this.counts[slot] ?? 0) : 0;
	}

	private sumOfLast(seconds: number, nowMs: number): number {
		const nowSecond = Math.floor(nowMs / SECOND_MS);
		let sum = 0;
		for (let back = 0; back < seconds; back += 1) sum += this.countAt(nowSecond - back);
		return sum;
	}

	/** Stored hours, or none when storage cannot be read right now (then it is read again next time). */
	private storedHours(nowMs: number): Map<number, LoadHour> {
		if (this.history !== null || this.tables.sql === null) return this.history ?? new Map();
		try {
			if (!this.tables.ready()) return new Map();
			return this.loadHistory(nowMs);
		} catch (error) {
			console.warn('load: could not read load hours', describeError(error));
			return new Map();
		}
	}

	private loadHistory(nowMs: number): Map<number, LoadHour> {
		if (this.history !== null) return this.history;
		const sql = this.tables.sql;
		const history = new Map<number, LoadHour>();
		if (sql !== null) {
			const rows = sql
				.exec<HourRow>(`SELECT hour_start_ms, peak_per_second, requests FROM load_hours WHERE hour_start_ms >= ?`, this.oldestKeptMs(nowMs))
				.toArray();
			for (const row of rows) {
				addHour(history, {
					hourStartMs: Number(row.hour_start_ms),
					peakPerSecond: Number(row.peak_per_second),
					requests: Number(row.requests),
				});
			}
		}
		this.history = history;
		return history;
	}

	private trimOncePerDay(nowMs: number): void {
		const today = utcMidnight(nowMs);
		if (this.trimmedForDay === today || this.tables.sql === null) return;
		const oldestKeptMs = this.oldestKeptMs(nowMs);
		try {
			this.tables.sql.exec(`DELETE FROM load_hours WHERE hour_start_ms < ?`, oldestKeptMs);
		} catch (error) {
			console.warn('load: could not delete old load hours', describeError(error));
			return;
		}
		this.trimmedForDay = today;
		if (this.history !== null)
			for (const hourStartMs of [...this.history.keys()]) if (hourStartMs < oldestKeptMs) this.history.delete(hourStartMs);
	}

	private oldestKeptMs(nowMs: number): number {
		return Math.floor(nowMs / HOUR_MS) * HOUR_MS - LOAD_HOURS_KEPT_DAYS * DAY_MS;
	}
}
