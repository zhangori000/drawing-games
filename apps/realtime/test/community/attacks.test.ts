import {
	communityLikeSchema,
	communityPackListSchema,
	communityPackSchema,
	communityPublishedSchema,
	type CommunityPackDraft,
} from '@drawing-games/protocol';
import { env, runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

import { PACK_LIBRARY_LIMITS, PACK_LIBRARY_NAME } from '../../src/community/pack-library';
import { actorStub, signup, uniqueUsername } from '../accounts/helpers';
import { WEB_APP_ORIGIN } from '../web-origin';
import { ADMIN, callWorker, newDevice, packDraft, uniqueAddress, type CommunityCall } from './helpers';

/**
 * The review's attacker (docs/security/2026-12-05-review.md): a script that
 * invents browser ids at will and switches addresses, against the rules that
 * count internet connections.
 */

const library = () => env.PACK_LIBRARY.getByName(PACK_LIBRARY_NAME);
const EDGE = { LIST_EDGE_CACHE: 'on' } as const;

function madeUpWord(): string {
	return `zq${crypto
		.randomUUID()
		.replace(/[^a-f]/g, '')
		.slice(0, 10)}`;
}

let nextIpv6Site = Math.floor(Math.random() * 60_000);

/** A fresh IPv6 /48 site; the function gives addresses in it on different /64s. */
function ipv6Site(): (subnet: number) => string {
	nextIpv6Site = (nextIpv6Site + 1) % 65_536;
	const site = nextIpv6Site.toString(16);
	return (subnet) => `2001:db8:${site}:${subnet.toString(16)}::${(subnet % 9) + 1}`;
}

function share(device: string, overrides: Partial<CommunityPackDraft> = {}, options: CommunityCall = {}) {
	return callWorker('/community/packs', { method: 'POST', device, body: { draft: packDraft(overrides) }, ...options });
}

async function shared(overrides: Partial<CommunityPackDraft> = {}) {
	const response = await share(newDevice(), overrides);
	expect(response.status).toBe(201);
	return communityPublishedSchema.parse(await response.json());
}

async function list(search: string, options: CommunityCall = {}) {
	const response = await callWorker(`/community/packs${search}`, options);
	expect(response.status).toBe(200);
	return { response, list: communityPackListSchema.parse(await response.clone().json()) };
}

async function report(packId: string, device: string, address: string) {
	const response = await callWorker(`/community/packs/${packId}/report`, { method: 'POST', device, address, body: { reason: 'unkind' } });
	expect(response.status).toBe(200);
}

async function play(packId: string, device: string, address: string) {
	expect((await callWorker(`/community/packs/${packId}/play`, { method: 'POST', device, address })).status).toBe(200);
}

async function like(packId: string, device: string, address: string) {
	const response = await callWorker(`/community/packs/${packId}/like`, { method: 'POST', device, address });
	expect(response.status).toBe(200);
	return communityLikeSchema.parse(await response.json());
}

function review(packId: string, body: Record<string, unknown>) {
	return callWorker(`/community/packs/${packId}/review`, { method: 'POST', body, headers: ADMIN });
}

function stored(packId: string) {
	return runInDurableObject(library(), (_library, state) => {
		const sql = state.storage.sql;
		return {
			...sql
				.exec<{
					plays: number;
					play_networks: number;
					trend: number;
					likes: number;
					like_networks: number;
					hidden: number;
					cleared: number;
					updated_at: number;
				}>(`SELECT plays, play_networks, trend, likes, like_networks, hidden, cleared, updated_at FROM packs WHERE id = ?`, packId)
				.one(),
			likeRows: Number(sql.exec(`SELECT COUNT(*) AS total FROM pack_likes WHERE pack_id = ?`, packId).one().total),
			likeNetworkRows: Number(
				sql.exec(`SELECT COUNT(DISTINCT network_hash) AS total FROM pack_likes WHERE pack_id = ?`, packId).one().total,
			),
		};
	});
}

describe('hiding someone else’s pack', () => {
	it('fails with any number of invented browsers on one connection', async () => {
		const { pack } = await shared();
		const home = uniqueAddress();
		// 18 stays under the per-address rate limit (20 at once), which would stop the script sooner.
		for (let made = 0; made < 18; made += 1) await report(pack.id, newDevice(), home);
		expect((await stored(pack.id)).hidden).toBe(0);
	});

	it('fails with one browser that keeps switching addresses', async () => {
		const { pack } = await shared();
		const roaming = newDevice();
		for (let made = 0; made < 8; made += 1) await report(pack.id, roaming, uniqueAddress());
		expect((await stored(pack.id)).hidden).toBe(0);
	});

	it('fails when every report comes from a different /64 inside one IPv6 site', async () => {
		const { pack } = await shared();
		const site = ipv6Site();
		for (let subnet = 1; subnet <= 12; subnet += 1) await report(pack.id, newDevice(), site(subnet));
		expect((await stored(pack.id)).hidden).toBe(0);
	});

	it('fails with many browsers on two connections, and works only once a third connection reports', async () => {
		const { pack } = await shared();
		const [first, second] = [uniqueAddress(), uniqueAddress()];
		for (let made = 0; made < 10; made += 1) await report(pack.id, newDevice(), made % 2 === 0 ? first : second);
		expect((await stored(pack.id)).hidden).toBe(0);
		await report(pack.id, newDevice(), uniqueAddress());
		expect((await stored(pack.id)).hidden).toBe(1);
	});
});

describe('pushing a pack up the lists', () => {
	it('gets one Trending play a day per connection, however many browsers or /64s play it', async () => {
		const word = madeUpWord();
		const pushed = await shared({ title: `${word} pushed` });
		const honest = await shared({ title: `${word} honest` });
		const home = uniqueAddress();
		for (let made = 0; made < 30; made += 1) await play(pushed.pack.id, newDevice(), home);
		const site = ipv6Site();
		for (let subnet = 1; subnet <= 10; subnet += 1) await play(pushed.pack.id, newDevice(), site(subnet));
		const roaming = newDevice();
		for (let made = 0; made < 5; made += 1) await play(pushed.pack.id, roaming, uniqueAddress());
		for (let made = 0; made < 3; made += 1) await play(honest.pack.id, newDevice(), uniqueAddress());

		// Home, the IPv6 site and the roaming browser's first address: 3 networks.
		expect(await stored(pushed.pack.id)).toMatchObject({ play_networks: 3, trend: 3, plays: 41 });
		const trending = new Map((await list(`?q=${word}&sort=trending`)).list.packs.map((pack) => [pack.id, pack.playsThisWeek]));
		expect(trending).toEqual(
			new Map([
				[pushed.pack.id, 3],
				[honest.pack.id, 3],
			]),
		);
		await play(honest.pack.id, newDevice(), uniqueAddress());
		expect((await list(`?q=${word}&sort=trending`)).list.packs[0]?.id).toBe(honest.pack.id);
		expect((await list(`?q=${word}&sort=played`)).list.packs[0]?.id).toBe(honest.pack.id);
	});

	it('gets one “Most liked” vote per connection, and taking likes back on other networks never leaves a count behind', async () => {
		const { pack } = await shared();
		const home = uniqueAddress();
		for (let made = 0; made < 20; made += 1) await like(pack.id, newDevice(), home);
		expect(await stored(pack.id)).toMatchObject({ likes: 20, like_networks: 1 });

		// A script toggles likes from a few browsers while moving between a few
		// networks. The kept counts must always match the likes stored.
		const browsers = Array.from({ length: 5 }, () => newDevice());
		const networks = [uniqueAddress(), uniqueAddress(), home];
		let seed = 7;
		const pick = (count: number) => {
			seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
			return seed % count;
		};
		for (let step = 0; step < 60; step += 1) {
			await like(pack.id, browsers[pick(browsers.length)] ?? '', networks[pick(networks.length)] ?? home);
			const now = await stored(pack.id);
			expect(now.likes, `step ${step}`).toBe(now.likeRows);
			expect(now.like_networks, `step ${step}`).toBe(now.likeNetworkRows);
		}
	});

	it('keeps idea likes counted per connection through likes, unlikes, merges and unmerges', async () => {
		const board = env.IDEA_BOARD.getByName(`attack-${crypto.randomUUID()}`);
		const post = (id: string, title: string) =>
			board.post({ id, title, details: '', topic: 'other', author: null, owner: `owner-${id}`, network: 'poster' });
		await post('idea_attack_one1', 'Bigger brushes please');
		await post('idea_attack_two2', 'Night mode for drawing');
		const check = () =>
			runInDurableObject(board, (_board, state) => {
				const sql = state.storage.sql;
				for (const row of sql.exec<{ id: string; likes: number; like_networks: number }>(
					`SELECT id, likes, like_networks FROM ideas WHERE merged_into IS NULL`,
				)) {
					const truth = sql
						.exec<{ devices: number; networks: number }>(
							`SELECT COUNT(DISTINCT device) AS devices, COUNT(DISTINCT network) AS networks FROM idea_likes WHERE root_id = ?`,
							row.id,
						)
						.one();
					expect([row.id, row.likes, row.like_networks]).toEqual([row.id, truth.devices, truth.networks]);
				}
			});
		let seed = 11;
		const pick = (count: number) => {
			seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
			return seed % count;
		};
		const ideas = ['idea_attack_one1', 'idea_attack_two2'];
		for (let step = 0; step < 50; step += 1) {
			if (step === 20) await board.merge('idea_attack_one1', 'idea_attack_two2');
			if (step === 35) {
				const merged = await runInDurableObject(board, (_board, state) =>
					state.storage.sql.exec<{ id: string }>(`SELECT id FROM ideas WHERE merged_into IS NOT NULL`).toArray(),
				);
				if (merged[0] !== undefined) await board.unmerge(merged[0].id);
			}
			await board.setLike(ideas[pick(2)] ?? '', `browser-${pick(6)}`, `network-${pick(3)}`, pick(3) !== 0);
			await check();
		}
	});
});

describe('flooding the library with shares', () => {
	it('stops at the per-connection cap whatever browser ids are sent', async () => {
		const home = uniqueAddress();
		const answers: number[] = [];
		for (let made = 0; made < PACK_LIBRARY_LIMITS.sharesPerNetworkPerDay + 5; made += 1) {
			answers.push((await share(newDevice(), { title: `Flood ${made}` }, { address: home })).status);
		}
		expect(answers.filter((status) => status === 201)).toHaveLength(PACK_LIBRARY_LIMITS.sharesPerNetworkPerDay);
		expect(answers.slice(PACK_LIBRARY_LIMITS.sharesPerNetworkPerDay).every((status) => status === 429)).toBe(true);
	});

	it('stops at the same cap when each share comes from another /64 of one IPv6 site', async () => {
		const site = ipv6Site();
		const answers: number[] = [];
		for (let subnet = 1; subnet <= PACK_LIBRARY_LIMITS.sharesPerNetworkPerDay + 3; subnet += 1) {
			answers.push((await share(newDevice(), { title: `Flood v6 ${subnet}` }, { address: site(subnet) })).status);
		}
		expect(answers.filter((status) => status === 201)).toHaveLength(PACK_LIBRARY_LIMITS.sharesPerNetworkPerDay);
	});
});

describe('getting an abusive pack marked as fine', () => {
	async function hiddenPack() {
		const published = await shared();
		for (let made = 0; made < PACK_LIBRARY_LIMITS.reportsThatHide; made += 1) await report(published.pack.id, newDevice(), uniqueAddress());
		expect((await stored(published.pack.id)).hidden).toBe(1);
		return published;
	}

	it('lets the developer read a hidden pack’s words before deciding, and nobody else', async () => {
		const { pack } = await hiddenPack();
		const asDeveloper = await callWorker(`/community/packs/${pack.id}`, { headers: ADMIN });
		expect(asDeveloper.status).toBe(200);
		const seen = communityPackSchema.parse(((await asDeveloper.json()) as { pack: unknown }).pack);
		expect(seen).toMatchObject({ hidden: true, mine: false });
		expect(seen.words.map((word) => word.term)).toContain('kettle');

		expect((await callWorker(`/community/packs/${pack.id}`, { device: newDevice() })).status).toBe(404);
		expect((await callWorker(`/community/packs/${pack.id}`, { headers: { Authorization: 'Bearer not-the-admin-key' } })).status).toBe(404);
	});

	it('refuses to restore a pack the maker changed after the developer looked at it', async () => {
		const { pack, ownerKey } = await hiddenPack();
		// The version the developer saw is a minute old, so the edit below is surely newer.
		const looked = await runInDurableObject(library(), (_library, state) => {
			state.storage.sql.exec(`UPDATE packs SET updated_at = updated_at - 60000 WHERE id = ?`, pack.id);
			return Number(state.storage.sql.exec(`SELECT updated_at FROM packs WHERE id = ?`, pack.id).one().updated_at);
		});
		const edited = await callWorker(`/community/packs/${pack.id}`, {
			method: 'PUT',
			body: { draft: packDraft({ title: 'Swapped in after the look' }) },
			headers: { 'X-Owner-Key': ownerKey },
		});
		expect(edited.status).toBe(200);

		const stale = await review(pack.id, { action: 'restore', updatedAt: looked });
		expect(stale.status).toBe(409);
		expect(await stale.json()).toEqual({
			code: 'CHANGED',
			error: 'The maker changed this pack after you loaded the list. Look at it again before you decide.',
		});
		expect(await stored(pack.id)).toMatchObject({ hidden: 1, cleared: 0 });

		// Hiding or removing never needs a fresh look.
		expect((await review(pack.id, { action: 'hide', updatedAt: looked })).status).toBe(200);
		const current = (await stored(pack.id)).updated_at;
		expect((await review(pack.id, { action: 'restore', updatedAt: current })).status).toBe(200);
		expect(await stored(pack.id)).toMatchObject({ hidden: 0, cleared: 1 });
	});

	it('still accepts a decision without a version from an older admin page, and refuses a version that is not a time', async () => {
		const { pack } = await hiddenPack();
		expect((await review(pack.id, { action: 'restore', updatedAt: 'yesterday' })).status).toBe(400);
		expect((await review(pack.id, { action: 'restore' })).status).toBe(200);
		expect(await stored(pack.id)).toMatchObject({ hidden: 0, cleared: 1 });
	});
});

describe('the edge-cached pack list', () => {
	it('is the same for every browser and carries nothing about the one that asked', async () => {
		const word = madeUpWord();
		const { pack } = await shared({ title: `${word} cached` });
		const fan = newDevice();
		await like(pack.id, fan, uniqueAddress());

		const forFan = await list(`?q=${word}`, { env: EDGE, device: fan, headers: { Origin: WEB_APP_ORIGIN } });
		const forStranger = await list(`?q=${word}`, { env: EDGE, device: newDevice() });
		expect(await forStranger.response.text()).toBe(await forFan.response.text());
		for (const listed of forFan.list.packs) {
			expect(Object.keys(listed)).not.toEqual(expect.arrayContaining(['likedByMe']));
			expect(Object.keys(listed)).not.toEqual(expect.arrayContaining(['mine']));
		}
		// CORS is added for each request at the front door, never kept in the cache.
		expect(forFan.response.headers.get('Access-Control-Allow-Origin')).toBe(WEB_APP_ORIGIN);
		expect(forStranger.response.headers.get('Access-Control-Allow-Origin')).toBeNull();
		const fromElsewhere = await list(`?q=${word}`, { env: EDGE, headers: { Origin: 'https://copycat.example' } });
		expect(fromElsewhere.response.headers.get('Access-Control-Allow-Origin')).toBeNull();
	});
});

describe('a username saved before display names went through the word filter', () => {
	it('never goes public on a pack or an idea, and the player can still share without it', async () => {
		const username = uniqueUsername('legacy');
		const session = await signup(username, undefined, 'Kind Name');
		await runInDurableObject(actorStub(username), (_actor, state) => {
			state.storage.sql.exec(`UPDATE account SET display_name = 'ꜰᴜᴄᴋ face' WHERE id = 1`);
		});
		const signedIn = { Authorization: `Bearer ${session.token}` };

		const named = await share(newDevice(), { showName: true }, { headers: signedIn });
		expect(named.status).toBe(422);
		expect(await named.json()).toEqual({
			code: 'UNKIND',
			error: 'Your username can’t go on a shared pack. Change it in your account, or share without your name.',
		});
		expect((await share(newDevice(), { showName: false }, { headers: signedIn })).status).toBe(201);

		const { pack, ownerKey } = await shared();
		const renamed = await callWorker(`/community/packs/${pack.id}`, {
			method: 'PUT',
			body: { draft: packDraft({ showName: true }) },
			headers: { 'X-Owner-Key': ownerKey, ...signedIn },
		});
		expect(renamed.status).toBe(422);

		const idea = await callWorker('/ideas', {
			method: 'POST',
			device: newDevice(),
			headers: signedIn,
			body: {
				id: `t_${crypto.randomUUID().replace(/-/g, '').slice(0, 18)}`,
				title: 'Bigger brushes',
				details: '',
				topic: 'other',
				showName: true,
			},
		});
		expect(idea.status).toBe(422);
		expect(await idea.json()).toMatchObject({ code: 'UNKIND' });
	});
});
