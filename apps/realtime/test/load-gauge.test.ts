import { env, evictDurableObject, runInDurableObject } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	DURABLE_OBJECT_SOFT_LIMIT_PER_SECOND,
	LOAD_HOURS_KEPT_DAYS,
	LOAD_LEVEL_STARTS,
	LOAD_ROWS_PER_WRITE,
	LOAD_SAVE_RETRY_MS,
	LoadGauge,
	LoadTables,
	createLoadSchema,
	loadLevelOf,
	percentOfSoftLimit,
} from '../src/load/load-gauge';
import { meterSql } from '../src/usage/metered-sql';
import { NO_USAGE, UsageTally, addUsage, utcDay } from '../src/usage/tally';
import { createUsageSchema, readUsageDays, type UsageMeter } from '../src/usage/usage-meter';

const SECOND_MS = 1_000;
const HOUR_MS = 60 * 60 * SECOND_MS;
const DAY_MS = 24 * HOUR_MS;

/** Ten in the morning UTC, on a far-future day of its own for each test. */
function morning(testNumber: number): number {
	return Date.UTC(2160, 0, 1, 10) + testNumber * 40 * DAY_MS;
}

function countMany(gauge: LoadGauge, times: number, atMs: number): void {
	for (let index = 0; index < times; index += 1) gauge.count(atMs);
}

function storedHours(sql: SqlStorage): { hour_start_ms: number; peak_per_second: number; requests: number }[] {
	return sql
		.exec<{ hour_start_ms: number; peak_per_second: number; requests: number }>(
			`SELECT hour_start_ms, peak_per_second, requests FROM load_hours ORDER BY hour_start_ms`,
		)
		.toArray();
}

function rowsWritten(tally: UsageTally): number {
	return tally.pending().reduce((sum, { counts }) => addUsage(sum, counts), NO_USAGE).rowsWritten;
}

function storage(name: string) {
	return env.USAGE.getByName(name);
}

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('load levels', () => {
	it('starts each level at its share of the 1,000-a-second soft limit', () => {
		expect(DURABLE_OBJECT_SOFT_LIMIT_PER_SECOND).toBe(1_000);
		expect(LOAD_LEVEL_STARTS).toEqual({ watch: 0.1, 'heads-up': 0.25, 'wake-up': 0.5, critical: 0.8 });
		const levels = [0, 50, 99.9, 100, 249.9, 250, 499.9, 500, 799.9, 800, 1_000, 5_000].map(loadLevelOf);
		expect(levels).toEqual([
			'calm',
			'calm',
			'calm',
			'watch',
			'watch',
			'heads-up',
			'heads-up',
			'wake-up',
			'wake-up',
			'critical',
			'critical',
			'critical',
		]);
	});

	it('gives the share of the soft limit as a percentage with one decimal', () => {
		expect(percentOfSoftLimit(0)).toBe(0);
		expect(percentOfSoftLimit(12)).toBe(1.2);
		expect(percentOfSoftLimit(3.4)).toBe(0.3);
		expect(percentOfSoftLimit(500)).toBe(50);
		expect(percentOfSoftLimit(1_250)).toBe(125);
	});
});

describe('LoadGauge in memory', () => {
	it('averages the last ten seconds, the current one included', () => {
		const gauge = new LoadGauge();
		const start = morning(1) + 30 * 60 * SECOND_MS;
		countMany(gauge, 50, start - 10 * SECOND_MS);
		for (let back = 9; back >= 0; back -= 1) countMany(gauge, 20, start - back * SECOND_MS);

		expect(gauge.perSecondNow(start)).toBe(20);
		expect(gauge.snapshot(start).perSecondNow).toBe(20);
		countMany(gauge, 5, start + 500);
		expect(gauge.perSecondNow(start + 500)).toBe(20.5);
		expect(gauge.perSecondNow(start + 10 * SECOND_MS)).toBe(0);
		expect(gauge.perSecondNow(start + 9 * SECOND_MS)).toBe(2.5);
	});

	it('finds the busiest second of the last minute and of the last hour', () => {
		const gauge = new LoadGauge();
		const start = morning(2);
		countMany(gauge, 40, start);
		countMany(gauge, 7, start + 61 * SECOND_MS);

		const later = gauge.snapshot(start + 61 * SECOND_MS);
		expect(later.peakSecondLastMinute).toBe(7);
		expect(later.peakSecondLastHour).toBe(40);

		const anHourOn = gauge.snapshot(start + 3_600 * SECOND_MS);
		expect(anHourOn.peakSecondLastHour).toBe(7);
		expect(anHourOn.peakSecondLastMinute).toBe(0);
	});

	it('reuses a second of the ring an hour later without adding to its old count', () => {
		const gauge = new LoadGauge();
		const start = morning(3);
		countMany(gauge, 30, start);
		countMany(gauge, 2, start + 3_600 * SECOND_MS);

		const snapshot = gauge.snapshot(start + 3_600 * SECOND_MS);
		expect(snapshot.peakSecondLastHour).toBe(2);
		expect(snapshot.perSecondNow).toBe(0.2);
	});

	it('lists hours with traffic for today and the six days before, and takes the peak of today only', () => {
		const gauge = new LoadGauge();
		const today = morning(4);
		countMany(gauge, 9, today - 7 * DAY_MS);
		countMany(gauge, 6, today - DAY_MS);
		countMany(gauge, 3, today - HOUR_MS);
		countMany(gauge, 1, today - HOUR_MS + SECOND_MS);
		countMany(gauge, 2, today);

		const snapshot = gauge.snapshot(today);
		expect(snapshot.recentHours).toEqual([
			{ hourStartMs: today - DAY_MS, peakPerSecond: 6, requests: 6 },
			{ hourStartMs: today - HOUR_MS, peakPerSecond: 3, requests: 4 },
			{ hourStartMs: today, peakPerSecond: 2, requests: 2 },
		]);
		expect(snapshot.peakToday).toBe(3);
		expect(gauge.snapshot(today + 15 * HOUR_MS).peakToday).toBe(0);
	});
});

