import type { DrawingAction } from '@drawing-games/drawing-model';
import type { ClientCommand, ErrorServerEvent } from '@drawing-games/protocol';
import { env, evictDurableObject, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COMMAND_RATE_LIMITS, IDLE_ROOM_TTL_MS, UNBOUND_SOCKET_TIMEOUT_MS } from '../src/room/constants';
import { actorStub, signup, uniqueUsername } from './accounts/helpers';
import { closeAll, createRoom, joinRoom, resumeRoom, RoomSocket, run, type Envelope } from './room/harness';

function stroke(id: string): DrawingAction[] {
	return [
		{ type: 'stroke.begin', strokeId: id, point: { x: 0.2, y: 0.2 }, style: { color: '#112233', width: 0.02, opacity: 1 } },
		{ type: 'stroke.append', strokeId: id, startPointIndex: 1, points: [{ x: 0.5, y: 0.6 }] },
		{ type: 'stroke.end', strokeId: id, pointCount: 2 },
	];
}

async function flood(client: RoomSocket, commands: readonly ClientCommand[]): Promise<{ ids: string[]; outcomes: Envelope[] }> {
	const ids = commands.map((command) => client.send(command));
	const outcomes = await Promise.all(
		ids.map((id) =>
			client.next(
				(e) => (e.event.type === 'command.ack' || e.event.type === 'protocol.error') && e.event.commandId === id,
				`outcome ${id}`,
			),
		),
	);
	return { ids, outcomes };
}

function refusals(outcomes: readonly Envelope[]): ErrorServerEvent[] {
	return outcomes.flatMap((e) => (e.event.type === 'protocol.error' ? [e.event] : []));
}

async function outcomesOf(client: RoomSocket, commandId: string, count: number): Promise<Envelope[]> {
	const outcomes: Envelope[] = [];
	for (let index = 0; index < count; index += 1) {
		outcomes.push(
			await client.next(
				(e) => (e.event.type === 'command.ack' || e.event.type === 'protocol.error') && e.event.commandId === commandId,
				`outcome ${index + 1} of ${commandId}`,
			),
		);
	}
	return outcomes;
}

function refusalCodeCounts(outcomes: readonly Envelope[]): Record<string, number> {
	const counts: Record<string, number> = {};
	for (const { code } of refusals(outcomes)) counts[code] = (counts[code] ?? 0) + 1;
	return counts;
}

function accountSessionLastUsedAtMs(username: string): Promise<number> {
	return runInDurableObject(
		actorStub(username),
		(_instance, state) => state.storage.sql.exec<{ last_used_at_ms: number }>('SELECT last_used_at_ms FROM sessions').one().last_used_at_ms,
	);
}

function openSocketCount(roomCode: string): Promise<number> {
	return runInDurableObject(
		env.GAME_ROOM.getByName(roomCode),
		(_instance, state) => state.getWebSockets().filter((ws) => ws.readyState === 1).length,
	);
}

const isView = (e: Envelope) => e.event.type === 'room.snapshot';

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
});

afterEach(() => {
	vi.useRealTimers();
});

