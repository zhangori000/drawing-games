import {
	communityLikeSchema,
	communityPackListSchema,
	communityPackSchema,
	communityPublishedSchema,
	communityReportedListSchema,
	type CommunityPackDraft,
} from '@drawing-games/protocol';
import { describe, expect, it } from 'vitest';

import { MAX_LIKE_PATTERN_BYTES, cleanPackDraft, likePattern } from '../src/community/clean';
import { PACK_LIBRARY_LIMITS } from '../src/community/pack-library';
import { findUnkindWord } from '../src/moderation';
import { ADMIN, callWorker, newDevice, packDraft } from './community/helpers';

/**
 * Each call comes from its own made-up address unless a test names one, so
 * per-network rules act like the per-browser ones here; the network rules
 * have their own tests in test/community/.
 */
function call(
	path: string,
	method: string,
	device: string | null,
	body?: unknown,
	extraHeaders: Record<string, string> = {},
): Promise<Response> {
	return callWorker(path, { method, device, body, headers: extraHeaders });
}

const draft = packDraft;

async function share(device: string, overrides: Partial<CommunityPackDraft> = {}) {
	const response = await call('/community/packs', 'POST', device, { draft: draft(overrides) });
	expect(response.status).toBe(201);
	return communityPublishedSchema.parse(await response.json());
}

async function list(search: string) {
	const response = await call(`/community/packs${search}`, 'GET', null);
	expect(response.status).toBe(200);
	return communityPackListSchema.parse(await response.json());
}

describe('cleaning a shared pack', () => {
	it('drops repeats and words of the wrong length, and trims the title', () => {
		const cleaned = cleanPackDraft(
			draft({
				title: '   Kitchen   things  ',
				words: ['kettle', 'Kettle', 'a', 'toaster', 'whisk', 'ladle', 'sieve', 'x'.repeat(40)].map((term) => ({
					term,
					definition: '  boils  water ',
				})),
			}),
		);
		expect(cleaned.ok && cleaned.pack.title).toBe('Kitchen things');
		expect(cleaned.ok && cleaned.pack.words.map((word) => word.term)).toEqual(['kettle', 'toaster', 'whisk', 'ladle', 'sieve']);
		expect(cleaned.ok && cleaned.pack.words[0]?.definition).toBe('boils water');
	});

	it('refuses a pack with too few words, a short title, or an unkind word', () => {
		expect(cleanPackDraft(draft({ words: [{ term: 'kettle', definition: null }] }))).toMatchObject({ ok: false, code: 'WORDS' });
		expect(cleanPackDraft(draft({ title: 'ab' }))).toMatchObject({ ok: false, code: 'TITLE' });
		expect(cleanPackDraft(draft({ description: 'what the fuck' }))).toMatchObject({ ok: false, code: 'UNKIND' });
	});

	it('finds unkind words written with look-alike characters, and leaves innocent words alone', () => {
		expect(findUnkindWord(['sh1t happens'])).toBe('shit');
		expect(findUnkindWord(['Scunthorpe', 'cockatoo', 'grape', 'assess'])).toBeNull();
	});

	it('escapes search wildcards', () => {
		expect(likePattern('50%_off')).toBe('%50\\%\\_off%');
	});

	it('keeps every search pattern within the 50 bytes Cloudflare allows (live-data finding F3)', () => {
		const bytes = (text: string) => new TextEncoder().encode(text).length;
		const searches = [
			'a'.repeat(60),
			'猫'.repeat(30),
			'🦊'.repeat(20),
			'é'.repeat(40),
			'%_\\'.repeat(20),
			`${'a'.repeat(47)}%`,
			`${'a'.repeat(46)}🦊`,
		];
		for (const search of searches) {
			const pattern = likePattern(search);
			expect(bytes(pattern)).toBeLessThanOrEqual(MAX_LIKE_PATTERN_BYTES);
			expect(pattern.startsWith('%') && pattern.endsWith('%')).toBe(true);
			// Never ends inside an escape: a lone backslash before the closing % would escape it.
			expect(pattern.slice(1, -1)).not.toMatch(/(^|[^\\])(\\\\)*\\$/);
			expect(pattern).not.toContain('\uFFFD');
		}
		expect(likePattern('a'.repeat(60))).toBe(`%${'a'.repeat(48)}%`);
		expect(likePattern(`${'a'.repeat(47)}%`)).toBe(`%${'a'.repeat(47)}%`);
		expect(likePattern('🦊'.repeat(20))).toBe(`%${'🦊'.repeat(12)}%`);
		expect(likePattern('kitchen things')).toBe('%kitchen things%');
	});
});

