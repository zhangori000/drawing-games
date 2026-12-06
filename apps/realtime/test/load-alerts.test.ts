import { env, runInDurableObject } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Env } from '../src/env';
import {
	AlertCooldowns,
	COOLDOWN_READ_RETRY_MS,
	FAILED_ALERT_RETRY_MS,
	MAX_ALERT_TEXT_LENGTH,
	failedAlertKey,
	alertWebhook,
	sendAlert,
	withoutAddress,
	type Alert,
	type AlertDelivery,
	type AlertFetcher,
} from '../src/load/alerts';
import { LoadTables } from '../src/load/load-gauge';
import { RUNBOOK_HEADINGS, githubHeadingAnchor, liveNumbersUrl, runbookLine, type RunbookSection } from '../src/load/links';
import { GAUGED_OBJECTS_INFO } from '../src/load/objects';
import { LOAD_ALERT_COOLDOWN_MS, LoadWatch, formatCount, loadAlert, loadAlertDue, loadAlertKey } from '../src/load/watch';
import { FREE_PLAN_DAILY_LIMITS } from '../src/usage/estimate';
import {
	FREE_PLAN_CHECK_EVERY_MS,
	freeCapLevel,
	freePlanAlertKey,
	freePlanAlertsDue,
	freePlanItems,
	type FreePlanItem,
} from '../src/usage/free-plan-alerts';
import { NO_USAGE, utcDay } from '../src/usage/tally';
import type { UsageMeter } from '../src/usage/usage-meter';

const SECOND_MS = 1_000;
const HOUR_MS = 60 * 60 * SECOND_MS;
const DAY_MS = 24 * HOUR_MS;

const ALERT: Alert = { level: 'wake-up', title: 'Wake up: Community library at 52% of its limit', body: 'Line one.\nLine two.' };

interface Sent {
	readonly url: string;
	readonly init: RequestInit;
}

function answering(status = 200): { fetcher: AlertFetcher; sent: Sent[] } {
	const sent: Sent[] = [];
	return {
		sent,
		fetcher: async (url, init) => {
			sent.push({ url, init });
			return new Response(status === 204 ? null : 'ok', { status });
		},
	};
}

function webhookEnv(url: string | undefined): Pick<Env, 'ALERT_WEBHOOK_URL'> {
	return { ALERT_WEBHOOK_URL: url };
}

function headersOf(init: RequestInit): Record<string, string> {
	return Object.fromEntries(new Headers(init.headers).entries());
}

/** Noon UTC on a far-future day of its own for each test. */
function noon(testNumber: number): number {
	return Date.UTC(2170, 0, 1, 12) + testNumber * 40 * DAY_MS;
}

function memoryCooldowns(): AlertCooldowns {
	return new AlertCooldowns(new LoadTables(null));
}

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('alert webhook address', () => {
	it('is off while unset, blank, not an address or not https', () => {
		for (const value of [undefined, '', '   ', 'not a url', 'http://ntfy.sh/topic', 'ftp://ntfy.sh/topic']) {
			expect(alertWebhook(webhookEnv(value))).toBeNull();
		}
	});

	it('knows ntfy, Discord and Slack by their host', () => {
		const serviceOf = (url: string) => alertWebhook(webhookEnv(url))?.service;
		expect(serviceOf('https://ntfy.sh/dd-alerts-7f3k9q2m8x')).toBe('ntfy');
		expect(serviceOf(' https://NTFY.sh/topic ')).toBe('ntfy');
		expect(serviceOf('https://discord.com/api/webhooks/1/abc')).toBe('discord');
		expect(serviceOf('https://discordapp.com/api/webhooks/1/abc')).toBe('discord');
		expect(serviceOf('https://hooks.slack.com/services/T/B/x')).toBe('slack');
		expect(serviceOf('https://example.com/hook')).toBe('other');
		expect(serviceOf('https://ntfy.sh.example.com/topic')).toBe('other');
	});
});

