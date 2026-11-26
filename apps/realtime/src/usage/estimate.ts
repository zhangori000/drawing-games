import { USAGE_LIMIT_NAMES, type UsageAmounts, type UsageLimitName, type UsageToday } from '@drawing-games/protocol';

import { NO_USAGE, USAGE_COUNT_NAMES, addUsage, utcDay, type DayUsage, type UsageCounts } from './tally';

export const FREE_PLAN_DAILY_LIMITS: UsageAmounts = Object.freeze({
	rowsWritten: 100_000,
	rowsRead: 5_000_000,
	doRequests: 100_000,
	workerRequests: 100_000,
	gbSeconds: 13_000,
});

export const SOCKET_MESSAGES_PER_FREE_REQUEST = 1;

export const GB_PER_ACTIVE_OBJECT = 0.128;

export const FALLBACK_MATCH_USAGE: UsageCounts = Object.freeze({
	rowsWritten: 4_500,
	rowsRead: 50_000,
	doRequests: 250,
	socketMessages: 12_100,
	workerRequests: 150,
	activeMs: 750_000,
	matchesStarted: 1,
	matchesEnded: 1,
	matchesFinished: 1,
});

export const FALLBACK_WEIGHT = 3;

export const PER_MATCH_FLOOR_OF_FALLBACK = 0.5;

export const LIVE_MATCHES_RESERVE_AT_MOST = 0.5;

export const USAGE_WINDOW_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

export function summarizeUsage(
	days: readonly DayUsage[],
	nowMs: number,
	socketMessagesPerRequest: number = SOCKET_MESSAGES_PER_FREE_REQUEST,
): UsageToday {
	const today = utcDay(nowMs);
	const firstDay = utcDay(nowMs - (USAGE_WINDOW_DAYS - 1) * DAY_MS);
	let todayCounts = NO_USAGE;
	let windowCounts = NO_USAGE;
	for (const { day, counts } of days) {
		if (day < firstDay || day > today) continue;
		windowCounts = addUsage(windowCounts, counts);
		if (day === today) todayCounts = addUsage(todayCounts, counts);
	}

	const used = amounts(todayCounts, socketMessagesPerRequest);
	const matchesMeasured = windowCounts.matchesFinished;
	const prior = scaleUsage(FALLBACK_MATCH_USAGE, (count) => count * FALLBACK_WEIGHT);
	const blended = scaleUsage(addUsage(windowCounts, prior), (count) => count / (matchesMeasured + FALLBACK_WEIGHT));
	const floor = scaleUsage(FALLBACK_MATCH_USAGE, (count) => count * PER_MATCH_FLOOR_OF_FALLBACK);
	const perMatch = atLeast(amounts(blended, socketMessagesPerRequest), amounts(floor, socketMessagesPerRequest));
	const liveMatches = Math.max(0, todayCounts.matchesStarted - todayCounts.matchesEnded);
	let matchesLeft = Number.POSITIVE_INFINITY;
	let limitedBy: UsageLimitName = USAGE_LIMIT_NAMES[0];
	for (const name of USAGE_LIMIT_NAMES) {
		const remaining = Math.max(0, FREE_PLAN_DAILY_LIMITS[name] - used[name]);
		const reserved = Math.min(liveMatches * perMatch[name], remaining * LIVE_MATCHES_RESERVE_AT_MOST);
		const left = Math.floor((remaining - reserved) / perMatch[name]);
		if (left < matchesLeft) {
			matchesLeft = left;
			limitedBy = name;
		}
	}

	return {
		day: today,
		resetsAtMs: (Math.floor(nowMs / DAY_MS) + 1) * DAY_MS,
		matchesLeft,
		limitedBy,
		matchesToday: todayCounts.matchesStarted,
		matchesMeasured,
		socketMessages: todayCounts.socketMessages,
		socketMessagesPerRequest,
		used,
		limits: { ...FREE_PLAN_DAILY_LIMITS },
		perMatch,
	};
}

function amounts(counts: UsageCounts, socketMessagesPerRequest: number): UsageAmounts {
	return {
		rowsWritten: counts.rowsWritten,
		rowsRead: counts.rowsRead,
		doRequests: counts.doRequests + Math.ceil(counts.socketMessages / socketMessagesPerRequest),
		workerRequests: counts.workerRequests,
		gbSeconds: (counts.activeMs / 1000) * GB_PER_ACTIVE_OBJECT,
	};
}

function atLeast(amount: UsageAmounts, floor: UsageAmounts): UsageAmounts {
	return {
		rowsWritten: Math.max(amount.rowsWritten, floor.rowsWritten),
		rowsRead: Math.max(amount.rowsRead, floor.rowsRead),
		doRequests: Math.max(amount.doRequests, floor.doRequests),
		workerRequests: Math.max(amount.workerRequests, floor.workerRequests),
		gbSeconds: Math.max(amount.gbSeconds, floor.gbSeconds),
	};
}

function scaleUsage(counts: UsageCounts, scale: (count: number) => number): UsageCounts {
	const scaled: Record<keyof UsageCounts, number> = { ...NO_USAGE };
	for (const name of USAGE_COUNT_NAMES) scaled[name] = scale(counts[name]);
	return scaled;
}