describe('room command budgets', { timeout: 30_000 }, () => {
	it('refuses a command flood with a retryable RATE_LIMITED, applying and fanning out only what fits', async () => {
		const roomCode = await createRoom();
		const host = await joinRoom(roomCode, 'Ana');
		const guest = await joinRoom(roomCode, 'Ben');
		try {
			await host.barrier();
			host.clearInbox();
			const { capacity } = COMMAND_RATE_LIMITS.control;
			const toggles: ClientCommand[] = Array.from({ length: capacity + 10 }, (_, index) => ({
				type: 'lobby.ready',
				ready: index % 2 === 0,
			}));
			const { ids, outcomes } = await flood(guest, toggles);

			expect(outcomes.filter((e) => e.event.type === 'command.ack')).toHaveLength(capacity);
			const refused = refusals(outcomes);
			expect(refused).toHaveLength(10);
			for (const error of refused) {
				expect(error).toMatchObject({ code: 'RATE_LIMITED', retryable: true, details: { retryAfterMs: 200 } });
			}
			await host.barrier();
			expect(host.count(isView)).toBe(capacity);

			const resumed = await resumeRoom(roomCode, guest.resumeToken ?? '');
			const blocked = resumed.send({ type: 'lobby.ready', ready: true });
			expect(await resumed.error(blocked)).toMatchObject({ code: 'RATE_LIMITED' });

			vi.setSystemTime(Date.now() + 1_000);
			const firstRefused = refused[0]?.commandId ?? '';
			const index = ids.indexOf(firstRefused);
			resumed.send(toggles[index] as ClientCommand, { commandId: firstRefused });
			expect((await resumed.ack(firstRefused)).event.status).toBe('applied');
			closeAll(resumed);
		} finally {
			closeAll(host, guest);
		}
	});

	it('gives drawing batches their own, larger budget', async () => {
		const roomCode = await createRoom();
		const stub = env.GAME_ROOM.getByName(roomCode);
		const host = await joinRoom(roomCode, 'Dru');
		try {
			for (const team of ['A', 'B', 'B'] as const) await run(host, { type: 'lobby.bot.add', team });
			await run(host, { type: 'match.start' });
			const draft = await host.view((view) => view.phase === 'word-draft', 'draft');
			const pick = draft.round?.mine?.options?.[0];
			if (pick === undefined) throw new Error('the host should be drawing first');
			await run(host, { type: 'draft.select', optionId: pick.wordId });
			vi.setSystemTime((draft.phaseDeadlineAtMs ?? 0) - 1);
			expect(await runDurableObjectAlarm(stub)).toBe(true);
			await host.view((view) => view.phase === 'drawing', 'drawing');

			const first: ClientCommand = { type: 'drawing.batch', operations: stroke('first') };
			const firstId = host.send(first, { commandId: 'c_first_batch', clientSeq: 10_000 });
			expect((await host.ack(firstId)).event.status).toBe('applied');

			const { capacity } = COMMAND_RATE_LIMITS.drawing;
			const batches: ClientCommand[] = Array.from({ length: capacity + 4 }, (_, index) => ({
				type: 'drawing.batch',
				operations: stroke(`f${index}`),
			}));
			const { outcomes } = await flood(host, batches);
			expect(outcomes.filter((e) => e.event.type === 'command.ack')).toHaveLength(capacity - 1);
			expect(refusals(outcomes).map((error) => error.code)).toEqual(Array(5).fill('RATE_LIMITED'));

			host.send(first, { commandId: firstId, clientSeq: 10_000 });
			expect((await host.ack(firstId)).event.status).toBe('duplicate');
			await host.barrier();
		} finally {
			host.close();
		}
	});

	it('charges a reused command id with a changed payload like a new command and never verifies its account token', async () => {
		const account = await signup(uniqueUsername('reuse'));
		const roomCode = await createRoom();
		const member = await joinRoom(roomCode, 'Ana');
		try {
			const link: ClientCommand = { type: 'account.link', accountToken: account.token };
			const linkId = member.send(link, { clientSeq: 500 });
			expect((await member.ack(linkId)).event.status).toBe('applied');
			const lastVerifiedAtMs = await accountSessionLastUsedAtMs(account.profile.username);

			vi.setSystemTime(Date.now() + 60_000);
			const { capacity } = COMMAND_RATE_LIMITS.control;
			const replays = capacity + 5;
			for (let index = 0; index < replays; index += 1) member.send(link, { commandId: linkId, clientSeq: 501 + index });
			const outcomes = await outcomesOf(member, linkId, replays);

			expect(refusalCodeCounts(outcomes)).toEqual({ BAD_COMMAND: capacity, RATE_LIMITED: 5 });
			expect(await accountSessionLastUsedAtMs(account.profile.username)).toBe(lastVerifiedAtMs);

			member.send(link, { commandId: linkId, clientSeq: 500 });
			expect((await member.ack(linkId)).event.status).toBe('duplicate');
		} finally {
			member.close();
		}
	});

	it('refuses a pathological custom word from a socket that never joined without stalling the room', async () => {
		const roomCode = await createRoom();
		const member = await joinRoom(roomCode, 'Ana');
		const neverJoined = await RoomSocket.open(roomCode);
		try {
			const longRunOfSpaces = `a${' '.repeat(60_000)}b`;
			const startedAtMs = performance.now();
			const refused = neverJoined.send({ type: 'lobby.settings', patch: { customWords: [longRunOfSpaces] } });
			expect(await neverJoined.error(refused)).toMatchObject({ code: 'BAD_COMMAND' });
			await member.barrier();
			expect(performance.now() - startedAtMs).toBeLessThan(250);
		} finally {
			closeAll(member, neverJoined);
		}
	});

	it("refuses another member's acknowledged command id and charges the sender for it", async () => {
		const roomCode = await createRoom();
		const host = await joinRoom(roomCode, 'Ana');
		const guest = await joinRoom(roomCode, 'Ben');
		try {
			const addBot: ClientCommand = { type: 'lobby.bot.add', team: 'B' };
			const hostCommandId = host.send(addBot, { clientSeq: 700 });
			expect((await host.ack(hostCommandId)).event.status).toBe('applied');

			const { capacity } = COMMAND_RATE_LIMITS.control;
			const replays = capacity + 3;
			for (let index = 0; index < replays; index += 1) guest.send(addBot, { commandId: hostCommandId, clientSeq: 700 });
			const outcomes = await outcomesOf(guest, hostCommandId, replays);

			expect(refusalCodeCounts(outcomes)).toEqual({ BAD_COMMAND: capacity, RATE_LIMITED: 3 });
			await host.barrier();
			expect((await env.GAME_ROOM.getByName(roomCode).info()).memberCount).toBe(3);
		} finally {
			closeAll(host, guest);
		}
	});
});

