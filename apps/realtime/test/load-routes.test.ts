import { createExecutionContext, env, runInDurableObject, waitOnExecutionContext } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CLIENT_RATE_LIMITS } from '../src/client-limits';
import type { Env } from '../src/env';
import worker from '../src/index';
import type { AlertFetcher } from '../src/load/alerts';
import { PACK_LIBRARY_NAME } from '../src/community/pack-library';
import { IDEA_BOARD_NAME } from '../src/ideas/idea-board';
import type { LoadSnapshot } from '../src/load/load-gauge';
import { GAUGED_OBJECTS } from '../src/load/registry';
import {
	LOAD_THRESHOLDS,
	handleLoadRequest,
	loadReport,
	type LoadReport,
	type LoadRouteOptions,
	type TestAlertResult,
} from '../src/load/routes';
import { USAGE_METER_NAME } from '../src/usage/usage-meter';
import { WEB_APP_ORIGIN } from './web-origin';

/** The key vitest.config.ts gives the test Worker. */
const ADMIN_KEY = 'admin-key-used-only-by-the-realtime-tests';
const WITH_KEY = { Authorization: `Bearer ${ADMIN_KEY}` };

let nextAddress = 1;

/** A fresh documentation address per request group, so rate limits from other tests never interfere. */
function freshAddress(): string {
	nextAddress += 1;
	return `198.51.100.${nextAddress}`;
}

function ask(
	path: string,
	init: { method?: string; headers?: Record<string, string>; address?: string; env?: Env; options?: LoadRouteOptions } = {},
): Promise<Response> {
	const url = new URL(`https://example.com${path}`);
	const request = new Request(url, {
		method: init.method ?? 'GET',
		headers: { 'CF-Connecting-IP': init.address ?? freshAddress(), ...init.headers },
	});
	return handleLoadRequest(request, init.env ?? env, url, init.options);
}

