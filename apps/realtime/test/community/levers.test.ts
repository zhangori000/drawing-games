import { communityPackListSchema, communityPublishedSchema, WRITES_PAUSED_MESSAGE } from '@drawing-games/protocol';
import { afterEach, describe, expect, it } from 'vitest';

import { replaceCommunityTurnstileForTests } from '../../src/community/human-check';
import { listCacheKey, listQuery } from '../../src/community/routes';
import { callWorker, fakeTurnstile, newDevice, packDraft, type CommunityCall } from './helpers';

const PAUSED = { COMMUNITY_WRITES_PAUSED: 'on' } as const;
const EDGE = { LIST_EDGE_CACHE: 'on' } as const;

function madeUpWord(): string {
	return `zq${crypto
		.randomUUID()
		.replace(/[^a-f]/g, '')
		.slice(0, 10)}`;
}

function ideaDraft(extra: Record<string, unknown> = {}) {
	return {
		id: `t_${crypto.randomUUID().replace(/-/g, '').slice(0, 18)}`,
		title: `${madeUpWord()} idea`,
		details: '',
		topic: 'other',
		showName: false,
		...extra,
	};
}

async function share(options: CommunityCall = {}, extra: Record<string, unknown> = {}) {
	return callWorker('/community/packs', {
		method: 'POST',
		device: newDevice(),
		body: { draft: packDraft({ title: `${madeUpWord()} pack` }), ...extra },
		...options,
	});
}

async function shared() {
	const response = await share();
	expect(response.status).toBe(201);
	return communityPublishedSchema.parse(await response.json());
}

async function total(search: string, options: CommunityCall = {}): Promise<number> {
	const response = await callWorker(`/community/packs${search}`, options);
	expect(response.status).toBe(200);
	return communityPackListSchema.parse(await response.json()).total;
}

let restoreTurnstile: (() => void) | null = null;

afterEach(() => {
	restoreTurnstile?.();
	restoreTurnstile = null;
});

describe('pausing writes in an emergency', () => {
	it('answers every community and idea write with 503 and a plain message while reads keep working', async () => {
		const { pack, ownerKey } = await shared();
		const ideaResponse = await callWorker('/ideas', { method: 'POST', device: newDevice(), body: ideaDraft() });
		expect(ideaResponse.status).toBe(201);
		const idea = (await ideaResponse.json()) as { id: string };

		const writes: ReadonlyArray<readonly [string, CommunityCall]> = [
			['/community/packs', { method: 'POST', device: newDevice(), body: { draft: packDraft() } }],
			[`/community/packs/${pack.id}`, { method: 'PUT', body: { draft: packDraft() }, headers: { 'X-Owner-Key': ownerKey } }],
			[`/community/packs/${pack.id}/like`, { method: 'POST', device: newDevice() }],
			[`/community/packs/${pack.id}/play`, { method: 'POST', device: newDevice() }],
			[`/community/packs/${pack.id}/report`, { method: 'POST', device: newDevice(), body: { reason: 'spam' } }],
			['/ideas', { method: 'POST', device: newDevice(), body: ideaDraft() }],
			[`/ideas/${idea.id}/like`, { method: 'PUT', device: newDevice(), body: { liked: true } }],
			[
				`/ideas/${idea.id}/comments`,
				{
					method: 'POST',
					device: newDevice(),
					body: { id: `t_${crypto.randomUUID().replace(/-/g, '').slice(0, 18)}`, text: 'Nice', showName: false },
				},
			],
		];
		for (const [path, options] of writes) {
			const response = await callWorker(path, { ...options, env: PAUSED });
			expect(response.status, `${options.method} ${path}`).toBe(503);
			expect(response.headers.get('Retry-After')).toBe('300');
			expect(await response.json()).toEqual({ code: 'WRITES_PAUSED', error: WRITES_PAUSED_MESSAGE });
		}
		expect(WRITES_PAUSED_MESSAGE).toBe('Posting, likes and reports are paused for a few minutes. Playing still works.');

		const reads = ['/community/packs', `/community/packs/${pack.id}`, '/ideas', `/ideas/${idea.id}`];
		for (const path of reads) expect((await callWorker(path, { env: PAUSED })).status, path).toBe(200);
		// Taking a pack down still works, and nothing above changed it.
		expect(
			(await callWorker(`/community/packs/${pack.id}`, { method: 'DELETE', headers: { 'X-Owner-Key': ownerKey }, env: PAUSED })).status,
		).toBe(200);
	});

	it('is off unless the switch says on', async () => {
		expect((await share({ env: { COMMUNITY_WRITES_PAUSED: 'off' } })).status).toBe(201);
	});
});

