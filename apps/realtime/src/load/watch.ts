import type { Env } from '../env';
import { describeError } from '../room/log';
import { AlertCooldowns, sendAlert, type Alert, type AlertDelivery } from './alerts';
import {
	ALERTING_LOAD_LEVELS,
	DURABLE_OBJECT_SOFT_LIMIT_PER_SECOND,
	LoadGauge,
	LoadTables,
	loadLevelOf,
	loadLevelRank,
	percentOfSoftLimit,
	type AlertingLoadLevel,
	type LoadSnapshot,
} from './load-gauge';
import { liveNumbersLine, liveNumbersUrl, runbookLine } from './links';
import { GAUGED_OBJECTS_INFO, type GaugedObjectName } from './objects';

/** An alert for a level goes out at most once an hour, and not while a higher level went out within the hour. */
export const LOAD_ALERT_COOLDOWN_MS = 60 * 60 * 1_000;

const LEVEL_TITLES: Readonly<Record<AlertingLoadLevel, string>> = Object.freeze({
	watch: 'Watch',
	'heads-up': 'Heads-up',
	'wake-up': 'Wake up',
	critical: 'Critical',
});

export function loadAlertKey(level: AlertingLoadLevel): string {
	return `load:${level}`;
}

/** Whole numbers with thousands separators, without depending on the runtime's locale data. */
export function formatCount(value: number): string {
	const rounded = Math.round(value);
	return String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * The level that should be announced now, or null while it is calm, cooling
 * down, or waiting a few minutes after a failed send of this level or a
 * higher one.
 */
export function loadAlertDue(level: AlertingLoadLevel | 'calm', cooldowns: AlertCooldowns, nowMs: number): AlertingLoadLevel | null {
	if (level === 'calm') return null;
	for (const candidate of ALERTING_LOAD_LEVELS) {
		if (loadLevelRank(candidate) < loadLevelRank(level)) continue;
		const key = loadAlertKey(candidate);
		const sentAtMs = cooldowns.lastSentMs(key, nowMs);
		if (sentAtMs !== null && nowMs - sentAtMs < LOAD_ALERT_COOLDOWN_MS && nowMs >= sentAtMs) return null;
		if (cooldowns.retryHeldBack(key, nowMs)) return null;
	}
	return level;
}

/**
 * `liveNumbers` is the load page's full address (liveNumbersUrl), so tapping
 * the alert opens it; null falls back to naming the path.
 */
export function loadAlert(object: GaugedObjectName, level: AlertingLoadLevel, perSecond: number, liveNumbers: string | null = null): Alert {
	const { label, nextSteps, runbookSections } = GAUGED_OBJECTS_INFO[object];
	const percent = percentOfSoftLimit(perSecond);
	return {
		level,
		title: `${LEVEL_TITLES[level]}: ${label} at ${percent}% of its limit`,
		body: [
			`${label} is handling about ${formatCount(perSecond)} requests a second, ${percent}% of the ${formatCount(DURABLE_OBJECT_SOFT_LIMIT_PER_SECOND)} a second where Cloudflare starts refusing requests with "overloaded" errors.`,
			`Next step: ${nextSteps[level]}`,
			runbookLine(runbookSections[level]),
			liveNumbersLine(liveNumbers),
		].join('\n'),
		...(liveNumbers === null ? {} : { click: liveNumbers }),
	};
}

export interface LoadWatchOptions {
	readonly object: GaugedObjectName;
	/** The object's storage. Pass the metered one, so the gauge's own rows count as usage. */
	readonly sql: SqlStorage | null;
	readonly env: Pick<Env, 'ALERT_WEBHOOK_URL' | 'ALLOWED_ORIGINS'>;
	/** The object's ctx.waitUntil, so a slow webhook never holds up the request. */
	readonly waitUntil: (promise: Promise<unknown>) => void;
	/** The test seam: replaces the webhook call. */
	readonly send?: (alert: Alert) => Promise<AlertDelivery>;
}

/**
 * The load gauge, its stored hours and its alerts for one Durable Object.
 * Construct it as a field of the object, so its tables are created when the
 * object starts; call count() where each handled request starts and
 * snapshot() from the admin RPC, which must not count.
 */
export class LoadWatch {
	readonly gauge: LoadGauge;
	/** Shared with the object's other alerts, under their own keys. */
	readonly cooldowns: AlertCooldowns;
	private readonly send: (alert: Alert) => Promise<AlertDelivery>;

	constructor(private readonly options: LoadWatchOptions) {
		const tables = new LoadTables(options.sql);
		this.gauge = new LoadGauge(tables);
		this.cooldowns = new AlertCooldowns(tables);
		this.send = options.send ?? ((alert) => sendAlert(options.env, alert));
	}

	/** One handled request: counts it, stores a finished hour, and sends an alert when one is due. Never throws. */
	count(nowMs: number = Date.now()): void {
		try {
			this.gauge.count(nowMs);
			this.gauge.persist(nowMs);
			this.checkAlert(nowMs);
		} catch (error) {
			console.warn('load: gauge failed', describeError(error));
		}
	}

	snapshot(nowMs: number = Date.now()): LoadSnapshot {
		return this.gauge.snapshot(nowMs);
	}

	private checkAlert(nowMs: number): void {
		const perSecond = this.gauge.perSecondNow(nowMs);
		const level = loadLevelOf(perSecond);
		const due = loadAlertDue(level, this.cooldowns, nowMs);
		if (due === null) return;
		const alert = loadAlert(this.options.object, due, perSecond, liveNumbersUrl(this.options.env));
		this.options.waitUntil(this.cooldowns.send(loadAlertKey(due), nowMs, () => this.send(alert)));
	}
}