describe('LoadGauge storage', () => {
	it('writes nothing while a calm hour is open, then one row when the hour ends', async () => {
		await runInDurableObject(storage('load-gauge-rollover'), (_meter, state) => {
			const hour = morning(5);
			const tally = new UsageTally(0);
			tally.add({}, hour);
			const sql = meterSql(state.storage.sql, tally);
			const gauge = new LoadGauge(new LoadTables(sql));
			const before = rowsWritten(tally);

			countMany(gauge, 3, hour + 5 * SECOND_MS);
			countMany(gauge, 5, hour + 20 * 60 * SECOND_MS);
			gauge.persist(hour + 20 * 60 * SECOND_MS);
			expect(storedHours(state.storage.sql)).toEqual([]);
			expect(rowsWritten(tally)).toBe(before);

			gauge.count(hour + HOUR_MS + SECOND_MS);
			gauge.persist(hour + HOUR_MS + SECOND_MS);
			expect(storedHours(state.storage.sql)).toEqual([{ hour_start_ms: hour, peak_per_second: 5, requests: 8 }]);
			expect(rowsWritten(tally) - before).toBe(1);

			gauge.persist(hour + HOUR_MS + 2 * SECOND_MS);
			expect(rowsWritten(tally) - before).toBe(1);
		});
	});

	it('keeps stored hours through an eviction', async () => {
		const stub = storage('load-gauge-eviction');
		const hour = morning(6);
		vi.useFakeTimers({ toFake: ['Date'], now: hour + 5 * 60 * SECOND_MS });
		for (let call = 0; call < 3; call += 1) await stub.today();
		vi.setSystemTime(hour + HOUR_MS + 60 * SECOND_MS);
		await stub.today();

		await evictDurableObject(stub);
		const snapshot = await stub.loadSnapshot();
		expect(snapshot.recentHours).toEqual([{ hourStartMs: hour, peakPerSecond: 3, requests: 3 }]);
		expect(snapshot.perSecondNow).toBe(0);
	});

	it('does not count its own admin snapshots', async () => {
		const stub = storage('load-gauge-admin-calls');
		vi.useFakeTimers({ toFake: ['Date'], now: morning(7) });
		await stub.today();
		for (let call = 0; call < 5; call += 1) await stub.loadSnapshot();
		await stub.adminToday();

		const snapshot = await stub.loadSnapshot();
		expect(snapshot.recentHours).toEqual([{ hourStartMs: morning(7), peakPerSecond: 1, requests: 1 }]);

		// Not load, but still billed: each admin call counts toward the free plan estimate.
		const requestsInTally = await runInDurableObject(stub, (meter: UsageMeter) =>
			meter['usage'].pending().reduce((sum, { counts }) => sum + counts.doRequests, 0),
		);
		expect(requestsInTally).toBe(1 + 5 + 1 + 1);
	});

	it('stores an hour at once when its busiest second reaches a new level, and adds only what is new later', async () => {
		await runInDurableObject(storage('load-gauge-checkpoint'), (_meter, state) => {
			const hour = morning(8);
			const first = new LoadGauge(new LoadTables(state.storage.sql));
			countMany(first, 99, hour);
			first.persist(hour);
			expect(storedHours(state.storage.sql)).toEqual([]);

			first.count(hour);
			first.persist(hour);
			expect(storedHours(state.storage.sql)).toEqual([{ hour_start_ms: hour, peak_per_second: 100, requests: 100 }]);

			countMany(first, 20, hour + SECOND_MS);
			first.persist(hour + SECOND_MS);
			expect(storedHours(state.storage.sql)).toEqual([{ hour_start_ms: hour, peak_per_second: 100, requests: 100 }]);

			// The object restarts within the hour: the next lifetime counts from zero and adds to the stored row.
			const second = new LoadGauge(new LoadTables(state.storage.sql));
			countMany(second, 30, hour + 2 * SECOND_MS);
			second.count(hour + HOUR_MS);
			second.persist(hour + HOUR_MS);
			expect(storedHours(state.storage.sql)).toEqual([{ hour_start_ms: hour, peak_per_second: 100, requests: 130 }]);
			expect(second.snapshot(hour + HOUR_MS).recentHours).toEqual([
				{ hourStartMs: hour, peakPerSecond: 100, requests: 130 },
				{ hourStartMs: hour + HOUR_MS, peakPerSecond: 1, requests: 1 },
			]);

			// The first lifetime, had it lived on, adds only its 20 unsaved requests.
			first.count(hour + HOUR_MS);
			first.persist(hour + HOUR_MS);
			expect(storedHours(state.storage.sql)).toEqual([{ hour_start_ms: hour, peak_per_second: 100, requests: 150 }]);
		});
	});

	it(`deletes stored hours older than ${LOAD_HOURS_KEPT_DAYS} days once a day`, async () => {
		await runInDurableObject(storage('load-gauge-trim'), (_meter, state) => {
			const hour = morning(9);
			const tooOld = hour - LOAD_HOURS_KEPT_DAYS * DAY_MS - HOUR_MS;
			const oldestKept = hour - LOAD_HOURS_KEPT_DAYS * DAY_MS + HOUR_MS;
			createLoadSchema(state.storage.sql);
			state.storage.sql.exec(`INSERT INTO load_hours VALUES (?, 4, 40), (?, 5, 50)`, tooOld, oldestKept);

			const gauge = new LoadGauge(new LoadTables(state.storage.sql));
			gauge.count(hour);
			gauge.count(hour + HOUR_MS);
			gauge.persist(hour + HOUR_MS);

			expect(storedHours(state.storage.sql).map((row) => row.hour_start_ms)).toEqual([oldestKept, hour]);
		});
	});

	it('keeps an hour in memory when storage refuses it, and tries again a minute later', async () => {
		await runInDurableObject(storage('load-gauge-refused'), (_meter, state) => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			let refusing = true;
			const exec = state.storage.sql.exec.bind(state.storage.sql);
			const attempts: string[] = [];
			const sql = {
				...state.storage.sql,
				exec: (query: string, ...bindings: unknown[]) => {
					if (/^\s*INSERT/.test(query)) {
						attempts.push(query);
						if (refusing) throw new Error('Exceeded allowed rows written');
					}
					return exec(query, ...bindings);
				},
			} as SqlStorage;
			const hour = morning(10);
			const gauge = new LoadGauge(new LoadTables(sql));
			countMany(gauge, 4, hour);
			gauge.count(hour + HOUR_MS);

			gauge.persist(hour + HOUR_MS);
			expect(attempts).toHaveLength(1);
			expect(warn).toHaveBeenCalledWith(
				'load: could not store load hours',
				expect.objectContaining({ message: 'Exceeded allowed rows written' }),
			);
			gauge.persist(hour + HOUR_MS + LOAD_SAVE_RETRY_MS - 1);
			expect(attempts).toHaveLength(1);
			expect(gauge.snapshot(hour + HOUR_MS).recentHours[0]).toEqual({ hourStartMs: hour, peakPerSecond: 4, requests: 4 });

			refusing = false;
			gauge.persist(hour + HOUR_MS + LOAD_SAVE_RETRY_MS);
			expect(attempts).toHaveLength(2);
			expect(storedHours(state.storage.sql)).toEqual([{ hour_start_ms: hour, peak_per_second: 4, requests: 4 }]);
			expect(gauge.snapshot(hour + HOUR_MS).recentHours[0]).toEqual({ hourStartMs: hour, peakPerSecond: 4, requests: 4 });
		});
	});

	it('stores a long backlog in batches that fit the 100 bound values Cloudflare allows per query', async () => {
		await runInDurableObject(storage('load-gauge-backlog'), (_meter, state) => {
			vi.spyOn(console, 'warn').mockImplementation(() => {});
			let refusing = true;
			const exec = state.storage.sql.exec.bind(state.storage.sql);
			const bindingCounts: number[] = [];
			const sql = {
				...state.storage.sql,
				exec: (query: string, ...bindings: unknown[]) => {
					if (/^\s*INSERT/.test(query)) {
						bindingCounts.push(bindings.length);
						if (refusing) throw new Error('Exceeded allowed rows written');
						if (bindings.length > 100) throw new Error('too many SQL variables');
					}
					return exec(query, ...bindings);
				},
			} as SqlStorage;
			const start = morning(12);
			const gauge = new LoadGauge(new LoadTables(sql));
			// Storage refuses for 40 hours, so 40 finished hours wait in memory.
			for (let hour = 0; hour <= 40; hour += 1) {
				refusing = hour < 40;
				gauge.count(start + hour * HOUR_MS);
				gauge.persist(start + hour * HOUR_MS);
			}
			expect(storedHours(state.storage.sql)).toHaveLength(LOAD_ROWS_PER_WRITE);

			gauge.count(start + 40 * HOUR_MS + SECOND_MS);
			gauge.persist(start + 40 * HOUR_MS + SECOND_MS);
			const stored = storedHours(state.storage.sql);
			expect(stored).toHaveLength(40);
			expect(stored.map((row) => row.hour_start_ms)).toEqual(Array.from({ length: 40 }, (_, hour) => start + hour * HOUR_MS));
			expect(stored.every((row) => row.requests === 1 && row.peak_per_second === 1)).toBe(true);
			expect(Math.max(...bindingCounts)).toBeLessThanOrEqual(3 * LOAD_ROWS_PER_WRITE);

			gauge.persist(start + 40 * HOUR_MS + 2 * SECOND_MS);
			expect(storedHours(state.storage.sql)).toHaveLength(40);
			expect(gauge.snapshot(start + 40 * HOUR_MS + 2 * SECOND_MS).recentHours.reduce((sum, hour) => sum + hour.requests, 0)).toBe(42);
		});
	});

	it('drops waiting hours that are already past the kept window instead of storing them', async () => {
		await runInDurableObject(storage('load-gauge-stale-backlog'), (_meter, state) => {
			vi.spyOn(console, 'warn').mockImplementation(() => {});
			let refusing = true;
			const exec = state.storage.sql.exec.bind(state.storage.sql);
			const sql = {
				...state.storage.sql,
				exec: (query: string, ...bindings: unknown[]) => {
					if (refusing && /^\s*INSERT/.test(query)) throw new Error('Exceeded allowed rows written');
					return exec(query, ...bindings);
				},
			} as SqlStorage;
			const start = morning(13);
			const gauge = new LoadGauge(new LoadTables(sql));
			gauge.count(start);
			gauge.count(start + HOUR_MS);
			gauge.persist(start + HOUR_MS);
			expect(storedHours(state.storage.sql)).toEqual([]);

			refusing = false;
			const muchLater = start + (LOAD_HOURS_KEPT_DAYS + 1) * DAY_MS;
			gauge.count(muchLater);
			gauge.persist(muchLater);
			expect(storedHours(state.storage.sql)).toEqual([]);
			gauge.count(muchLater + HOUR_MS);
			gauge.persist(muchLater + HOUR_MS);
			expect(storedHours(state.storage.sql)).toEqual([{ hour_start_ms: muchLater, peak_per_second: 1, requests: 1 }]);
		});
	});

	it('adds its tables to a usage meter stored by older code without touching its rows', async () => {
		const stub = storage('load-gauge-old-schema');
		const nowMs = morning(11);
		const day = utcDay(nowMs);
		await runInDurableObject(stub, (_meter, state) => {
			state.storage.sql.exec(`DROP TABLE IF EXISTS load_hours`);
			state.storage.sql.exec(`DROP TABLE IF EXISTS alert_cooldowns`);
			createUsageSchema(state.storage.sql);
			state.storage.sql.exec(`INSERT INTO usage_days (day, rows_written, matches_started) VALUES (?, 70, 2)`, day);
		});
		await evictDurableObject(stub);

		vi.useFakeTimers({ toFake: ['Date'], now: nowMs });
		await stub.add([{ day, counts: { ...NO_USAGE, rowsRead: 5 } }]);

		await runInDurableObject(stub, (_meter, state) => {
			const tables = state.storage.sql
				.exec<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`)
				.toArray()
				.map((row) => row.name);
			expect(tables).toEqual(expect.arrayContaining(['alert_cooldowns', 'load_hours', 'usage_days']));
			createLoadSchema(state.storage.sql);
			createLoadSchema(state.storage.sql);
			const stored = readUsageDays(state.storage.sql, day, day)[0]?.counts;
			expect(stored?.matchesStarted).toBe(2);
			expect(stored?.rowsRead).toBeGreaterThanOrEqual(5);
			expect(stored?.rowsWritten).toBeGreaterThanOrEqual(70);
		});
		expect((await stub.loadSnapshot()).recentHours).toEqual([{ hourStartMs: nowMs, peakPerSecond: 1, requests: 1 }]);
	});
});
