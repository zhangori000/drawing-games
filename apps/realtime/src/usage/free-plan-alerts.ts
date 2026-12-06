import type { UsageAmounts } from '@drawing-games/protocol';

import type { Alert, AlertCooldowns } from '../load/alerts';
import { liveNumbersLine, runbookLine } from '../load/links';
import { formatCount } from '../load/watch';
import { FREE_PLAN_DAILY_LIMITS } from './estimate';
import { utcDay } from './tally';

/**
 * Free-plan daily caps are the limit that bites first: 500 requests a second
 * would use up a 100,000-request day in 200 seconds. While CLOUDFLARE_PLAN is
 * "free", the meter alerts once a day per cap at half and at 80%, using the
 * same usage estimate as the home page (ADR 0010, ADR 0017).
 */

/** The daily caps watched here, in the order /admin/load lists them. */
export const FREE_PLAN_WATCHED = ['workerRequests', 'doRequests', 'rowsWritten', 'rowsRead'] as const;

export type FreePlanItemName = (typeof FREE_PLAN_WATCHED)[number];

export type FreeCapLevel = 'calm' | 'half' | 'nearly-out';

/** Where each warning starts, as a share of the day's cap. */
export const FREE_CAP_LEVEL_STARTS: Readonly<Record<Exclude<FreeCapLevel, 'calm'>, number>> = Object.freeze({
	half: 0.5,
	'nearly-out': 0.8,
});

/** The meter checks today's usage against the caps at most this often, to keep its own reads small. */
export const FREE_PLAN_CHECK_EVERY_MS = 60_000;

export const FREE_PLAN_LABELS: Readonly<Record<FreePlanItemName, string>> = Object.freeze({
	workerRequests: 'Worker requests',
	doRequests: 'Durable Object requests',
	rowsWritten: 'Rows written',
	rowsRead: 'Rows read',
});

export interface FreePlanItem {
	readonly name: FreePlanItemName;
	readonly label: string;
	readonly used: number;
	readonly cap: number;
	/** One decimal. */
	readonly percent: number;
	readonly level: FreeCapLevel;
}

export function freeCapLevel(used: number, cap: number): FreeCapLevel {
	const share = used / cap;
	if (share >= FREE_CAP_LEVEL_STARTS['nearly-out']) return 'nearly-out';
	return share >= FREE_CAP_LEVEL_STARTS.half ? 'half' : 'calm';
}

export function freePlanItems(used: UsageAmounts): FreePlanItem[] {
	return FREE_PLAN_WATCHED.map((name) => {
		const cap = FREE_PLAN_DAILY_LIMITS[name];
		const amount = Math.max(0, Math.round(used[name]));
		return {
			name,
			label: FREE_PLAN_LABELS[name],
			used: amount,
			cap,
			percent: Math.round((amount / cap) * 1_000) / 10,
			level: freeCapLevel(amount, cap),
		};
	});
}

export function freePlanAlertKey(name: FreePlanItemName, level: Exclude<FreeCapLevel, 'calm'>): string {
	return `free:${name}:${level}`;
}

export interface DueAlert {
	readonly key: string;
	readonly alert: Alert;
}

function sentToday(cooldowns: AlertCooldowns, key: string, nowMs: number): boolean {
	const sentAtMs = cooldowns.lastSentMs(key, nowMs);
	return sentAtMs !== null && utcDay(sentAtMs) === utcDay(nowMs);
}

function hoursUntil(resetsAtMs: number, nowMs: number): string {
	const hours = Math.max(0, (resetsAtMs - nowMs) / (60 * 60 * 1_000));
	return hours < 1 ? 'under an hour' : `about ${Math.round(hours)} h`;
}

/**
 * The alerts due now: one per cap per level per UTC day. A cap that jumps
 * straight past 80% gets only the 80% alert. After a failed send the alert is
 * tried again five minutes later, not the next day.
 */
export function freePlanAlertsDue(
	items: readonly FreePlanItem[],
	cooldowns: AlertCooldowns,
	nowMs: number,
	resetsAtMs: number,
	liveNumbers: string | null = null,
): DueAlert[] {
	const due: DueAlert[] = [];
	for (const item of items) {
		if (item.level === 'calm') continue;
		const key = freePlanAlertKey(item.name, item.level);
		if (sentToday(cooldowns, key, nowMs) || cooldowns.retryHeldBack(key, nowMs)) continue;
		if (item.level === 'half' && sentToday(cooldowns, freePlanAlertKey(item.name, 'nearly-out'), nowMs)) continue;
		const nearlyOut = item.level === 'nearly-out';
		due.push({
			key,
			alert: {
				level: nearlyOut ? 'wake-up' : 'heads-up',
				title: `Free plan: ${item.label.toLowerCase()} at ${item.percent}% of today's cap`,
				body: [
					`Today (UTC) the site has used ${formatCount(item.used)} of the free plan's ${formatCount(item.cap)} ${item.label.toLowerCase()} a day. When a cap runs out, Cloudflare refuses that work until midnight UTC (in ${hoursUntil(resetsAtMs, nowMs)}), which stops games for the rest of the day.`,
					'Next step: move to the Workers paid plan ($5 a month) and set CLOUDFLARE_PLAN to "paid" in apps/realtime/wrangler.jsonc, then deploy.',
					runbookLine('step 1'),
					liveNumbersLine(liveNumbers),
				].join('\n'),
				...(liveNumbers === null ? {} : { click: liveNumbers }),
			},
		});
	}
	return due;
}