describe('community word packs', () => {
	it('shares a pack, lists it, and shows its words', async () => {
		const device = newDevice();
		const { pack, ownerKey } = await share(device, { title: 'Zebra crossing words', topics: ['school', 'fun'] });
		expect(ownerKey.length).toBeGreaterThanOrEqual(16);
		expect(pack).toMatchObject({ title: 'Zebra crossing words', wordCount: 6, maker: null, mine: true, plays: 0, likes: 0 });

		const found = await list('?q=zebra%20crossing');
		expect(found.packs.map((entry) => entry.id)).toEqual([pack.id]);
		expect((await list('?q=toaster&topics=school')).packs.some((entry) => entry.id === pack.id)).toBe(true);
		expect((await list('?q=zebra%20crossing&topics=books')).total).toBe(0);
		expect((await list('?q=zebra%20crossing&defs=1')).total).toBe(0);

		const detail = await call(`/community/packs/${pack.id}`, 'GET', newDevice());
		const seen = communityPackSchema.parse(((await detail.json()) as { pack: unknown }).pack);
		expect(seen.mine).toBe(false);
		expect(seen.words).toHaveLength(6);
	});

	it('refuses a share without a browser id or with an unkind word', async () => {
		expect((await call('/community/packs', 'POST', null, { draft: draft() })).status).toBe(400);
		const unkind = await call('/community/packs', 'POST', newDevice(), { draft: draft({ title: 'shit list' }) });
		expect(unkind.status).toBe(422);
		expect(((await unkind.json()) as { code: string }).code).toBe('UNKIND');
	});

	it('never shows a name the client typed, only a signed-in account name', async () => {
		const { pack } = await share(newDevice(), { showName: true });
		expect(pack.maker).toBeNull();
	});

	it('counts one like per browser and toggles it', async () => {
		const { pack } = await share(newDevice());
		const fan = newDevice();
		const first = communityLikeSchema.parse(await (await call(`/community/packs/${pack.id}/like`, 'POST', fan)).json());
		expect(first).toEqual({ likes: 1, likedByMe: true });
		const other = communityLikeSchema.parse(await (await call(`/community/packs/${pack.id}/like`, 'POST', newDevice())).json());
		expect(other.likes).toBe(2);
		const again = communityLikeSchema.parse(await (await call(`/community/packs/${pack.id}/like`, 'POST', fan)).json());
		expect(again).toEqual({ likes: 1, likedByMe: false });
	});

	it('counts a play once per browser per day and uses it for trending', async () => {
		const { pack } = await share(newDevice(), { title: 'Trending quokka pack' });
		const player = newDevice();
		await call(`/community/packs/${pack.id}/play`, 'POST', player);
		await call(`/community/packs/${pack.id}/play`, 'POST', player);
		await call(`/community/packs/${pack.id}/play`, 'POST', newDevice());
		const found = (await list('?q=quokka&sort=trending')).packs[0];
		expect(found).toMatchObject({ plays: 2, playsThisWeek: 2 });
	});

	it('lets only the owner key change or stop sharing a pack', async () => {
		const device = newDevice();
		const { pack, ownerKey } = await share(device, { title: 'Owner only pack' });
		const wrong = await call(`/community/packs/${pack.id}`, 'PUT', device, { ownerKey: 'x'.repeat(32), draft: draft({ title: 'Stolen' }) });
		expect(wrong.status).toBe(403);
		const changed = await call(`/community/packs/${pack.id}`, 'PUT', null, { ownerKey, draft: draft({ title: 'Owner renamed pack' }) });
		expect(changed.status).toBe(200);
		expect(((await changed.json()) as { pack: { title: string } }).pack.title).toBe('Owner renamed pack');
		expect((await call(`/community/packs/${pack.id}`, 'DELETE', device, { ownerKey: 'y'.repeat(32) })).status).toBe(403);
		expect((await call(`/community/packs/${pack.id}`, 'DELETE', null, { ownerKey })).status).toBe(200);
		expect((await call(`/community/packs/${pack.id}`, 'GET', null)).status).toBe(404);
	});

	it('hides a pack after enough different reports, and the developer can restore it', async () => {
		const owner = newDevice();
		const { pack } = await share(owner, { title: 'Reported narwhal pack' });
		const reporter = newDevice();
		for (let repeat = 0; repeat < PACK_LIBRARY_LIMITS.reportsThatHide + 2; repeat += 1) {
			await call(`/community/packs/${pack.id}/report`, 'POST', reporter, { reason: 'spam' });
		}
		expect((await list('?q=narwhal')).total).toBe(1);
		for (let extra = 1; extra < PACK_LIBRARY_LIMITS.reportsThatHide; extra += 1) {
			await call(`/community/packs/${pack.id}/report`, 'POST', newDevice(), { reason: 'unkind', note: 'not nice' });
		}
		expect((await list('?q=narwhal')).total).toBe(0);
		expect((await call(`/community/packs/${pack.id}`, 'GET', newDevice())).status).toBe(404);
		expect((await call(`/community/packs/${pack.id}`, 'GET', owner)).status).toBe(200);

		expect((await call('/community/reports', 'GET', null)).status).toBe(404);
		expect((await call(`/community/packs/${pack.id}/review`, 'POST', null, { action: 'restore' })).status).toBe(404);
		expect((await call('/community/reports', 'GET', null, undefined, { Authorization: 'Bearer wrong-key-wrong-key' })).status).toBe(404);
		const reports = communityReportedListSchema.parse(await (await call('/community/reports', 'GET', null, undefined, ADMIN)).json());
		expect(reports.packs.find((entry) => entry.pack.id === pack.id)).toMatchObject({ hidden: true });

		expect((await call(`/community/packs/${pack.id}/review`, 'POST', null, { action: 'restore' }, ADMIN)).status).toBe(200);
		expect((await list('?q=narwhal')).total).toBe(1);
		for (let extra = 0; extra < PACK_LIBRARY_LIMITS.reportsThatHide; extra += 1) {
			await call(`/community/packs/${pack.id}/report`, 'POST', newDevice(), { reason: 'spam' });
		}
		expect((await list('?q=narwhal')).total).toBe(1);
	});

	it('limits how many packs one browser shares in a day', async () => {
		const device = newDevice();
		for (let made = 0; made < PACK_LIBRARY_LIMITS.sharesPerDevicePerDay; made += 1) await share(device, { title: `Daily pack ${made}` });
		const refused = await call('/community/packs', 'POST', device, { draft: draft() });
		expect(refused.status).toBe(429);
		expect(((await refused.json()) as { code: string }).code).toBe('TOO_MANY_TODAY');
	});

	it('pages a long list', async () => {
		const first = await list('?sort=new');
		expect(first.packs.length).toBeLessThanOrEqual(12);
		if (first.nextOffset !== null) {
			const second = await list(`?sort=new&offset=${first.nextOffset}`);
			expect(second.packs[0]?.id).not.toBe(first.packs[0]?.id);
		}
	});
});