async function frontDoor(path: string, init: RequestInit): Promise<Response> {
	const ctx = createExecutionContext();
	const response = await worker.fetch(new Request(`https://example.com${path}`, init), env, ctx);
	await waitOnExecutionContext(ctx);
	return response;
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('GET /admin/load', () => {
	it('takes its rate limit before it checks the key, so guesses at the key run out (review finding F9)', async () => {
		const guess = { Authorization: 'Bearer a-guess-at-the-admin-key-that-is-long-enough' };
		for (const [path, method, limit] of [
			['/admin/load', 'GET', CLIENT_RATE_LIMITS.adminRead.capacity],
			['/admin/load/test-alert', 'POST', CLIENT_RATE_LIMITS.alertTest.capacity],
		] as const) {
			const address = freshAddress();
			const statuses: number[] = [];
			for (let index = 0; index <= limit; index += 1) statuses.push((await ask(path, { method, headers: guess, address })).status);
			expect(statuses).toEqual([...Array<number>(limit).fill(404), 429]);
			expect((await ask(path, { method, headers: WITH_KEY, address })).status).toBe(429);
		}
	});

	it('answers 404 without the admin key, and with a wrong one, for any method', async () => {
		for (const headers of [{}, { Authorization: 'Bearer not-the-admin-key-at-all' }]) {
			expect((await ask('/admin/load', { headers })).status).toBe(404);
			expect((await ask('/admin/load', { headers, method: 'POST' })).status).toBe(404);
			expect((await ask('/admin/load/test-alert', { headers, method: 'POST' })).status).toBe(404);
		}
	});

	it("reports each gauged object, today's free plan use, whether alerts are on, and the thresholds", async () => {
		const response = await ask('/admin/load', { headers: WITH_KEY });
		expect(response.status).toBe(200);
		expect(response.headers.get('Cache-Control')).toBe('no-store');
		const report = (await response.json()) as LoadReport;

		expect(report.generatedAtMs).toBeGreaterThan(0);
		expect(report.objects.map((object) => object.name)).toEqual(GAUGED_OBJECTS.map((object) => object.name));
		expect(report.objects.map((object) => [object.name, object.label, object.available])).toEqual([
			['library', 'Community library', true],
			['idea-board', 'Idea board', true],
			['usage-meter', 'Usage meter', true],
		]);
		const meter = report.objects.find((object) => object.name === 'usage-meter');
		expect(typeof meter?.perSecondNow).toBe('number');
		expect(['calm', 'watch', 'heads-up', 'wake-up', 'critical']).toContain(meter?.level);
		expect(typeof meter?.percentOfSoftLimit).toBe('number');
		for (const key of ['peakSecondLastMinute', 'peakSecondLastHour', 'peakToday'] as const) expect(typeof meter?.[key]).toBe('number');
		expect(Array.isArray(meter?.recentHours)).toBe(true);

		expect(report.freePlan?.plan).toBe('free');
		expect(report.freePlan?.day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
		expect(report.freePlan?.items.map((item) => [item.name, item.cap])).toEqual([
			['workerRequests', 100_000],
			['doRequests', 100_000],
			['rowsWritten', 100_000],
			['rowsRead', 5_000_000],
		]);
		expect(report.alerts).toEqual({ configured: false, service: null });
		expect(report.thresholds).toEqual(LOAD_THRESHOLDS);
		expect(report.thresholds).toMatchObject({
			softLimitPerSecond: 1_000,
			averageSeconds: 10,
			alertCooldownMinutes: 60,
			levels: [
				{ level: 'watch', fromPercent: 10, fromPerSecond: 100 },
				{ level: 'heads-up', fromPercent: 25, fromPerSecond: 250 },
				{ level: 'wake-up', fromPercent: 50, fromPerSecond: 500 },
				{ level: 'critical', fromPercent: 80, fromPerSecond: 800 },
			],
			freePlan: [
				{ level: 'half', fromPercent: 50 },
				{ level: 'nearly-out', fromPercent: 80 },
			],
		});
	});

	it('says which alert service is set up, never the address', async () => {
		const response = await ask('/admin/load', {
			headers: WITH_KEY,
			env: { ...env, ALERT_WEBHOOK_URL: 'https://ntfy.sh/secret-topic' } as Env,
		});
		const text = await response.text();
		expect((JSON.parse(text) as LoadReport).alerts).toEqual({ configured: true, service: 'ntfy' });
		expect(text).not.toContain('secret-topic');
	});

	it('marks an object that does not answer, and still reports the rest', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const options: LoadRouteOptions = {
			objects: [
				{
					name: 'library',
					loadSnapshot: async () => {
						throw new Error('Durable Object is overloaded. Too many requests queued.');
					},
				},
				...GAUGED_OBJECTS,
			],
		};
		const report = (await (await ask('/admin/load', { headers: WITH_KEY, options })).json()) as LoadReport;
		expect(report.objects[0]).toEqual({
			name: 'library',
			label: 'Community library',
			available: false,
			perSecondNow: 0,
			peakSecondLastMinute: 0,
			peakSecondLastHour: 0,
			peakToday: 0,
			recentHours: [],
			level: 'calm',
			percentOfSoftLimit: 0,
		});
		expect(report.objects.slice(1).map((object) => [object.name, object.available])).toEqual([
			['library', true],
			['idea-board', true],
			['usage-meter', true],
		]);
		expect(warn).toHaveBeenCalledWith('load: an object did not answer', expect.objectContaining({ object: 'library' }));
	});

	it('asks each object only for its uncounted snapshot, and the meter only for adminToday', async () => {
		// Every other call (today(), list(), add()) counts toward a gauge, so the
		// page would raise the load it reports. A fake binding records each call.
		const calls: string[] = [];
		const snapshot: LoadSnapshot = { perSecondNow: 0, peakSecondLastMinute: 0, peakSecondLastHour: 0, peakToday: 0, recentHours: [] };
		const today = {
			day: '2026-12-06',
			resetsAtMs: 0,
			used: { workerRequests: 0, doRequests: 0, rowsWritten: 0, rowsRead: 0, gbSeconds: 0 },
		};
		const binding = (object: string) => ({
			getByName: (name: string) =>
				new Proxy(
					{},
					{
						get: (_target, method) => async () => {
							calls.push(`${object}/${name}.${String(method)}`);
							return method === 'adminToday' ? today : snapshot;
						},
					},
				),
		});
		const fakeEnv = { ...env, PACK_LIBRARY: binding('library'), IDEA_BOARD: binding('ideas'), USAGE: binding('usage') } as unknown as Env;

		const report = await loadReport(fakeEnv);

		expect(report.objects.map((object) => object.available)).toEqual([true, true, true]);
		expect(calls.sort()).toEqual(
			[
				`ideas/${IDEA_BOARD_NAME}.loadSnapshot`,
				`library/${PACK_LIBRARY_NAME}.loadSnapshot`,
				`usage/${USAGE_METER_NAME}.adminToday`,
				`usage/${USAGE_METER_NAME}.loadSnapshot`,
			].sort(),
		);
	});

	it("does not count the developer's own checks toward any object's gauge", async () => {
		// The spy is checked before anything is awaited, so a usage report
		// arriving from another test cannot land in between: no timing involved.
		await runInDurableObject(env.USAGE.getByName(USAGE_METER_NAME), async (meter) => {
			const count = vi.spyOn(meter['load'], 'count');
			const answers = [meter.loadSnapshot(), meter.adminToday(), meter.loadSnapshot()];
			expect(count).not.toHaveBeenCalled();
			count.mockRestore();
			await Promise.all(answers);
		});
		await runInDurableObject(env.PACK_LIBRARY.getByName(PACK_LIBRARY_NAME), async (library) => {
			const count = vi.spyOn(library['load'], 'count');
			const answer = library.loadSnapshot();
			expect(count).not.toHaveBeenCalled();
			count.mockRestore();
			await answer;
		});
		await runInDurableObject(env.IDEA_BOARD.getByName(IDEA_BOARD_NAME), async (board) => {
			const count = vi.spyOn(board['load'], 'count');
			const answer = board.loadSnapshot();
			expect(count).not.toHaveBeenCalled();
			count.mockRestore();
			await answer;
		});
	});

	it('allows only GET, and limits reads per address', async () => {
		const posted = await ask('/admin/load', { headers: WITH_KEY, method: 'POST' });
		expect(posted.status).toBe(405);
		expect(posted.headers.get('Allow')).toBe('GET');

		const address = freshAddress();
		const statuses: number[] = [];
		for (let index = 0; index < CLIENT_RATE_LIMITS.adminRead.capacity; index += 1) {
			const response = await ask('/admin/load', { headers: WITH_KEY, address, options: { objects: [] } });
			statuses.push(response.status);
			await response.body?.cancel();
		}
		expect(new Set(statuses)).toEqual(new Set([200]));
		const limited = await ask('/admin/load', { headers: WITH_KEY, address });
		expect(limited.status).toBe(429);
		expect(await limited.json()).toMatchObject({ code: 'RATE_LIMITED' });
	});

	it('works through the front door for the web app, with its CORS answer', async () => {
		const address = freshAddress();
		const preflight = await frontDoor('/admin/load', {
			method: 'OPTIONS',
			headers: { Origin: WEB_APP_ORIGIN, 'CF-Connecting-IP': address },
		});
		expect(preflight.status).toBe(204);
		expect(preflight.headers.get('Access-Control-Allow-Headers')).toContain('Authorization');

		const response = await frontDoor('/admin/load', { headers: { ...WITH_KEY, Origin: WEB_APP_ORIGIN, 'CF-Connecting-IP': address } });
		expect(response.status).toBe(200);
		expect(response.headers.get('Access-Control-Allow-Origin')).toBe(WEB_APP_ORIGIN);
		await response.body?.cancel();

		const hidden = await frontDoor('/admin/load', { headers: { Origin: WEB_APP_ORIGIN, 'CF-Connecting-IP': address } });
		expect(hidden.status).toBe(404);
		await hidden.body?.cancel();
		expect((await frontDoor('/admin/loading', { headers: { ...WITH_KEY, 'CF-Connecting-IP': address } })).status).toBe(404);
	});
});

describe('the gauges on the shared objects', () => {
	const requestsOn = (snapshot: LoadSnapshot) => snapshot.recentHours.reduce((sum, hour) => sum + hour.requests, 0);

	it('count each request the community library handles, but not the developer list', async () => {
		// A library of its own, so other tests' requests never land on this gauge.
		const library = env.PACK_LIBRARY.getByName(`gauge-${crypto.randomUUID()}`);
		const query = { query: '', topics: [], sort: 'trending', withDefinitions: false, kidFriendly: false, offset: 0 } as const;
		await library.list(query);
		await library.list(query);
		await library.get('nopack0000', null, null);
		await library.reported();
		await library.review('nopack0000', 'hide');
		await library.review('nopack0000', 'restore', 1);
		expect(requestsOn(await library.loadSnapshot())).toBe(3);
	});

	it('count each request the idea board handles', async () => {
		const board = env.IDEA_BOARD.getByName(`gauge-${crypto.randomUUID()}`);
		const query = { sort: 'liked', statuses: [], topics: [], offset: 0, device: null, includeHidden: false } as const;
		await board.list(query);
		await board.list(query);
		expect(requestsOn(await board.loadSnapshot())).toBe(2);
	});

	it("never count the developer's own idea board work", async () => {
		const board = env.IDEA_BOARD.getByName(`gauge-${crypto.randomUUID()}`);
		await board.setHidden('noidea0000', true);
		await board.setStatus('noidea0000', 'planned', '');
		await board.setCommentHidden('noidea0000', 'nocomment0', true);
		await board.suggestions(0);
		await board.merge('noidea0000', 'noidea0001');
		await board.unmerge('noidea0000');
		await board.setApart('noidea0000', 'noidea0001', true);
		expect(requestsOn(await board.loadSnapshot())).toBe(0);
	});
});

describe('POST /admin/load/test-alert', () => {
	function answering(status: number): { fetcher: AlertFetcher; titles: (string | null)[]; clicks: (string | null)[]; bodies: string[] } {
		const titles: (string | null)[] = [];
		const clicks: (string | null)[] = [];
		const bodies: string[] = [];
		return {
			titles,
			clicks,
			bodies,
			fetcher: async (_url, init) => {
				const headers = new Headers(init.headers);
				titles.push(headers.get('Title'));
				clicks.push(headers.get('Click'));
				bodies.push(String(init.body));
				return new Response('ok', { status });
			},
		};
	}

	const withNtfy = { ...env, ALERT_WEBHOOK_URL: 'https://ntfy.sh/topic-for-tests' } as Env;

	it('says alerts are off when no webhook is set, and sends nothing', async () => {
		const { fetcher, titles } = answering(200);
		const response = await ask('/admin/load/test-alert', { method: 'POST', headers: WITH_KEY, options: { alertOptions: { fetcher } } });
		expect(response.status).toBe(200);
		expect((await response.json()) as TestAlertResult).toEqual({ configured: false, service: null, delivered: false });
		expect(titles).toEqual([]);
	});

	it('sends a test alert and says whether the webhook answered', async () => {
		const answered = answering(200);
		const sent = await ask('/admin/load/test-alert', {
			method: 'POST',
			headers: WITH_KEY,
			env: withNtfy,
			options: { alertOptions: { fetcher: answered.fetcher } },
		});
		expect((await sent.json()) as TestAlertResult).toEqual({ configured: true, service: 'ntfy', delivered: true });
		expect(answered.titles).toEqual(['Test alert from Dual Draw']);
		// A tap on the phone opens the load page, and the text carries the same full link.
		expect(answered.clicks).toEqual([`${WEB_APP_ORIGIN}/admin/load`]);
		expect(answered.bodies[0]).toContain(`Live numbers: ${WEB_APP_ORIGIN}/admin/load`);

		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const refused = answering(403);
		const failed = await ask('/admin/load/test-alert', {
			method: 'POST',
			headers: WITH_KEY,
			env: withNtfy,
			options: { alertOptions: { fetcher: refused.fetcher } },
		});
		expect((await failed.json()) as TestAlertResult).toEqual({ configured: true, service: 'ntfy', delivered: false });
	});

	it('needs no body, allows only POST, and limits tests per address', async () => {
		const wrongMethod = await ask('/admin/load/test-alert', { headers: WITH_KEY });
		expect(wrongMethod.status).toBe(405);
		expect(wrongMethod.headers.get('Allow')).toBe('POST');

		const address = freshAddress();
		const { fetcher } = answering(200);
		const statuses: number[] = [];
		for (let index = 0; index <= CLIENT_RATE_LIMITS.alertTest.capacity; index += 1) {
			const response = await ask('/admin/load/test-alert', {
				method: 'POST',
				headers: WITH_KEY,
				address,
				env: withNtfy,
				options: { alertOptions: { fetcher } },
			});
			statuses.push(response.status);
			await response.body?.cancel();
		}
		expect(statuses).toEqual([...Array<number>(CLIENT_RATE_LIMITS.alertTest.capacity).fill(200), 429]);
	});
});
