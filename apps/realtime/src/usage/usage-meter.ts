import type { UsageToday } from '@drawing-games/protocol';
import { DurableObject } from 'cloudflare:workers';

import { cloudflarePlan, type Env } from '../env';
import { sendAlert, type Alert, type AlertDelivery } from '../load/alerts';
import type { LoadSnapshot } from '../load/load-gauge';
import { liveNumbersUrl } from '../load/links';
import { LoadWatch } from '../load/watch';
import { describeError } from '../room/log';
import { summarizeUsage, USAGE_WINDOW_DAYS } from './estimate';
import { FREE_PLAN_CHECK_EVERY_MS, freePlanAlertsDue, freePlanItems } from './free-plan-alerts';
import { meterSql } from './metered-sql';
import { NO_USAGE, USAGE_COUNT_NAMES, UsageTally, addUsage, isNoUsage, utcDay, type DayUsage, type UsageCounts } from './tally';

export const USAGE_METER_NAME = 'free-plan';
export const USAGE_DAYS_KEPT = 14;
export const REFUSED_WRITES_BEFORE_USED_UP = 2;

const DAY_MS = 24 * 60 * 60 * 1000;
const USAGE_DAY = /^\d{4}-\d{2}-\d{2}$/;

const COLUMN_BY_COUNT: Readonly<Record<keyof UsageCounts, string>> = Object.freeze({
	rowsRead: 'rows_read',
	rowsWritten: 'rows_written',
	doRequests: 'do_requests',
	socketMessages: 'socket_messages',
	workerRequests: 'worker_requests',
	activeMs: 'active_ms',
	matchesStarted: 'matches_started',
	matchesEnded: 'matches_ended',
	matchesFinished: 'matches_finished',
});

const COLUMNS = USAGE_COUNT_NAMES.map((name) => COLUMN_BY_COUNT[name]);

type UsageDayRow = { readonly day: string } & Readonly<Record<string, string | number>>;

export function createUsageSchema(sql: SqlStorage): void {
	sql.exec(`CREATE TABLE IF NOT EXISTS usage_days (
		day TEXT PRIMARY KEY,
		rows_read INTEGER NOT NULL DEFAULT 0,
		rows_written INTEGER NOT NULL DEFAULT 0,
		do_requests INTEGER NOT NULL DEFAULT 0,
		socket_messages INTEGER NOT NULL DEFAULT 0,
		worker_requests INTEGER NOT NULL DEFAULT 0,
		active_ms INTEGER NOT NULL DEFAULT 0,
		matches_started INTEGER NOT NULL DEFAULT 0,
		matches_ended INTEGER NOT NULL DEFAULT 0,
		matches_finished INTEGER NOT NULL DEFAULT 0
	) WITHOUT ROWID`);
}

export function addDayUsage(sql: SqlStorage, { day, counts }: DayUsage): void {
	sql.exec(
		`INSERT INTO usage_days (day, ${COLUMNS.join(', ')}) VALUES (?, ${COLUMNS.map(() => '?').join(', ')})
		 ON CONFLICT (day) DO UPDATE SET ${COLUMNS.map((column) => `${column} = ${column} + excluded.${column}`).join(', ')}`,
		day,
		...USAGE_COUNT_NAMES.map((name) => counts[name]),
	);
}

export function readUsageDays(sql: SqlStorage, firstDay: string, lastDay: string): DayUsage[] {
	return sql
		.exec<UsageDayRow>(`SELECT day, ${COLUMNS.join(', ')} FROM usage_days WHERE day >= ? AND day <= ? ORDER BY day`, firstDay, lastDay)
		.toArray()
		.map((row) => ({ day: row.day, counts: countsOfRow(row) }));
}

export function sanitizeUsageReport(report: unknown): DayUsage[] {
	if (!Array.isArray(report)) return [];
	return (report as unknown[]).flatMap((entry) => {
		if (typeof entry !== 'object' || entry === null) return [];
		const { day, counts } = entry as { readonly day?: unknown; readonly counts?: unknown };
		if (typeof day !== 'string' || !USAGE_DAY.test(day)) return [];
		return [{ day, counts: sanitizeCounts(counts) }];
	});
}

export function mergeUsageDays(days: readonly DayUsage[]): DayUsage[] {
	const byDay = new Map<string, UsageCounts>();
	for (const { day, counts } of days) {
		if (!isNoUsage(counts)) byDay.set(day, addUsage(byDay.get(day) ?? NO_USAGE, counts));
	}
	return [...byDay.entries()].map(([day, counts]) => ({ day, counts }));
}

function sanitizeCounts(counts: unknown): UsageCounts {
	const raw: Readonly<Record<string, unknown>> = typeof counts === 'object' && counts !== null ? (counts as Record<string, unknown>) : {};
	const clean: Record<keyof UsageCounts, number> = { ...NO_USAGE };
	for (const name of USAGE_COUNT_NAMES) {
		const value = raw[name];
		clean[name] = typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
	}
	return clean;
}

