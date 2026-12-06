import type { AccountProfileView } from '@drawing-games/game-core';
import { env, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AccountActor } from '../src/accounts/account-actor';
import { NO_USAGE, addUsage, type UsageCounts } from '../src/usage/tally';
// Also keeps sign-ups here from asking Have I Been Pwned (see helpers.ts).
import { PASSWORD } from './accounts/helpers';
import { closeAll, createRoom, fetchWorker, joinRoom, resumeRoom, RoomSocket, run } from './room/harness';

async function signup(prefix: string): Promise<{ readonly username: string; readonly token: string }> {
	const username = `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
	const response = await fetchWorker('/accounts', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ username, password: PASSWORD }),
	});
	expect(response.status).toBe(201);
	const body = (await response.json()) as { token: string };
	return { username, token: body.token };
}

async function profile(token: string): Promise<AccountProfileView> {
	const response = await fetchWorker('/accounts/me', { headers: { Authorization: `Bearer ${token}` } });
	expect(response.status).toBe(200);
	return (await response.json()) as AccountProfileView;
}

const SLOW_VERIFICATION_MS = 300;
const ACCOUNT_FLUSH_WAIT_MS = 4_000;

function roomUsage(roomCode: string): Promise<UsageCounts> {
	return runInDurableObject(env.GAME_ROOM.getByName(roomCode), (room) =>
		room['usage'].pending().reduce((sum, { counts }) => addUsage(sum, counts), NO_USAGE),
	);
}

function actorMeter(username: string): Promise<{ readonly flushArmed: boolean; readonly doRequests: number }> {
	return runInDurableObject(env.ACCOUNTS.getByName(`user:${username}`), (actor) => ({
		flushArmed: actor['flushArmed'],
		doRequests: actor['usage'].pending().reduce((sum, { counts }) => sum + counts.doRequests, 0),
	}));
}

function slowAccountVerification() {
	const verifySession = AccountActor.prototype.verifySession;
	return vi.spyOn(AccountActor.prototype, 'verifySession').mockImplementation(async function (this: AccountActor, token: string) {
		await new Promise((resolve) => setTimeout(resolve, SLOW_VERIFICATION_MS));
		return verifySession.call(this, token);
	});
}

describe('quick accounts in rooms', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it('links a verified account on join and ignores an invalid one', async () => {
		const account = await signup('mina');
		const roomCode = await createRoom();
		const member = await joinRoom(roomCode, 'Mina', { accountToken: account.token });
		const guest = await joinRoom(roomCode, 'Theo', { accountToken: `${account.username}.${'x'.repeat(43)}` });
		try {
			expect((await member.view()).me?.accountId).toBe(account.username);
			const guestView = await guest.view();
			expect(guestView.me?.accountId).toBeNull();
			expect(guestView.members.map((entry) => entry.hasAccount)).toEqual([true, false]);
		} finally {
			member.close();
			guest.close();
		}
	});

	it('links, rejects, and unlinks accounts mid-session with account.link', async () => {
		const account = await signup('link');
		const roomCode = await createRoom();
		const client = await joinRoom(roomCode, 'Lin');
		try {
			const bad = client.send({ type: 'account.link', accountToken: `${account.username}.${'y'.repeat(43)}` });
			expect(await client.error(bad)).toMatchObject({ code: 'UNAUTHORIZED', retryable: false });

			await run(client, { type: 'account.link', accountToken: account.token });
			await client.view((view) => view.me?.accountId === account.username, 'linked');
			await run(client, { type: 'account.link', accountToken: null });
			await client.view((view) => view.me?.accountId === null, 'unlinked');
		} finally {
			client.close();
		}
	});

	it('drops a command whose socket was replaced while its account token was being verified', async () => {
		const account = await signup('swap');
		const roomCode = await createRoom();
		const replaced = await joinRoom(roomCode, 'Sol');
		const verification = slowAccountVerification();
		try {
			const linkId = replaced.send({ type: 'account.link', accountToken: account.token });
			const replacement = await resumeRoom(roomCode, replaced.resumeToken ?? '');
			expect((await replaced.closed).code).toBe(4001);
			await new Promise((resolve) => setTimeout(resolve, SLOW_VERIFICATION_MS * 2));
			await replacement.barrier();

			expect(verification).toHaveBeenCalledTimes(1);
			expect((await replacement.latestView()).me?.accountId).toBeNull();
			const logged = await runInDurableObject(env.GAME_ROOM.getByName(roomCode), (_instance, state) =>
				state.storage.sql.exec('SELECT command_id FROM commands WHERE command_id = ?', linkId).toArray(),
			);
			expect(logged).toEqual([]);
			replacement.close();
		} finally {
			verification.mockRestore();
			closeAll(replaced);
		}
	});

	it('links the account sent with a resume when the seat has none', async () => {
		const account = await signup('back');
		const roomCode = await createRoom();
		const first = await joinRoom(roomCode, 'Bea');
		const resumed = await RoomSocket.open(roomCode);
		try {
			const commandId = resumed.send({ type: 'room.resume', resumeToken: first.resumeToken ?? '', accountToken: account.token });
			await resumed.ack(commandId);
			expect((await resumed.view()).me).toMatchObject({ memberId: first.memberId, accountId: account.username });
		} finally {
			resumed.close();
		}
	});

	it('counts account checks the actor refused in the room, and leaves the ones it served to the actor', async () => {
		const account = await signup('meter');
		const roomCode = await createRoom();
		const ghost = `ghost_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
		const plain = await joinRoom(roomCode, 'Pia');
		const sockets = [plain];
		try {
			const afterPlain = await roomUsage(roomCode);
			const second = await joinRoom(roomCode, 'Gus');
			sockets.push(second);
			const afterSecond = await roomUsage(roomCode);
			sockets.push(await joinRoom(roomCode, 'Ghost', { accountToken: `${ghost}.${'g'.repeat(43)}` }));
			const afterGhost = await roomUsage(roomCode);
			expect(afterGhost.doRequests - afterSecond.doRequests).toBe(afterSecond.doRequests - afterPlain.doRequests + 1);
			expect(afterGhost.socketMessages - afterSecond.socketMessages).toBe(afterSecond.socketMessages - afterPlain.socketMessages);
			expect(await actorMeter(ghost)).toEqual({ flushArmed: false, doRequests: 0 });

			await vi.waitFor(async () => expect(await actorMeter(account.username)).toEqual({ flushArmed: false, doRequests: 0 }), {
				timeout: ACCOUNT_FLUSH_WAIT_MS,
			});
			const wrongSecret = plain.send({ type: 'account.link', accountToken: `${account.username}.${'g'.repeat(43)}` });
			expect(await plain.error(wrongSecret)).toMatchObject({ code: 'UNAUTHORIZED' });
			const afterWrongSecret = await roomUsage(roomCode);
			expect(afterWrongSecret.doRequests - afterGhost.doRequests).toBe(1);
			expect(await actorMeter(account.username)).toEqual({ flushArmed: false, doRequests: 0 });

			await run(plain, { type: 'account.link', accountToken: account.token });
			expect((await roomUsage(roomCode)).doRequests).toBe(afterWrongSecret.doRequests);
			expect(await actorMeter(account.username)).toEqual({ flushArmed: true, doRequests: 1 });
			await vi.waitFor(async () => expect(await actorMeter(account.username)).toEqual({ flushArmed: false, doRequests: 0 }), {
				timeout: ACCOUNT_FLUSH_WAIT_MS,
			});
		} finally {
			closeAll(...sockets);
		}
	});

	it('records the words a member drew once the round ends', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
		const account = await signup('drew');
		const roomCode = await createRoom();
		const stub = env.GAME_ROOM.getByName(roomCode);
		const host = await joinRoom(roomCode, 'Dru', { accountToken: account.token });
		try {
			for (const team of ['A', 'B', 'B'] as const) await run(host, { type: 'lobby.bot.add', team });
			await run(host, { type: 'match.start' });
			const draft = await host.view((view) => view.phase === 'word-draft', 'draft');
			const pick = draft.round?.mine?.options?.[0];
			if (pick === undefined) throw new Error('the host should be drawing first');
			await run(host, { type: 'draft.select', optionId: pick.wordId });
			vi.setSystemTime((draft.phaseDeadlineAtMs ?? 0) - 1);
			expect(await runDurableObjectAlarm(stub)).toBe(true);
			const drawing = await host.view((view) => view.phase === 'drawing', 'drawing');

			vi.setSystemTime((drawing.phaseDeadlineAtMs ?? 0) + 1);
			expect(await runDurableObjectAlarm(stub)).toBe(true);
			await host.view((view) => view.phase === 'round-results', 'results');

			let drew: AccountProfileView['recentWords'][number] | undefined;
			for (let attempt = 0; attempt < 50 && drew === undefined; attempt += 1) {
				drew = (await profile(account.token)).recentWords.find((event) => event.role === 'drew');
				if (drew === undefined) await new Promise((resolve) => setTimeout(resolve, 20));
			}
			expect(drew).toMatchObject({ wordId: pick.wordId, roomCode, solved: false });
		} finally {
			host.close();
		}
	});

	it('credits a finished match once to an account linked on the final screen', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
		const roomCode = await createRoom();
		const stub = env.GAME_ROOM.getByName(roomCode);
		const host = await joinRoom(roomCode, 'Gia');
		try {
			for (const team of ['A', 'B', 'B'] as const) await run(host, { type: 'lobby.bot.add', team });
			await run(host, { type: 'lobby.settings', patch: { rounds: 2, showdown: false } });
			await run(host, { type: 'match.start' });
			let view = await host.view((entry) => entry.phase === 'word-draft', 'draft');
			for (let step = 0; step < 12 && view.phase !== 'stats'; step += 1) {
				const phase = view.phase;
				vi.setSystemTime((view.phaseDeadlineAtMs ?? Date.now()) + 1);
				expect(await runDurableObjectAlarm(stub)).toBe(true);
				view = await host.view((entry) => entry.phase !== phase, `after ${phase}`);
			}
			expect(view.phase).toBe('stats');
			const playedWordIds = view.final?.rounds.map((round) => round.teams.A.wordId) ?? [];
			expect(playedWordIds).toHaveLength(2);

			const account = await signup('late');
			await run(host, { type: 'account.link', accountToken: account.token });
			await host.view((entry) => entry.me?.accountId === account.username, 'linked');

			let credited = await profile(account.token);
			for (let attempt = 0; attempt < 50 && credited.recentMatches.length === 0; attempt += 1) {
				await new Promise((resolve) => setTimeout(resolve, 20));
				credited = await profile(account.token);
			}
			expect(credited.recentMatches).toEqual([expect.objectContaining({ roomCode, matchNumber: 1, team: 'A', roundsPlayed: 2 })]);
			expect(credited.stats.matchesPlayed).toBe(1);
			const roles = credited.recentWords.map((event) => `${event.role}:${event.wordId}`);
			expect(roles).toEqual(expect.arrayContaining([`drew:${playedWordIds[0]}`, `missed:${playedWordIds[1]}`]));

			await run(host, { type: 'account.link', accountToken: account.token });
			await run(host, { type: 'account.link', accountToken: null });
			await run(host, { type: 'account.link', accountToken: account.token });
			await new Promise((resolve) => setTimeout(resolve, 100));
			const again = await profile(account.token);
			expect(again.recentMatches).toHaveLength(1);
			expect(again.stats.matchesPlayed).toBe(1);
			expect(again.recentWords).toHaveLength(credited.recentWords.length);
		} finally {
			host.close();
		}
	});
});