describe('sendAlert', () => {
	it('sends ntfy plain text with a title and an urgent priority for wake-up and critical', async () => {
		const priorities: Record<string, string | undefined> = {};
		for (const level of ['test', 'watch', 'heads-up', 'wake-up', 'critical'] as const) {
			const { fetcher, sent } = answering();
			expect(await sendAlert(webhookEnv('https://ntfy.sh/topic-for-tests'), { ...ALERT, level }, { fetcher })).toBe('sent');
			const [request] = sent;
			expect(request?.url).toBe('https://ntfy.sh/topic-for-tests');
			expect(request?.init.method).toBe('POST');
			expect(request?.init.body).toBe('Line one.\nLine two.');
			const headers = headersOf(request?.init ?? {});
			expect(headers['content-type']).toBe('text/plain; charset=utf-8');
			expect(headers.title).toBe(ALERT.title);
			priorities[level] = headers.priority;
		}
		expect(priorities).toEqual({ test: 'default', watch: 'low', 'heads-up': 'high', 'wake-up': 'urgent', critical: 'urgent' });
	});

	it("sends an alert's full link as the ntfy Click header, so a tap opens it", async () => {
		const { fetcher, sent } = answering();
		await sendAlert(webhookEnv('https://ntfy.sh/t'), { ...ALERT, click: 'https://drawing-games.vercel.app/admin/load' }, { fetcher });
		expect(headersOf(sent[0]?.init ?? {}).click).toBe('https://drawing-games.vercel.app/admin/load');
		const plain = answering();
		await sendAlert(webhookEnv('https://ntfy.sh/t'), ALERT, { fetcher: plain.fetcher });
		expect(headersOf(plain.sent[0]?.init ?? {})).not.toHaveProperty('click');
		const notHttps = answering();
		await sendAlert(webhookEnv('https://ntfy.sh/t'), { ...ALERT, click: 'javascript:alert(1)' }, { fetcher: notHttps.fetcher });
		expect(headersOf(notHttps.sent[0]?.init ?? {})).not.toHaveProperty('click');
	});

	it('keeps an ntfy title to plain ASCII', async () => {
		const { fetcher, sent } = answering();
		await sendAlert(webhookEnv('https://ntfy.sh/t'), { ...ALERT, title: 'Café – busy' }, { fetcher });
		expect(headersOf(sent[0]?.init ?? {}).title).toBe('Caf? ? busy');
	});

	it('sends Discord { content }, Slack { text } and anything else { level, title, body }', async () => {
		const bodyFor = async (url: string) => {
			const { fetcher, sent } = answering(204);
			expect(await sendAlert(webhookEnv(url), ALERT, { fetcher })).toBe('sent');
			expect(headersOf(sent[0]?.init ?? {})['content-type']).toBe('application/json');
			return JSON.parse(String(sent[0]?.init.body)) as unknown;
		};
		expect(await bodyFor('https://discord.com/api/webhooks/1/abc')).toEqual({ content: `**${ALERT.title}**\nLine one.\nLine two.` });
		expect(await bodyFor('https://hooks.slack.com/services/T/B/x')).toEqual({ text: `*${ALERT.title}*\nLine one.\nLine two.` });
		expect(await bodyFor('https://example.com/hook')).toEqual({ level: 'wake-up', title: ALERT.title, body: 'Line one.\nLine two.' });
	});

	it('clips a long message to what the services accept', async () => {
		const { fetcher, sent } = answering();
		await sendAlert(webhookEnv('https://discord.com/api/webhooks/1/abc'), { ...ALERT, body: 'x'.repeat(5_000) }, { fetcher });
		const { content } = JSON.parse(String(sent[0]?.init.body)) as { content: string };
		expect(content.length).toBeLessThanOrEqual(MAX_ALERT_TEXT_LENGTH);
	});

	it('sends nothing while the webhook is off', async () => {
		const { fetcher, sent } = answering();
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		expect(await sendAlert(webhookEnv(undefined), ALERT, { fetcher })).toBe('not-configured');
		expect(warn).not.toHaveBeenCalled();
		expect(await sendAlert(webhookEnv('http://ntfy.sh/t'), ALERT, { fetcher })).toBe('not-configured');
		expect(warn).toHaveBeenCalledWith('alerts: ALERT_WEBHOOK_URL is not an https address');
		expect(sent).toHaveLength(0);
	});

	it('never throws: an error answer, a network error and a timeout are each a warning without the address', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const secret = 'https://ntfy.sh/secret-topic-name';
		expect(await sendAlert(webhookEnv(secret), ALERT, { fetcher: answering(500).fetcher })).toBe('failed');
		expect(
			await sendAlert(webhookEnv(secret), ALERT, {
				fetcher: async () => {
					throw new TypeError('network down');
				},
			}),
		).toBe('failed');
		let signal: AbortSignal | null | undefined;
		const stalled: AlertFetcher = (_url, init) => {
			signal = init.signal;
			return new Promise<Response>(() => {});
		};
		expect(await sendAlert(webhookEnv(secret), ALERT, { fetcher: stalled, timeoutMs: 20 })).toBe('failed');
		expect(signal?.aborted).toBe(true);
		expect(
			await sendAlert(webhookEnv(` ${secret} `), ALERT, {
				fetcher: async (url) => {
					throw new TypeError(`Fetch API cannot load: ${url}`);
				},
			}),
		).toBe('failed');

		expect(warn.mock.calls.map((call) => call[1])).toEqual([
			{ service: 'ntfy', problem: 'answered 500' },
			{ service: 'ntfy', problem: 'network down' },
			{ service: 'ntfy', problem: 'no answer within 20 ms' },
			{ service: 'ntfy', problem: 'Fetch API cannot load: [webhook address]' },
		]);
		expect(JSON.stringify(warn.mock.calls)).not.toContain('secret-topic-name');
	});

	it('takes the address and its secret path out of any error text', () => {
		const discord = new URL('https://discord.com/api/webhooks/123/token-abc');
		expect(withoutAddress('failed on https://discord.com/api/webhooks/123/token-abc now', discord)).toBe('failed on [webhook address] now');
		expect(withoutAddress('connect to discord.com/api/webhooks/123/token-abc refused', discord)).toBe(
			'connect to [webhook address] refused',
		);
		expect(withoutAddress('bad path /api/webhooks/123/token-abc', discord)).toBe('bad path [webhook address]');
		expect(
			withoutAddress('as typed: HTTPS://Discord.com/api/webhooks/123/token-abc', discord, 'HTTPS://Discord.com/api/webhooks/123/token-abc'),
		).toBe('as typed: [webhook address]');
		expect(withoutAddress('network down / try later', new URL('https://example.com/'))).toBe('network down / try later');
	});
});