describe('room handshake deadline and idle cleanup', { timeout: 30_000 }, () => {
	it('closes sockets that do not join (or whose member left) after the handshake timeout', async () => {
		const roomCode = await createRoom();
		const stub = env.GAME_ROOM.getByName(roomCode);
		const host = await joinRoom(roomCode, 'Ana');
		const leaver = await joinRoom(roomCode, 'Ben');
		const openedAtMs = Date.now();
		const lurker = await RoomSocket.open(roomCode);
		try {
			await run(leaver, { type: 'room.leave' });
			const alarmAt = await runInDurableObject(stub, (_instance, state) => state.storage.getAlarm());
			expect(alarmAt).toBe(openedAtMs + UNBOUND_SOCKET_TIMEOUT_MS);

			vi.setSystemTime(openedAtMs + UNBOUND_SOCKET_TIMEOUT_MS - 1);
			expect(await runDurableObjectAlarm(stub)).toBe(true);
			expect(await openSocketCount(roomCode)).toBe(3);

			vi.setSystemTime(openedAtMs + UNBOUND_SOCKET_TIMEOUT_MS);
			expect(await runDurableObjectAlarm(stub)).toBe(true);
			expect((await lurker.closed).code).toBe(4008);
			expect((await leaver.closed).code).toBe(4008);
			await host.barrier();
			expect(await openSocketCount(roomCode)).toBe(1);
		} finally {
			closeAll(host, leaver, lurker);
		}
	});

	it('deletes an idle room even while a socket waits unjoined, and tells that socket', async () => {
		const roomCode = await createRoom();
		const stub = env.GAME_ROOM.getByName(roomCode);
		vi.setSystemTime(Date.now() + IDLE_ROOM_TTL_MS + 1_000);
		const lurker = await RoomSocket.open(roomCode);
		try {
			expect(await runDurableObjectAlarm(stub)).toBe(true);
			expect(await lurker.error()).toMatchObject({ code: 'ROOM_NOT_FOUND', retryable: false });
			expect((await lurker.closed).code).toBe(4404);
			expect(await stub.info()).toEqual({ exists: false, phase: null, memberCount: 0, teams: { A: [], B: [] } });
		} finally {
			lurker.close();
		}
	});

	it('keeps an overdue idle cleanup due when the room wakes with no member connected', async () => {
		const roomCode = await createRoom();
		const stub = env.GAME_ROOM.getByName(roomCode);
		const cleanupDueAtMs = await runInDurableObject(stub, (_instance, state) => state.storage.getAlarm());
		expect(cleanupDueAtMs).toBe(Date.now() + IDLE_ROOM_TTL_MS);

		vi.setSystemTime(Date.now() + IDLE_ROOM_TTL_MS + 60_000);
		await evictDurableObject(stub);
		expect(await runInDurableObject(stub, (_instance, state) => state.storage.getAlarm())).toBe(cleanupDueAtMs);

		expect(await runDurableObjectAlarm(stub)).toBe(true);
		expect((await stub.info()).exists).toBe(false);
	});

	it('keeps an idle room while a member is connected', async () => {
		const roomCode = await createRoom();
		const stub = env.GAME_ROOM.getByName(roomCode);
		const host = await joinRoom(roomCode, 'Ana');
		try {
			vi.setSystemTime(Date.now() + IDLE_ROOM_TTL_MS + 1_000);
			expect(await runDurableObjectAlarm(stub)).toBe(true);
			expect((await stub.info()).exists).toBe(true);
			await host.barrier();
		} finally {
			host.close();
		}
	});
});