describe('the pack list edge cache', () => {
	it('keeps the anonymous list for a short while in each data center when switched on', async () => {
		const word = madeUpWord();
		expect(await total(`?q=${word}`, { env: EDGE })).toBe(0);
		await share({}, { draft: packDraft({ title: `${word} cached` }) });

		// Served from the cache: the new pack does not show yet, also for the
		// same list asked for in a different way.
		expect(await total(`?q=${word}`, { env: EDGE })).toBe(0);
		expect(await total(`?q=${word.toUpperCase()}&sort=bogus&utm=x`, { env: EDGE })).toBe(0);
		// The library itself has it, and the cache is skipped when switched off
		// or when the request carries a sign-in.
		expect(await total(`?q=${word}`)).toBe(1);
		expect(await total(`?q=${word}`, { env: EDGE, headers: { Authorization: 'Bearer someone' } })).toBe(1);
		// A different page or sort is its own entry.
		expect(await total(`?q=${word}&sort=new`, { env: EDGE })).toBe(1);
	});

	it('builds one key for the same list however it was typed', () => {
		const key = (search: string) => {
			const url = new URL(`https://example.com/community/packs${search}`);
			return listCacheKey(url, listQuery(url));
		};
		expect(key('?q=Zebra&topics=fun,school&utm=1')).toBe(key('?topics=school,fun,pets&q=zebra&sort=played'));
		expect(key('?q=zebra&offset=12')).not.toBe(key('?q=zebra'));
		expect(key('?q=zebra&kid=1')).not.toBe(key('?q=zebra'));
		expect(key('')).toMatch(/^https:\/\/example\.com\/community\/packs\?/);
	});

	it('never keeps a pack page, which says whether this browser liked it', async () => {
		const { pack } = await shared();
		const device = newDevice();
		const before = await callWorker(`/community/packs/${pack.id}`, { device, env: EDGE });
		expect(((await before.json()) as { pack: { likedByMe: boolean } }).pack.likedByMe).toBe(false);
		await callWorker(`/community/packs/${pack.id}/like`, { method: 'POST', device });
		const after = await callWorker(`/community/packs/${pack.id}`, { device, env: EDGE });
		expect(((await after.json()) as { pack: { likedByMe: boolean } }).pack.likedByMe).toBe(true);
		expect(after.headers.get('Cache-Control')).toBe('no-store');
	});
});

describe('the "are you a person" check', () => {
	it('refuses a share, a report or an idea when Turnstile fails, and stores nothing', async () => {
		const failing = fakeTurnstile('failed');
		const { pack } = await shared();
		restoreTurnstile = replaceCommunityTurnstileForTests(failing.make);

		const word = madeUpWord();
		const refusedShare = await share(
			{ address: '203.0.113.9' },
			{ draft: packDraft({ title: `${word} bot` }), turnstileToken: 'bad-token' },
		);
		expect(refusedShare.status).toBe(403);
		expect(await refusedShare.json()).toMatchObject({ code: 'TURNSTILE_REQUIRED' });
		expect(await total(`?q=${word}`)).toBe(0);

		const refusedReport = await callWorker(`/community/packs/${pack.id}/report`, {
			method: 'POST',
			device: newDevice(),
			body: { reason: 'spam' },
		});
		expect(refusedReport.status).toBe(403);
		expect(await refusedReport.json()).toMatchObject({ code: 'TURNSTILE_REQUIRED' });

		const draft = ideaDraft({ turnstileToken: 'bad-token' });
		const refusedIdea = await callWorker('/ideas', { method: 'POST', device: newDevice(), body: draft });
		expect(refusedIdea.status).toBe(403);
		expect(await refusedIdea.json()).toMatchObject({ code: 'TURNSTILE_REQUIRED' });
		expect((await callWorker(`/ideas/${draft.id}`)).status).toBe(404);

		expect(failing.calls.map((asked) => [asked.action, asked.token])).toEqual([
			['share', 'bad-token'],
			['report', null],
			['idea', 'bad-token'],
		]);
		expect(failing.calls[0]?.remoteIp).toBe('203.0.113.9');
	});

	it('lets a share, a report and an idea through when Turnstile passes or is not set up', async () => {
		const passing = fakeTurnstile('passed');
		restoreTurnstile = replaceCommunityTurnstileForTests(passing.make);
		expect((await share({}, { turnstileToken: 'good-token' })).status).toBe(201);
		const { pack } = await shared();
		expect(
			(
				await callWorker(`/community/packs/${pack.id}/report`, {
					method: 'POST',
					device: newDevice(),
					body: { reason: 'spam', turnstileToken: 'good-token' },
				})
			).status,
		).toBe(200);
		expect(
			(await callWorker('/ideas', { method: 'POST', device: newDevice(), body: ideaDraft({ turnstileToken: 'good-token' }) })).status,
		).toBe(201);
		expect(passing.calls.map((asked) => asked.action)).toEqual(['share', 'share', 'report', 'idea']);

		restoreTurnstile();
		restoreTurnstile = replaceCommunityTurnstileForTests(fakeTurnstile('not-configured').make);
		expect((await share()).status).toBe(201);
	});

	it('asks only after the cheap checks, so a bad pack never spends a check', async () => {
		const counting = fakeTurnstile('passed');
		restoreTurnstile = replaceCommunityTurnstileForTests(counting.make);
		const unkind = await share({}, { draft: packDraft({ title: 'shit list' }), turnstileToken: 'token' });
		expect(unkind.status).toBe(422);
		const noDevice = await callWorker('/community/packs', { method: 'POST', body: { draft: packDraft(), turnstileToken: 'token' } });
		expect(noDevice.status).toBe(400);
		expect(counting.calls).toHaveLength(0);
	});
});

describe('plays', () => {
	it('send their browser id from the web app; a play without one is refused', async () => {
		const { pack } = await shared();
		const refused = await callWorker(`/community/packs/${pack.id}/play`, { method: 'POST' });
		expect(refused.status).toBe(400);
		expect(await refused.json()).toMatchObject({ code: 'DEVICE_REQUIRED' });
	});
});