describe('runbook links', () => {
	it('open the runbook at a heading that is really there (review finding: runbook links had no section)', () => {
		const headings = new Set(
			env.LIBRARY_SCALING_RUNBOOK.split('\n')
				.filter((line) => line.startsWith('## '))
				.map((line) => githubHeadingAnchor(line.slice(3))),
		);
		for (const heading of Object.values(RUNBOOK_HEADINGS)) expect(headings, heading).toContain(githubHeadingAnchor(heading));
		expect(runbookLine('step 4')).toMatch(/library-scaling\.md#step-4-critical-pause-writes-while-migrating$/);
		expect(githubHeadingAnchor('Step 2: heads-up, put pack lists in the edge cache')).toBe(
			'step-2-heads-up-put-pack-lists-in-the-edge-cache',
		);
		// Every level of every gauged object names one of those sections; watch has no heading of its own.
		const named = Object.values(GAUGED_OBJECTS_INFO).flatMap((info) => Object.values(info.runbookSections));
		for (const section of named) expect(Object.keys(RUNBOOK_HEADINGS)).toContain(section satisfies RunbookSection);
		expect(GAUGED_OBJECTS_INFO.library.runbookSections.watch).toBe('the levels');
	});
});

describe('load alerts', () => {
	it('names the object, the rate, the share of 1,000 and the next step', () => {
		const alert = loadAlert('library', 'wake-up', 523.4);
		expect(alert.level).toBe('wake-up');
		expect(alert.title).toBe('Wake up: Community library at 52.3% of its limit');
		expect(alert.body).toContain('Community library is handling about 523 requests a second, 52.3% of the 1,000 a second');
		expect(alert.body).toContain('overloaded');
		expect(alert.body).toContain('Next step: Open Claude Code and start moving likes and plays out of the library.');
		expect(alert.body).toContain(
			'Runbook (step 3): https://github.com/zhangori000/drawing-games/blob/main/docs/runbooks/library-scaling.md#step-3-wake-up-take-work-out-of-the-one-object',
		);
		expect(alert.body).toContain('Live numbers: /admin/load on the web app.');
		expect(alert).not.toHaveProperty('click');
		expect(loadAlert('usage-meter', 'critical', 900).title).toBe('Critical: Usage meter at 90% of its limit');

		// With the site's address known, the alert links the load page in full and opens it on a tap.
		const linked = loadAlert(
			'library',
			'watch',
			101,
			liveNumbersUrl({ ALLOWED_ORIGINS: 'https://drawing-games.vercel.app/, http://localhost:3000' }),
		);
		expect(linked.body.split('\n').at(-1)).toBe('Live numbers: https://drawing-games.vercel.app/admin/load');
		expect(linked.click).toBe('https://drawing-games.vercel.app/admin/load');
		expect(linked.body).not.toMatch(/(^|\s)\/admin\/load/);
		expect(liveNumbersUrl({})).toBeNull();
		expect(formatCount(1_234_567.4)).toBe('1,234,567');
	});

	it('sends each level at most once an hour, and nothing lower while a higher level is cooling down', () => {
		const cooldowns = memoryCooldowns();
		const start = noon(1);
		expect(loadAlertDue('calm', cooldowns, start)).toBeNull();
		expect(loadAlertDue('watch', cooldowns, start)).toBe('watch');
		cooldowns.record(loadAlertKey('watch'), start);
		expect(loadAlertDue('watch', cooldowns, start + LOAD_ALERT_COOLDOWN_MS - 1)).toBeNull();
		expect(loadAlertDue('heads-up', cooldowns, start + 1)).toBe('heads-up');
		cooldowns.record(loadAlertKey('critical'), start + 2);
		expect(loadAlertDue('wake-up', cooldowns, start + 3)).toBeNull();
		expect(loadAlertDue('critical', cooldowns, start + 3)).toBeNull();
		expect(loadAlertDue('wake-up', cooldowns, start + 2 + LOAD_ALERT_COOLDOWN_MS)).toBe('wake-up');
		expect(loadAlertDue('watch', cooldowns, start + LOAD_ALERT_COOLDOWN_MS)).toBeNull();
		expect(loadAlertDue('watch', cooldowns, start + 2 + LOAD_ALERT_COOLDOWN_MS)).toBe('watch');
	});

	it('alerts as the 10-second average climbs through each level, once per level', () => {
		const sent: Alert[] = [];
		const waited: Promise<unknown>[] = [];
		const watch = new LoadWatch({
			object: 'library',
			sql: null,
			env: {},
			waitUntil: (promise) => waited.push(promise),
			send: async (alert) => {
				sent.push(alert);
				return 'sent';
			},
		});
		const start = noon(2);
		for (let index = 0; index < 999; index += 1) watch.count(start);
		expect(sent).toEqual([]);
		watch.count(start);
		expect(sent.map((alert) => alert.level)).toEqual(['watch']);
		for (let index = 0; index < 4_000; index += 1) watch.count(start);
		expect(sent.map((alert) => alert.level)).toEqual(['watch', 'heads-up', 'wake-up']);
		for (let index = 0; index < 2_000; index += 1) watch.count(start + SECOND_MS);
		expect(sent.map((alert) => alert.level)).toEqual(['watch', 'heads-up', 'wake-up']);
		for (let index = 0; index < 1_000; index += 1) watch.count(start + 2 * SECOND_MS);
		expect(sent.map((alert) => alert.level)).toEqual(['watch', 'heads-up', 'wake-up', 'critical']);
		expect(waited).toHaveLength(4);
		expect(sent[0]?.title).toBe('Watch: Community library at 10% of its limit');
	});

	it('never lets a failed alert break counting', async () => {
		const waited: Promise<unknown>[] = [];
		const watch = new LoadWatch({
			object: 'idea-board',
			sql: null,
			env: {},
			waitUntil: (promise) => waited.push(promise),
			send: () => Promise.reject(new Error('webhook down')),
		});
		for (let index = 0; index < 1_000; index += 1) watch.count(noon(3));
		expect(await Promise.all(waited)).toEqual(['failed']);
		expect(watch.snapshot(noon(3)).perSecondNow).toBe(100);
	});

	it('remembers a sent alert through a restart, with one row written per alert', async () => {
		await runInDurableObject(env.USAGE.getByName('load-alerts-cooldown'), async (_meter, state) => {
			const sent: AlertDelivery[] = [];
			const start = noon(4);
			const make = () =>
				new LoadWatch({
					object: 'library',
					sql: state.storage.sql,
					env: {},
					waitUntil: () => {},
					send: async () => {
						sent.push('sent');
						return 'sent';
					},
				});
			const first = make();
			for (let index = 0; index < 1_000; index += 1) first.count(start);
			expect(sent).toHaveLength(1);
			const rows = state.storage.sql
				.exec<{ alert_key: string; sent_at_ms: number }>(`SELECT alert_key, sent_at_ms FROM alert_cooldowns`)
				.toArray();
			expect(rows).toEqual([{ alert_key: 'load:watch', sent_at_ms: start }]);

			const afterRestart = make();
			for (let index = 0; index < 1_000; index += 1) afterRestart.count(start + 10 * 60 * SECOND_MS);
			expect(sent).toHaveLength(1);
			for (let index = 0; index < 1_000; index += 1) afterRestart.count(start + LOAD_ALERT_COOLDOWN_MS);
			expect(sent).toHaveLength(2);
		});
	});

	it('tries a failed alert again after five minutes instead of an hour', async () => {
		const deliveries: AlertDelivery[] = ['failed', 'sent'];
		const sent: Alert[] = [];
		const waited: Promise<unknown>[] = [];
		const watch = new LoadWatch({
			object: 'library',
			sql: null,
			env: {},
			waitUntil: (promise) => waited.push(promise),
			send: async (alert) => {
				sent.push(alert);
				return deliveries.shift() ?? 'sent';
			},
		});
		const start = noon(20);
		const busySecond = async (atMs: number) => {
			for (let index = 0; index < 1_000; index += 1) watch.count(atMs);
			await Promise.all(waited);
		};

		await busySecond(start);
		expect(sent).toHaveLength(1);
		expect(await waited[0]).toBe('failed');
		expect(watch.cooldowns.lastSentMs(loadAlertKey('watch'), start)).toBeNull();

		await busySecond(start + FAILED_ALERT_RETRY_MS - SECOND_MS);
		expect(sent).toHaveLength(1);
		await busySecond(start + FAILED_ALERT_RETRY_MS);
		expect(sent).toHaveLength(2);
		await busySecond(start + 2 * FAILED_ALERT_RETRY_MS);
		expect(sent).toHaveLength(2);
	});

	it('puts the stored cooldown back after a failed send, and holds it back through a restart', async () => {
		await runInDurableObject(env.USAGE.getByName('load-alerts-failed-send'), async (_meter, state) => {
			const deliveries: AlertDelivery[] = ['failed', 'sent'];
			const start = noon(21);
			const waited: Promise<unknown>[] = [];
			let sends = 0;
			const make = () =>
				new LoadWatch({
					object: 'library',
					sql: state.storage.sql,
					env: {},
					waitUntil: (promise) => waited.push(promise),
					send: async () => {
						sends += 1;
						return deliveries.shift() ?? 'sent';
					},
				});
			const rows = () =>
				state.storage.sql
					.exec<{ alert_key: string; sent_at_ms: number }>(`SELECT alert_key, sent_at_ms FROM alert_cooldowns ORDER BY alert_key`)
					.toArray();

			const first = make();
			for (let index = 0; index < 1_000; index += 1) first.count(start);
			await Promise.all(waited);
			expect(sends).toBe(1);
			expect(rows()).toEqual([{ alert_key: failedAlertKey('load:watch'), sent_at_ms: start }]);

			const afterRestart = make();
			for (let index = 0; index < 1_000; index += 1) afterRestart.count(start + 60 * SECOND_MS);
			await Promise.all(waited);
			expect(sends).toBe(1);
			for (let index = 0; index < 1_000; index += 1) afterRestart.count(start + FAILED_ALERT_RETRY_MS);
			await Promise.all(waited);
			expect(sends).toBe(2);
			expect(rows()).toEqual([
				{ alert_key: failedAlertKey('load:watch'), sent_at_ms: start },
				{ alert_key: 'load:watch', sent_at_ms: start + FAILED_ALERT_RETRY_MS },
			]);
		});
	});

	it('reads the stored cooldowns again after a failed read, instead of keeping an empty answer', async () => {
		await runInDurableObject(env.USAGE.getByName('load-alerts-failed-read'), async (_meter, state) => {
			const start = noon(22);
			new AlertCooldowns(new LoadTables(state.storage.sql)).record(loadAlertKey('watch'), start);
			vi.spyOn(console, 'warn').mockImplementation(() => {});
			let reads = 0;
			let failNextRead = true;
			const flaky = {
				exec: (query: string, ...bindings: unknown[]) => {
					if (query.includes('SELECT alert_key')) {
						reads += 1;
						if (failNextRead) {
							failNextRead = false;
							throw new Error('storage hiccup');
						}
					}
					return state.storage.sql.exec(query, ...bindings);
				},
			} as unknown as SqlStorage;
			const cooldowns = new AlertCooldowns(new LoadTables(flaky));

			expect(cooldowns.lastSentMs(loadAlertKey('watch'), start + SECOND_MS)).toBeNull();
			expect(cooldowns.lastSentMs(loadAlertKey('watch'), start + COOLDOWN_READ_RETRY_MS)).toBeNull();
			expect(reads).toBe(1);
			expect(cooldowns.lastSentMs(loadAlertKey('watch'), start + SECOND_MS + COOLDOWN_READ_RETRY_MS)).toBe(start);
			expect(cooldowns.lastSentMs(loadAlertKey('watch'), start + 2 * COOLDOWN_READ_RETRY_MS)).toBe(start);
			expect(reads).toBe(2);
		});
	});
});

describe('free plan caps', () => {
	function item(name: FreePlanItem['name'], used: number): FreePlanItem {
		const [found] = freePlanItems({
			...{ rowsWritten: 0, rowsRead: 0, doRequests: 0, workerRequests: 0, gbSeconds: 0 },
			[name]: used,
		}).filter((entry) => entry.name === name);
		if (found === undefined) throw new Error(`no item ${name}`);
		return found;
	}

	it('warns at half and at 80% of each cap', () => {
		expect([0, 49_999, 50_000, 79_999, 80_000, 120_000].map((used) => freeCapLevel(used, 100_000))).toEqual([
			'calm',
			'calm',
			'half',
			'half',
			'nearly-out',
			'nearly-out',
		]);
	});

	it('lists Worker requests, Durable Object requests, rows written and rows read against the free caps', () => {
		const items = freePlanItems({ rowsWritten: 61_234, rowsRead: 12, doRequests: 80_000, workerRequests: 1_000.4, gbSeconds: 9_000 });
		expect(items).toEqual([
			{
				name: 'workerRequests',
				label: 'Worker requests',
				used: 1_000,
				cap: FREE_PLAN_DAILY_LIMITS.workerRequests,
				percent: 1,
				level: 'calm',
			},
			{ name: 'doRequests', label: 'Durable Object requests', used: 80_000, cap: 100_000, percent: 80, level: 'nearly-out' },
			{ name: 'rowsWritten', label: 'Rows written', used: 61_234, cap: 100_000, percent: 61.2, level: 'half' },
			{ name: 'rowsRead', label: 'Rows read', used: 12, cap: 5_000_000, percent: 0, level: 'calm' },
		]);
	});

	it('alerts once a day per cap and level, and skips half once 80% went out', () => {
		const cooldowns = memoryCooldowns();
		const start = noon(5);
		const resetsAtMs = start + 12 * HOUR_MS;
		const due = (items: FreePlanItem[], nowMs: number) => {
			const alerts = freePlanAlertsDue(items, cooldowns, nowMs, resetsAtMs);
			for (const { key } of alerts) cooldowns.record(key, nowMs);
			return alerts;
		};

		const half = due([item('rowsWritten', 50_000)], start);
		expect(half.map(({ key, alert }) => [key, alert.level])).toEqual([[freePlanAlertKey('rowsWritten', 'half'), 'heads-up']]);
		expect(half[0]?.alert.title).toBe("Free plan: rows written at 50% of today's cap");
		expect(half[0]?.alert.body).toContain('50,000 of the free plan');
		expect(half[0]?.alert.body).toContain('about 12 h');
		expect(half[0]?.alert.body).toContain('CLOUDFLARE_PLAN');
		expect(half[0]?.alert.body).toContain('Runbook (step 1): https://github.com/');
		expect(
			freePlanAlertsDue(
				[item('rowsRead', 4_500_000)],
				memoryCooldowns(),
				start,
				resetsAtMs,
				'https://drawing-games.vercel.app/admin/load',
			)[0]?.alert,
		).toMatchObject({
			click: 'https://drawing-games.vercel.app/admin/load',
			body: expect.stringContaining('Live numbers: https://drawing-games.vercel.app/admin/load'),
		});
		expect(due([item('rowsWritten', 60_000)], start + HOUR_MS)).toEqual([]);

		const nearlyOut = due([item('rowsWritten', 80_000)], start + 2 * HOUR_MS);
		expect(nearlyOut.map(({ alert }) => alert.level)).toEqual(['wake-up']);
		expect(due([item('rowsWritten', 90_000)], start + 3 * HOUR_MS)).toEqual([]);

		expect(due([item('doRequests', 85_000)], start).map(({ key }) => key)).toEqual([freePlanAlertKey('doRequests', 'nearly-out')]);
		expect(due([item('doRequests', 55_000)], start + HOUR_MS)).toEqual([]);

		const nextDay = start + DAY_MS;
		expect(due([item('rowsWritten', 50_000)], nextDay).map(({ key }) => key)).toEqual([freePlanAlertKey('rowsWritten', 'half')]);
	});

	it('the usage meter alerts on the free plan at most once a minute per check, and once a day per cap', async () => {
		const stub = env.USAGE.getByName('load-alerts-free-plan');
		const start = noon(6);
		const day = utcDay(start);
		vi.useFakeTimers({ toFake: ['Date'], now: start });
		await runInDurableObject(stub, async (meter: UsageMeter) => {
			const sent: Alert[] = [];
			meter['alertSender'] = async (alert) => {
				sent.push(alert);
				return 'sent';
			};
			await meter.add([{ day, counts: { ...NO_USAGE, rowsWritten: 55_000 } }]);
			expect(sent.map((alert) => alert.title)).toEqual(["Free plan: rows written at 55% of today's cap"]);

			await meter.add([{ day, counts: { ...NO_USAGE, rowsWritten: 30_000 } }]);
			expect(sent).toHaveLength(1);

			vi.setSystemTime(start + FREE_PLAN_CHECK_EVERY_MS);
			await meter.add([]);
			expect(sent.map((alert) => alert.level)).toEqual(['heads-up', 'wake-up']);

			vi.setSystemTime(start + 2 * FREE_PLAN_CHECK_EVERY_MS);
			await meter.add([{ day, counts: { ...NO_USAGE, rowsWritten: 1_000 } }]);
			expect(sent).toHaveLength(2);
		});
	});

	it('tries a failed free plan alert again five minutes later, not the next day', async () => {
		const cooldowns = memoryCooldowns();
		const start = noon(23);
		const resetsAtMs = start + 12 * HOUR_MS;
		const items = [item('rowsWritten', 55_000)];
		const keys = (nowMs: number) => freePlanAlertsDue(items, cooldowns, nowMs, resetsAtMs).map(({ key }) => key);
		const key = freePlanAlertKey('rowsWritten', 'half');

		expect(keys(start)).toEqual([key]);
		expect(await cooldowns.send(key, start, async () => 'failed')).toBe('failed');
		expect(keys(start + FAILED_ALERT_RETRY_MS - 1)).toEqual([]);
		expect(keys(start + FAILED_ALERT_RETRY_MS)).toEqual([key]);
		expect(await cooldowns.send(key, start + FAILED_ALERT_RETRY_MS, () => Promise.reject(new Error('down')))).toBe('failed');
		expect(keys(start + 2 * FAILED_ALERT_RETRY_MS)).toEqual([key]);
		expect(await cooldowns.send(key, start + 2 * FAILED_ALERT_RETRY_MS, async () => 'sent')).toBe('sent');
		expect(keys(start + 3 * FAILED_ALERT_RETRY_MS)).toEqual([]);
	});

	it('the usage meter tries a failed free plan alert again after five minutes', async () => {
		const stub = env.USAGE.getByName('load-alerts-free-plan-retry');
		const start = noon(24);
		const day = utcDay(start);
		vi.useFakeTimers({ toFake: ['Date'], now: start });
		await runInDurableObject(stub, async (meter: UsageMeter) => {
			const deliveries: AlertDelivery[] = ['failed', 'sent'];
			const sent: Alert[] = [];
			meter['alertSender'] = async (alert) => {
				sent.push(alert);
				return deliveries.shift() ?? 'sent';
			};
			const settled = () => new Promise((resolve) => setTimeout(resolve, 0));
			await meter.add([{ day, counts: { ...NO_USAGE, rowsWritten: 55_000 } }]);
			await settled();
			expect(sent).toHaveLength(1);

			vi.setSystemTime(start + FREE_PLAN_CHECK_EVERY_MS);
			await meter.add([]);
			await settled();
			expect(sent).toHaveLength(1);

			vi.setSystemTime(start + FAILED_ALERT_RETRY_MS);
			await meter.add([]);
			await settled();
			expect(sent.map((alert) => alert.title)).toEqual([
				"Free plan: rows written at 55% of today's cap",
				"Free plan: rows written at 55% of today's cap",
			]);
		});
	});

	it('the usage meter sends no free plan alerts on the paid plan', async () => {
		const stub = env.USAGE.getByName('load-alerts-paid-plan');
		const start = noon(7);
		vi.useFakeTimers({ toFake: ['Date'], now: start });
		await runInDurableObject(stub, async (meter: UsageMeter) => {
			const sent: Alert[] = [];
			meter['alertSender'] = async (alert) => {
				sent.push(alert);
				return 'sent';
			};
			Object.defineProperty(meter, 'env', { value: { ...meter['env'], CLOUDFLARE_PLAN: 'paid' } });
			await meter.add([{ day: utcDay(start), counts: { ...NO_USAGE, rowsWritten: 95_000 } }]);
			expect(sent).toEqual([]);
		});
	});
});
