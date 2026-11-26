export type UsageEvent = 'doRequest' | 'socketMessage' | 'workerRequest';

export interface UsageCounts {
	readonly rowsRead: number;
	readonly rowsWritten: number;
	readonly doRequests: number;
	readonly socketMessages: number;
	readonly workerRequests: number;
	readonly activeMs: number;
	readonly matchesStarted: number;
	readonly matchesEnded: number;
	readonly matchesFinished: number;
}

export interface DayUsage {
	readonly day: string;
	readonly counts: UsageCounts;
}

export interface MeteredCursor {
	readonly rowsRead: number;
	readonly rowsWritten: number;
}

interface TrackedCursor {
	readonly cursor: MeteredCursor;
	readonly day: string | null;
}

export const USAGE_COUNT_NAMES: readonly (keyof UsageCounts)[] = [
	'rowsRead',
	'rowsWritten',
	'doRequests',
	'socketMessages',
	'workerRequests',
	'activeMs',
	'matchesStarted',
	'matchesEnded',
	'matchesFinished',
];

export const NO_USAGE: UsageCounts = Object.freeze({
	rowsRead: 0,
	rowsWritten: 0,
	doRequests: 0,
	socketMessages: 0,
	workerRequests: 0,
	activeMs: 0,
	matchesStarted: 0,
	matchesEnded: 0,
	matchesFinished: 0,
});

export const ACTIVE_GAP_CAP_MS = 1_000;

const COUNT_BY_EVENT: Readonly<Record<UsageEvent, keyof UsageCounts>> = Object.freeze({
	doRequest: 'doRequests',
	socketMessage: 'socketMessages',
	workerRequest: 'workerRequests',
});

export function utcDay(nowMs: number): string {
	return new Date(nowMs).toISOString().slice(0, 10);
}

export function addUsage(a: UsageCounts, b: Partial<UsageCounts>): UsageCounts {
	return {
		rowsRead: a.rowsRead + (b.rowsRead ?? 0),
		rowsWritten: a.rowsWritten + (b.rowsWritten ?? 0),
		doRequests: a.doRequests + (b.doRequests ?? 0),
		socketMessages: a.socketMessages + (b.socketMessages ?? 0),
		workerRequests: a.workerRequests + (b.workerRequests ?? 0),
		activeMs: a.activeMs + (b.activeMs ?? 0),
		matchesStarted: a.matchesStarted + (b.matchesStarted ?? 0),
		matchesEnded: a.matchesEnded + (b.matchesEnded ?? 0),
		matchesFinished: a.matchesFinished + (b.matchesFinished ?? 0),
	};
}

export function isNoUsage(counts: Partial<UsageCounts>): boolean {
	return USAGE_COUNT_NAMES.every((name) => (counts[name] ?? 0) === 0);
}

export class UsageTally {
	private readonly byDay = new Map<string, UsageCounts>();
	private tracked: TrackedCursor[] = [];
	private day: string | null = null;
	private lastActiveAtMs: number | null = null;
	private lastReportAtMs: number | null = null;

	constructor(private readonly reportEveryMs: number) {}

	count(event: UsageEvent, nowMs: number): void {
		const counts: Partial<Record<keyof UsageCounts, number>> = { [COUNT_BY_EVENT[event]]: 1 };
		if (event !== 'workerRequest') {
			const gapMs = this.lastActiveAtMs === null ? ACTIVE_GAP_CAP_MS : Math.max(0, nowMs - this.lastActiveAtMs);
			counts.activeMs = Math.min(gapMs, ACTIVE_GAP_CAP_MS);
			this.lastActiveAtMs = nowMs;
		}
		this.add(counts, nowMs);
	}

	add(extra: Partial<UsageCounts>, nowMs: number, onDay: string = utcDay(nowMs)): void {
		const day = utcDay(nowMs);
		this.settle(day);
		this.day = day;
		this.lastReportAtMs ??= nowMs;
		this.addTo(onDay, extra);
	}

	track(cursor: MeteredCursor): void {
		this.tracked.push({ cursor, day: this.day });
	}

	pending(): readonly DayUsage[] {
		if (this.day !== null) this.settle(this.day);
		return this.report();
	}

	takeReport(nowMs: number, force = false): readonly DayUsage[] {
		this.settle(utcDay(nowMs));
		if (this.byDay.size === 0) return [];
		if (!force && (this.lastReportAtMs === null || nowMs - this.lastReportAtMs < this.reportEveryMs)) return [];
		const report = this.report();
		this.byDay.clear();
		this.lastReportAtMs = nowMs;
		return report;
	}

	private settle(dayOfUntrackedEvents: string): void {
		if (this.tracked.length === 0) return;
		const tracked = this.tracked;
		this.tracked = [];
		for (const { cursor, day } of tracked) {
			this.addTo(day ?? dayOfUntrackedEvents, { rowsRead: cursor.rowsRead, rowsWritten: cursor.rowsWritten });
		}
	}

	private addTo(day: string, extra: Partial<UsageCounts>): void {
		if (isNoUsage(extra)) return;
		this.byDay.set(day, addUsage(this.byDay.get(day) ?? NO_USAGE, extra));
	}

	private report(): readonly DayUsage[] {
		return [...this.byDay.entries()].sort(([left], [right]) => (left < right ? -1 : 1)).map(([day, counts]) => ({ day, counts }));
	}
}
