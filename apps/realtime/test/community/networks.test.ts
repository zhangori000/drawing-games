import {
	communityLikeSchema,
	communityPackListSchema,
	communityPackSchema,
	communityPublishedSchema,
	communityReportedListSchema,
	type CommunityPackDraft,
} from '@drawing-games/protocol';
import { env, runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

import { cleanPackDraft, searchTextOf } from '../../src/community/clean';
import { PACK_LIBRARY_LIMITS, PACK_LIBRARY_NAME, type PackLibrary, type PackOwner } from '../../src/community/pack-library';
import type { Alert } from '../../src/load/alerts';
import { utcDay } from '../../src/usage/tally';
import { WEB_APP_ORIGIN } from '../web-origin';
import { ADMIN, callWorker, newDevice, packDraft, uniqueAddress, type CommunityCall } from './helpers';

const library = () => env.PACK_LIBRARY.getByName(PACK_LIBRARY_NAME);

/** A word no other test uses, so searches find only this test's packs. */
function madeUpWord(): string {
	return `zq${crypto
		.randomUUID()
		.replace(/[^a-f]/g, '')
		.slice(0, 10)}`;
}

async function share(device: string, overrides: Partial<CommunityPackDraft> = {}, options: CommunityCall = {}) {
	const response = await callWorker('/community/packs', { method: 'POST', device, body: { draft: packDraft(overrides) }, ...options });
	expect(response.status).toBe(201);
	return communityPublishedSchema.parse(await response.json());
}

async function list(search: string) {
	const response = await callWorker(`/community/packs${search}`);
	expect(response.status).toBe(200);
	return communityPackListSchema.parse(await response.json());
}

function play(packId: string, device: string | null, address?: string) {
	return callWorker(`/community/packs/${packId}/play`, { method: 'POST', device, ...(address === undefined ? {} : { address }) });
}

async function like(packId: string, device: string, address?: string) {
	const response = await callWorker(`/community/packs/${packId}/like`, {
		method: 'POST',
		device,
		...(address === undefined ? {} : { address }),
	});
	expect(response.status).toBe(200);
	return communityLikeSchema.parse(await response.json());
}

function report(packId: string, device: string, address?: string) {
	return callWorker(`/community/packs/${packId}/report`, {
		method: 'POST',
		device,
		body: { reason: 'unkind' },
		...(address === undefined ? {} : { address }),
	});
}

function counters(packId: string) {
	return runInDurableObject(library(), (_library, state) =>
		state.storage.sql
			.exec<{
				plays: number;
				play_networks: number;
				trend: number;
				likes: number;
				like_networks: number;
				cleared: number;
				needs_review: number;
				hidden: number;
			}>(`SELECT plays, play_networks, trend, likes, like_networks, cleared, needs_review, hidden FROM packs WHERE id = ?`, packId)
			.one(),
	);
}

async function reportedList() {
	const response = await callWorker('/community/reports', { headers: ADMIN });
	expect(response.status).toBe(200);
	return communityReportedListSchema.parse(await response.json()).packs;
}

describe('plays', () => {
	it('need a browser id', async () => {
		const { pack } = await share(newDevice());
		const refused = await play(pack.id, null);
		expect(refused.status).toBe(400);
		expect(await refused.json()).toMatchObject({ code: 'DEVICE_REQUIRED' });
		expect((await counters(pack.id)).plays).toBe(0);
	});

	it('are counted once per browser per day, from marks kept in storage rather than memory', async () => {
		const { pack } = await share(newDevice());
		const player = newDevice();
		expect((await play(pack.id, player)).status).toBe(200);
		expect((await play(pack.id, player)).status).toBe(200);
		expect((await counters(pack.id)).plays).toBe(1);
		const marks = await runInDurableObject(library(), (_library, state) =>
			state.storage.sql
				.exec<{ day: string; network_hash: string }>(`SELECT day, network_hash FROM play_marks WHERE pack_id = ?`, pack.id)
				.toArray(),
		);
		expect(marks).toEqual([{ day: utcDay(Date.now()), network_hash: expect.stringMatching(/^[0-9a-f]{64}$/) }]);

		// A fresh library that never saw the play in memory still finds the mark.
		// (Evicting the shared one would wait 20 s for its usage report.)
		const stub = env.PACK_LIBRARY.getByName(`plays-${crypto.randomUUID()}`);
		const cleaned = cleanPackDraft(packDraft());
		if (!cleaned.ok) throw new Error('the test pack should be clean');
		const shared = await stub.share(cleaned.pack, { deviceHash: 'maker', networkHash: 'home', ownerHash: 'owner', maker: null });
		if (!shared.ok) throw new Error('the scratch share should work');
		await runInDurableObject(stub, (_library, state) => {
			state.storage.sql.exec(
				`INSERT INTO play_marks (day, pack_id, device_hash, network_hash) VALUES (?, ?, 'player', 'cafe')`,
				utcDay(Date.now()),
				shared.pack.id,
			);
		});
		expect(await stub.countPlay(shared.pack.id, 'player', 'cafe')).toBe(true);
		expect((await stub.get(shared.pack.id, null, null))?.plays).toBe(0);
		expect(await stub.countPlay(shared.pack.id, 'another', 'cafe')).toBe(true);
		expect(await stub.get(shared.pack.id, null, null)).toMatchObject({ plays: 1, playsThisWeek: 0 });
	});

	it('rank by internet connections, so invented browser ids cannot push a pack up Trending', async () => {
		const word = madeUpWord();
		const crowded = await share(newDevice(), { title: `${word} one network` });
		const spread = await share(newDevice(), { title: `${word} two networks` });
		const sameNetwork = uniqueAddress();
		for (let made = 0; made < 5; made += 1) await play(crowded.pack.id, newDevice(), sameNetwork);
		await play(spread.pack.id, newDevice());
		await play(spread.pack.id, newDevice());

		const trending = await list(`?q=${word}&sort=trending`);
		expect(trending.packs.map((pack) => [pack.id, pack.plays, pack.playsThisWeek])).toEqual([
			[spread.pack.id, 2, 2],
			[crowded.pack.id, 5, 1],
		]);
		const played = await list(`?q=${word}&sort=played`);
		expect(played.packs.map((pack) => pack.id)).toEqual([spread.pack.id, crowded.pack.id]);
		expect(await counters(crowded.pack.id)).toMatchObject({ plays: 5, play_networks: 1, trend: 1 });
	});
});

describe('likes', () => {
	it('stay one per browser, and rank by internet connections', async () => {
		const word = madeUpWord();
		const crowded = await share(newDevice(), { title: `${word} one network` });
		const spread = await share(newDevice(), { title: `${word} two networks` });
		const sameNetwork = uniqueAddress();
		for (let made = 0; made < 4; made += 1) await like(crowded.pack.id, newDevice(), sameNetwork);
		await like(spread.pack.id, newDevice());
		const second = newDevice();
		await like(spread.pack.id, second);

		const liked = await list(`?q=${word}&sort=liked`);
		expect(liked.packs.map((pack) => [pack.id, pack.likes])).toEqual([
			[spread.pack.id, 2],
			[crowded.pack.id, 4],
		]);
		expect(await counters(crowded.pack.id)).toMatchObject({ likes: 4, like_networks: 1 });

		// Taking back the only like from a network takes that network away too,
		// even when the browser has moved to another network since.
		expect(await like(spread.pack.id, second, uniqueAddress())).toEqual({ likes: 1, likedByMe: false });
		expect(await counters(spread.pack.id)).toMatchObject({ likes: 1, like_networks: 1 });
	});
});

describe('reports', () => {
	it('hide a pack only when 3 browsers on 3 different networks report it', async () => {
		const word = madeUpWord();
		const { pack } = await share(newDevice(), { title: `${word} reported` });
		const oneNetwork = uniqueAddress();
		for (let made = 0; made < PACK_LIBRARY_LIMITS.reportsThatHide + 2; made += 1) {
			expect((await report(pack.id, newDevice(), oneNetwork)).status).toBe(200);
		}
		expect((await list(`?q=${word}`)).total).toBe(1);
		await report(pack.id, newDevice(), uniqueAddress());
		expect((await list(`?q=${word}`)).total).toBe(1);
		await report(pack.id, newDevice(), uniqueAddress());
		expect((await list(`?q=${word}`)).total).toBe(0);

		const networks = await runInDurableObject(library(), (_library, state) =>
			state.storage.sql.exec(`SELECT COUNT(DISTINCT network_hash) AS total FROM pack_reports WHERE pack_id = ?`, pack.id).one(),
		);
		expect(networks.total).toBe(3);
	});

	it('count again after the maker edits a restored pack, which goes back on the developer list', async () => {
		const word = madeUpWord();
		const maker = newDevice();
		const { pack, ownerKey } = await share(maker, { title: `${word} restored` });
		for (let made = 0; made < PACK_LIBRARY_LIMITS.reportsThatHide; made += 1) await report(pack.id, newDevice());
		expect((await list(`?q=${word}`)).total).toBe(0);
		expect(
			(await callWorker(`/community/packs/${pack.id}/review`, { method: 'POST', body: { action: 'restore' }, headers: ADMIN })).status,
		).toBe(200);
		expect((await list(`?q=${word}`)).total).toBe(1);
		expect((await reportedList()).some((entry) => entry.pack.id === pack.id)).toBe(false);

		// While it stays as the developer approved it, reports do not hide it.
		for (let made = 0; made < PACK_LIBRARY_LIMITS.reportsThatHide; made += 1) await report(pack.id, newDevice());
		expect((await list(`?q=${word}`)).total).toBe(1);

		const edited = await callWorker(`/community/packs/${pack.id}`, {
			method: 'PUT',
			body: { draft: packDraft({ title: `${word} restored then edited` }) },
			headers: { 'X-Owner-Key': ownerKey },
		});
		expect(edited.status).toBe(200);
		expect(await counters(pack.id)).toMatchObject({ cleared: 0, needs_review: 1, hidden: 0 });
		const listed = (await reportedList()).find((entry) => entry.pack.id === pack.id);
		expect(listed).toMatchObject({ editedAfterRestore: true, hidden: false });

		for (let made = 0; made < PACK_LIBRARY_LIMITS.reportsThatHide; made += 1) await report(pack.id, newDevice());
		expect((await list(`?q=${word}`)).total).toBe(0);

		expect(
			(await callWorker(`/community/packs/${pack.id}/review`, { method: 'POST', body: { action: 'hide' }, headers: ADMIN })).status,
		).toBe(200);
		expect(await counters(pack.id)).toMatchObject({ needs_review: 0, hidden: 1 });
	});

	it('marks an edit only after a restore, not on an ordinary pack', async () => {
		const { pack, ownerKey } = await share(newDevice());
		const edited = await callWorker(`/community/packs/${pack.id}`, {
			method: 'PUT',
			body: { draft: packDraft({ title: 'An ordinary edit' }) },
			headers: { 'X-Owner-Key': ownerKey },
		});
		expect(edited.status).toBe(200);
		expect(await counters(pack.id)).toMatchObject({ cleared: 0, needs_review: 0 });
	});

	it('list at most 20 reports per pack for the developer, newest first, with how many there are in all', async () => {
		const stub = env.PACK_LIBRARY.getByName(`reports-${crypto.randomUUID()}`);
		const result = cleanPackDraft(packDraft());
		if (!result.ok) throw new Error('the test pack should be clean');
		const shared = await stub.share(result.pack, { deviceHash: 'maker', networkHash: 'home', ownerHash: 'owner', maker: null });
		if (!shared.ok) throw new Error('the scratch share should work');
		const firstAt = Date.now() - 60 * 60 * 1000;
		await runInDurableObject(stub, (_library, state) => {
			for (let made = 0; made < 25; made += 1) {
				state.storage.sql.exec(
					`INSERT INTO pack_reports (pack_id, device_hash, network_hash, reason, note, at) VALUES (?, ?, ?, 'spam', ?, ?)`,
					shared.pack.id,
					`reporter-${made}`,
					`network-${made}`,
					`report ${made}`,
					firstAt + made * 1000,
				);
			}
		});

		const [entry] = await stub.reported();
		expect(entry?.reportCount).toBe(25);
		expect(entry?.reports).toHaveLength(PACK_LIBRARY_LIMITS.reportsShownPerPack);
		expect(entry?.reports[0]).toEqual({ reason: 'spam', note: 'report 24', at: firstAt + 24 * 1000 });
		expect(entry?.reports.at(-1)?.note).toBe('report 5');
		expect(communityReportedListSchema.parse({ packs: [entry] }).packs[0]?.reportCount).toBe(25);
	});
});

/** A library of its own, its alerts caught in `alerts` instead of sent. */
async function libraryWithAlerts(prefix: string) {
	const stub = env.PACK_LIBRARY.getByName(`${prefix}-${crypto.randomUUID()}`);
	const alerts: Alert[] = [];
	await runInDurableObject(stub, (instance: PackLibrary) => {
		instance['alertSender'] = async (alert: Alert) => {
			alerts.push(alert);
			return 'sent';
		};
	});
	return { stub, alerts };
}

function cleanedPack(title = 'Kitchen things') {
	const result = cleanPackDraft(packDraft({ title }));
	if (!result.ok) throw new Error('the test pack should be clean');
	return result.pack;
}

async function shareDirect(stub: DurableObjectStub<PackLibrary>, name: string): Promise<string> {
	const shared = await stub.share(cleanedPack(`Pack ${name}`), {
		deviceHash: `maker-${name}`,
		networkHash: `home-${name}`,
		ownerHash: 'owner',
		maker: null,
	});
	if (!shared.ok) throw new Error(`sharing ${name} should work`);
	return shared.pack.id;
}

function hiddenOf(stub: DurableObjectStub<PackLibrary>, ids: readonly string[]): Promise<boolean[]> {
	return runInDurableObject(stub, (_library, state) =>
		ids.map((id) => state.storage.sql.exec<{ hidden: number }>(`SELECT hidden FROM packs WHERE id = ?`, id).one().hidden === 1),
	);
}

describe('reports from one network (review finding F5)', () => {
	it('help hide only 5 packs a day, and every report still reaches the developer', async () => {
		const { stub } = await libraryWithAlerts('reportcap');
		const ids: string[] = [];
		for (let made = 0; made < PACK_LIBRARY_LIMITS.reportedPacksCountedPerNetworkPerDay + 2; made += 1)
			ids.push(await shareDirect(stub, `cap${made}`));
		for (const network of ['net-a', 'net-b', 'net-c']) {
			for (const id of ids) expect(await stub.report(id, `${network}-${id}`, network, 'unkind', '')).toBe(true);
		}
		expect(await hiddenOf(stub, ids)).toEqual([true, true, true, true, true, false, false]);
		const reported = await stub.reported();
		for (const id of ids.slice(5)) expect(reported.find((entry) => entry.pack.id === id)?.reportCount).toBe(3);

		// Three networks that have not used their reports today can still hide the rest.
		for (const network of ['net-d', 'net-e', 'net-f']) await stub.report(ids[5] ?? '', `${network}-device`, network, 'unkind', '');
		expect(await hiddenOf(stub, ids.slice(5))).toEqual([true, false]);
	});

	it('hide a pack at 3 networks however many networks played or liked it (security finding F6)', async () => {
		const { stub } = await libraryWithAlerts('popular');
		const id = await shareDirect(stub, 'popular');
		// Plays and likes are cheap to inflate, so they never raise the bar.
		await runInDurableObject(stub, (_library, state) => {
			state.storage.sql.exec(`UPDATE packs SET play_networks = 400, like_networks = 200 WHERE id = ?`, id);
		});
		for (let network = 1; network <= 2; network += 1) await stub.report(id, `device-${network}`, `network-${network}`, 'unkind', '');
		expect(await hiddenOf(stub, [id])).toEqual([false]);
		await stub.report(id, 'device-3', 'network-3', 'unkind', '');
		expect(await hiddenOf(stub, [id])).toEqual([true]);
	});

	it('alert the developer, with a link, once reports hide more than 10 packs in a day', async () => {
		const { stub, alerts } = await libraryWithAlerts('hidealert');
		const hideOne = async (name: string) => {
			const id = await shareDirect(stub, name);
			for (const network of ['x', 'y', 'z']) await stub.report(id, `${name}-${network}`, `${name}-${network}`, 'unkind', '');
			return id;
		};
		for (let made = 0; made < PACK_LIBRARY_LIMITS.reportHidesPerDayBeforeAlert; made += 1) await hideOne(`calm${made}`);
		expect(alerts).toEqual([]);
		await hideOne('one-too-many');
		await hideOne('and-another');
		expect(alerts).toHaveLength(1);
		expect(alerts[0]).toMatchObject({
			level: 'heads-up',
			title: 'Reports hid 11 word packs in the last day',
			click: `${WEB_APP_ORIGIN}/admin/community`,
		});
		expect(alerts[0]?.body).toContain(`Reports: ${WEB_APP_ORIGIN}/admin/community`);
	});

	it('alert even when the hides are spread out, one an hour (third review)', async () => {
		const { stub, alerts } = await libraryWithAlerts('hidespread');
		const hoursAgo = PACK_LIBRARY_LIMITS.reportHidesPerDayBeforeAlert;
		for (let made = 0; made <= hoursAgo; made += 1) {
			const name = `slow${made}`;
			const id = await shareDirect(stub, name);
			for (const network of ['x', 'y', 'z']) await stub.report(id, `${name}-${network}`, `${name}-${network}`, 'unkind', '');
			// Each earlier pack was hidden an hour before the next, so no hour ever held more than one.
			if (made < hoursAgo) {
				await runInDurableObject(stub, (_library, state) => {
					state.storage.sql.exec(`UPDATE packs SET reports_hid_at = ? WHERE id = ?`, Date.now() - (hoursAgo - made) * 60 * 60 * 1000, id);
				});
			}
		}
		expect(alerts).toHaveLength(1);
		expect(alerts[0]?.title).toBe('Reports hid 11 word packs in the last day');
	});
});

describe('daily caps', () => {
	it('count each internet connection as well as each browser', async () => {
		const network = uniqueAddress();
		for (let made = 0; made < PACK_LIBRARY_LIMITS.sharesPerNetworkPerDay; made += 1) {
			await share(newDevice(), { title: `Network pack ${made}` }, { address: network });
		}
		const refused = await callWorker('/community/packs', {
			method: 'POST',
			device: newDevice(),
			body: { draft: packDraft() },
			address: network,
		});
		expect(refused.status).toBe(429);
		expect(await refused.json()).toEqual({
			code: 'TOO_MANY_TODAY',
			error: 'This internet connection has shared all the packs it can for now. Try again later.',
		});
		// Another network is still fine.
		await share(newDevice());
	});

	it('still count shares that were taken down again', async () => {
		const device = newDevice();
		for (let made = 0; made < PACK_LIBRARY_LIMITS.sharesPerDevicePerDay; made += 1) {
			const { pack, ownerKey } = await share(device, { title: `Shared and stopped ${made}` });
			expect((await callWorker(`/community/packs/${pack.id}`, { method: 'DELETE', headers: { 'X-Owner-Key': ownerKey } })).status).toBe(
				200,
			);
		}
		const refused = await callWorker('/community/packs', { method: 'POST', device, body: { draft: packDraft() } });
		expect(refused.status).toBe(429);
		expect(await refused.json()).toMatchObject({
			code: 'TOO_MANY_TODAY',
			error: 'You have shared a lot of packs today. Try again tomorrow.',
		});
	});

	const owner = (deviceHash: string, networkHash: string): PackOwner => ({ deviceHash, networkHash, ownerHash: 'owner', maker: null });
	const cleaned = () => {
		const result = cleanPackDraft(packDraft());
		if (!result.ok) throw new Error('the test pack should be clean');
		return result.pack;
	};

	it('limit how many packs one network keeps shared', async () => {
		const stub = env.PACK_LIBRARY.getByName(`caps-${crypto.randomUUID()}`);
		const longAgo = Date.now() - 10 * 24 * 60 * 60 * 1000;
		await runInDurableObject(stub, (_library, state) => {
			for (let made = 0; made < PACK_LIBRARY_LIMITS.packsPerNetwork; made += 1) {
				state.storage.sql.exec(
					`INSERT INTO packs (id, title, description, topics, kid_friendly, has_definitions, owner_hash, device_hash, network_hash, word_count, search_text, created_at, updated_at)
					 VALUES (?, 'Old', '', ',', 0, 0, 'owner', ?, 'busy-network', 5, 'old', ?, ?)`,
					`oldpack${String(made).padStart(4, '0')}`,
					`device-${made}`,
					longAgo,
					longAgo,
				);
			}
		});
		expect(await stub.share(cleaned(), owner('fresh-device', 'busy-network'))).toEqual({ ok: false, code: 'TOO_MANY', by: 'network' });
		expect((await stub.share(cleaned(), owner('fresh-device', 'quiet-network'))).ok).toBe(true);
	});

	it('count only the packs a network shared in the last 30 days toward its cap', async () => {
		const stub = env.PACK_LIBRARY.getByName(`caps-${crypto.randomUUID()}`);
		const DAY = 24 * 60 * 60 * 1000;
		const nowMs = Date.now();
		const insertPacks = (sql: SqlStorage, count: number, createdAt: number, prefix: string) => {
			for (let made = 0; made < count; made += 1) {
				sql.exec(
					`INSERT INTO packs (id, title, description, topics, kid_friendly, has_definitions, owner_hash, device_hash, network_hash, word_count, search_text, created_at, updated_at)
					 VALUES (?, 'Old', '', ',', 0, 0, 'owner', ?, 'school-network', 5, 'old', ?, ?)`,
					`${prefix}${String(made).padStart(4, '0')}`,
					`${prefix}-device-${made}`,
					createdAt,
					createdAt,
				);
			}
		};
		// A school's whole year of packs, all shared over a month ago.
		await runInDurableObject(stub, (_library, state) =>
			insertPacks(state.storage.sql, PACK_LIBRARY_LIMITS.packsPerNetwork, nowMs - 31 * DAY, 'oldpack'),
		);
		expect((await stub.share(cleaned(), owner('new-pupil', 'school-network'))).ok).toBe(true);

		// The window is 30 days: packs from 29 days ago still count.
		await runInDurableObject(stub, (_library, state) =>
			insertPacks(state.storage.sql, PACK_LIBRARY_LIMITS.packsPerNetwork - 1, nowMs - 29 * DAY, 'recent'),
		);
		expect(await stub.share(cleaned(), owner('another-pupil', 'school-network'))).toEqual({ ok: false, code: 'TOO_MANY', by: 'network' });
		expect(PACK_LIBRARY_LIMITS.networkPackWindowDays).toBe(30);
	});

	it("let each network share only 3 a day once half the site's day is used, and alert at half and when full (review finding F10)", async () => {
		const { stub, alerts } = await libraryWithAlerts('busyday');
		const fillTo = (count: number) =>
			runInDurableObject(stub, (_library, state) => {
				const sql = state.storage.sql;
				const already = Number(sql.exec(`SELECT COUNT(*) AS total FROM pack_shares`).one().total);
				for (let made = already; made < count; made += 1) {
					sql.exec(`INSERT INTO pack_shares (at, device_hash, network_hash) VALUES (?, ?, ?)`, Date.now(), `fill-${made}`, `fill-${made}`);
				}
			});
		const half = PACK_LIBRARY_LIMITS.newPacksPerDay / 2;
		await fillTo(half - 1);
		const answers: string[] = [];
		for (let made = 0; made < PACK_LIBRARY_LIMITS.sharesPerNetworkOnBusyDay + 1; made += 1) {
			const result = await stub.share(cleaned(), owner(`busy-device-${made}`, 'busy-network'));
			answers.push(result.ok ? 'ok' : `${result.code}`);
		}
		expect(answers).toEqual(['ok', 'ok', 'ok', 'TOO_MANY_TODAY']);
		expect((await stub.share(cleaned(), owner('other-device', 'other-network'))).ok).toBe(true);
		expect(alerts.map((alert) => [alert.level, alert.title])).toEqual([['heads-up', `Sharing: ${half} of 300 new word packs used today`]]);
		expect(alerts[0]?.click).toBe(`${WEB_APP_ORIGIN}/admin/community`);

		await fillTo(PACK_LIBRARY_LIMITS.newPacksPerDay - 1);
		expect((await stub.share(cleaned(), owner('last-device', 'last-network'))).ok).toBe(true);
		expect(await stub.share(cleaned(), owner('late-device', 'late-network'))).toEqual({ ok: false, code: 'SHARING_FULL' });
		expect(alerts.map((alert) => alert.level)).toEqual(['heads-up', 'wake-up']);
		expect(alerts[1]?.title).toBe('Sharing is full: 300 new word packs in 24 hours');
	});

	it('stop new packs for the whole site after 300 in a day, with a friendly message', async () => {
		const stub = env.PACK_LIBRARY.getByName(`caps-${crypto.randomUUID()}`);
		await runInDurableObject(stub, (_library, state) => {
			for (let made = 0; made < PACK_LIBRARY_LIMITS.newPacksPerDay; made += 1) {
				state.storage.sql.exec(
					`INSERT INTO pack_shares (at, device_hash, network_hash) VALUES (?, ?, ?)`,
					Date.now(),
					`d${made}`,
					`n${made}`,
				);
			}
		});
		expect(await stub.share(cleaned(), owner('someone', 'somewhere'))).toEqual({ ok: false, code: 'SHARING_FULL' });
	});

	it('tell a person plainly when the whole site is full for the day', async () => {
		const fill = (sql: SqlStorage) => {
			const already = Number(
				sql.exec(`SELECT COUNT(*) AS total FROM pack_shares WHERE at >= ?`, Date.now() - 24 * 60 * 60 * 1000).one().total,
			);
			for (let made = already; made < PACK_LIBRARY_LIMITS.newPacksPerDay; made += 1) {
				sql.exec(
					`INSERT INTO pack_shares (at, device_hash, network_hash) VALUES (?, ?, ?)`,
					Date.now(),
					`site-full-${made}`,
					`site-full-${made}`,
				);
			}
		};
		await runInDurableObject(library(), (_library, state) => fill(state.storage.sql));
		try {
			const refused = await callWorker('/community/packs', { method: 'POST', device: newDevice(), body: { draft: packDraft() } });
			expect(refused.status).toBe(429);
			expect(await refused.json()).toEqual({
				code: 'SHARING_FULL',
				error: 'So many packs were shared today that sharing is full until tomorrow. Playing still works.',
			});
		} finally {
			await runInDurableObject(library(), (_library, state) => {
				state.storage.sql.exec(`DELETE FROM pack_shares WHERE device_hash LIKE 'site-full-%'`);
			});
		}
	});
});

describe('owner keys', () => {
	it('travel in the X-Owner-Key header, with ?owner= still accepted for old tabs and the header preferred', async () => {
		const { pack, ownerKey } = await share(newDevice());
		const path = `/community/packs/${pack.id}`;
		const mine = async (options: CommunityCall, query = '') => {
			const response = await callWorker(`${path}${query}`, { device: newDevice(), ...options });
			expect(response.status).toBe(200);
			return communityPackSchema.parse(((await response.json()) as { pack: unknown }).pack).mine;
		};
		expect(await mine({ headers: { 'X-Owner-Key': ownerKey } })).toBe(true);
		expect(await mine({}, `?owner=${ownerKey}`)).toBe(true);
		expect(await mine({})).toBe(false);
		expect(await mine({ headers: { 'X-Owner-Key': 'w'.repeat(32) } }, `?owner=${ownerKey}`)).toBe(false);
		expect(await mine({ headers: { 'X-Owner-Key': ownerKey } }, `?owner=${'w'.repeat(32)}`)).toBe(true);

		const renamed = await callWorker(path, {
			method: 'PUT',
			body: { draft: packDraft({ title: 'Renamed by header' }) },
			headers: { 'X-Owner-Key': ownerKey },
		});
		expect(renamed.status).toBe(200);
		const wrong = await callWorker(path, {
			method: 'PUT',
			body: { ownerKey, draft: packDraft({ title: 'Header wins' }) },
			headers: { 'X-Owner-Key': 'w'.repeat(32) },
		});
		expect(wrong.status).toBe(403);
		expect((await callWorker(path, { method: 'DELETE', headers: { 'X-Owner-Key': 'w'.repeat(32) } })).status).toBe(403);
		expect((await callWorker(path, { method: 'DELETE', headers: { 'X-Owner-Key': ownerKey } })).status).toBe(200);
		expect((await callWorker(path)).status).toBe(404);
	});
});

describe('search text', () => {
	it('keeps title, description, topics and maker, and only as many words as fit', () => {
		const words = Array.from({ length: 300 }, (_, index) => ({ term: `word${String(index).padStart(3, '0')}abcdefgh`, definition: null }));
		const text = searchTextOf({ title: 'Big Pack', description: 'Lots of words', topics: ['school'], words }, 'Ana');
		expect(text.startsWith('big pack lots of words school ana word000abcdefgh')).toBe(true);
		expect(text.length).toBeLessThanOrEqual(1000);
		expect(text.endsWith('abcdefgh')).toBe(true);
		expect(text).not.toContain('word299');
	});
});