function countsOfRow(row: UsageDayRow): UsageCounts {
	const counts: Record<keyof UsageCounts, number> = { ...NO_USAGE };
	for (const name of USAGE_COUNT_NAMES) counts[name] = Number(row[COLUMN_BY_COUNT[name]]);
	return counts;
}

export class UsageMeter extends DurableObject<Env> {
	private readonly usage = new UsageTally(0);
	private readonly sql = meterSql(this.ctx.storage.sql, this.usage);
	/** The test seam for every alert this object sends. */
	private alertSender: (alert: Alert) => Promise<AlertDelivery> = (alert) => sendAlert(this.env, alert);
	private readonly load = new LoadWatch({
		object: 'usage-meter',
		sql: this.sql,
		env: this.env,
		waitUntil: (promise) => this.ctx.waitUntil(promise),
		send: (alert) => this.alertSender(alert),
	});
	private freePlanCheckedAtMs: number | null = null;
	private schemaReady = false;
	private trimmedForDay: string | null = null;
	private unsaved: readonly DayUsage[] = [];
	private refusedWritesInARow = 0;
	private writesRefusedDay: string | null = null;

	async add(report: readonly DayUsage[]): Promise<void> {
		const nowMs = Date.now();
		this.usage.count('doRequest', nowMs);
		this.load.count(nowMs);
		const days = mergeUsageDays([...this.unsaved, ...sanitizeUsageReport(report), ...this.usage.takeReport(nowMs, true)]);
		const today = utcDay(nowMs);
		const trim = this.trimmedForDay !== today;
		try {
			this.prepareSchema();
			this.ctx.storage.transactionSync(() => {
				for (const day of days) addDayUsage(this.sql, day);
				if (trim) this.sql.exec(`DELETE FROM usage_days WHERE day < ?`, utcDay(nowMs - (USAGE_DAYS_KEPT - 1) * DAY_MS));
			});
		} catch (error) {
			this.unsaved = days;
			this.refusedWritesInARow += 1;
			if (this.refusedWritesInARow >= REFUSED_WRITES_BEFORE_USED_UP) this.writesRefusedDay = today;
			console.warn('usage: meter write refused', describeError(error));
			return;
		}
		this.unsaved = [];
		this.refusedWritesInARow = 0;
		this.writesRefusedDay = null;
		if (trim) this.trimmedForDay = today;
		this.alertOnFreePlanCaps(nowMs);
	}

	async today(): Promise<UsageToday> {
		const nowMs = Date.now();
		this.usage.count('doRequest', nowMs);
		this.load.count(nowMs);
		return this.summary(nowMs);
	}

	/** today() for /admin/load: the developer's own checks do not count toward the load gauge. */
	async adminToday(): Promise<UsageToday> {
		const nowMs = Date.now();
		this.usage.count('doRequest', nowMs);
		return this.summary(nowMs);
	}

	/** For /admin/load; not counted by the gauge, but still a billed request, so it counts as usage. */
	async loadSnapshot(): Promise<LoadSnapshot> {
		const nowMs = Date.now();
		this.usage.count('doRequest', nowMs);
		return this.load.snapshot(nowMs);
	}

	private summary(nowMs: number): UsageToday {
		this.prepareSchema();
		const stored = readUsageDays(this.sql, utcDay(nowMs - (USAGE_WINDOW_DAYS - 1) * DAY_MS), utcDay(nowMs));
		const summary = summarizeUsage([...stored, ...this.unsaved, ...this.usage.pending()], nowMs);
		return this.writesRefusedDay === summary.day ? { ...summary, matchesLeft: 0, limitedBy: 'rowsWritten' } : summary;
	}

	/**
	 * On the free plan, alerts once a day per daily cap at half and at 80%.
	 * Reads only today's row, at most once a minute.
	 */
	private alertOnFreePlanCaps(nowMs: number): void {
		if (cloudflarePlan(this.env) !== 'free') return;
		if (
			this.freePlanCheckedAtMs !== null &&
			nowMs >= this.freePlanCheckedAtMs &&
			nowMs - this.freePlanCheckedAtMs < FREE_PLAN_CHECK_EVERY_MS
		) {
			return;
		}
		this.freePlanCheckedAtMs = nowMs;
		try {
			const today = utcDay(nowMs);
			const summary = summarizeUsage([...readUsageDays(this.sql, today, today), ...this.unsaved, ...this.usage.pending()], nowMs);
			for (const { key, alert } of freePlanAlertsDue(
				freePlanItems(summary.used),
				this.load.cooldowns,
				nowMs,
				summary.resetsAtMs,
				liveNumbersUrl(this.env),
			)) {
				this.ctx.waitUntil(this.load.cooldowns.send(key, nowMs, () => this.alertSender(alert)));
			}
		} catch (error) {
			console.warn('usage: free plan check failed', describeError(error));
		}
	}

	private prepareSchema(): void {
		if (this.schemaReady) return;
		createUsageSchema(this.sql);
		this.schemaReady = true;
	}
}
