import type { ClientCommand } from '@drawing-games/protocol';
import { env, evictDurableObject, runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

import { devToolsEnabled } from '../src/env';
import { closeAll, createRoom, fetchWorker, joinRoom, randomCommandId, resumeRoom, RoomSocket, run } from './room/harness';
import { WEB_APP_ORIGIN } from './web-origin';

describe('room routes', () => {
	it('creates a room with a 5-character code and reports its info', async () => {
		const response = await fetchWorker('/rooms', { method: 'POST', headers: { Origin: WEB_APP_ORIGIN } });
		expect(response.status).toBe(201);
		expect(response.headers.get('Access-Control-Allow-Origin')).toBe(WEB_APP_ORIGIN);
		const { roomCode } = (await response.json()) as { roomCode: string };
		expect(roomCode).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}$/);

		const info = await fetchWorker(`/rooms/${roomCode.toLowerCase()}`);
		expect(info.status).toBe(200);
		expect(await info.json()).toEqual({ exists: true, phase: 'lobby', memberCount: 0, teams: { A: [], B: [] } });

		const host = await joinRoom(roomCode, 'Ana');
		try {
			expect(await (await fetchWorker(`/rooms/${roomCode}`)).json()).toMatchObject({ exists: true, memberCount: 1 });
		} finally {
			host.close();
		}
	});

	it('creates a room with the asked round modes and lets the host switch to Frenzy only', async () => {
		const response = await fetchWorker('/rooms?modes=frenzy,normal', { method: 'POST' });
		expect(response.status).toBe(201);
		const { roomCode } = (await response.json()) as { roomCode: string };
		const host = await joinRoom(roomCode, 'Ana');
		try {
			expect((await host.view()).settings.roundModes).toEqual(['normal', 'frenzy']);
			await run(host, { type: 'lobby.settings', patch: { roundModes: ['frenzy'] } });
			expect((await host.view((view) => view.settings.roundModes?.length === 1, 'Frenzy only')).settings.roundModes).toEqual(['frenzy']);
		} finally {
			host.close();
		}
	});

	it('ignores a modes list that names an unknown mode and keeps the Mix default', async () => {
		const response = await fetchWorker('/rooms?modes=normal,sprint', { method: 'POST' });
		const { roomCode } = (await response.json()) as { roomCode: string };
		const host = await joinRoom(roomCode, 'Ana');
		try {
			expect((await host.view()).settings.roundModes).toEqual(['normal', 'frenzy']);
		} finally {
			host.close();
		}
	});

	it('lists who is on each team, in join order, for the join screen', async () => {
		const roomCode = await createRoom();
		const host = await joinRoom(roomCode, 'Ana');
		const guest = await joinRoom(roomCode, 'Bo', { team: 'B' });
		try {
			await run(host, { type: 'lobby.bot.add', team: 'B' });
			await host.barrier();
			const info = (await (await fetchWorker(`/rooms/${roomCode}`)).json()) as Record<string, unknown>;
			expect(info).toEqual({
				exists: true,
				phase: 'lobby',
				memberCount: 3,
				teams: {
					A: [{ name: 'Ana', bot: false }],
					B: [
						{ name: 'Bo', bot: false },
						{ name: expect.any(String), bot: true },
					],
				},
			});
		} finally {
			host.close();
			guest.close();
		}
	});

	it('reports unknown rooms as missing without creating them', async () => {
		const info = await fetchWorker('/rooms/ZZZZ9');
		expect(info.status).toBe(200);
		expect(await info.json()).toEqual({ exists: false, phase: null, memberCount: 0, teams: { A: [], B: [] } });
		const tables = await runInDurableObject(env.GAME_ROOM.getByName('ZZZZ9'), (_instance, state) =>
			state.storage.sql
				.exec<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'`)
				.toArray(),
		);
		expect(tables).toEqual([]);
	});

	it('validates methods and codes', async () => {
		expect((await fetchWorker('/rooms')).status).toBe(405);
		expect((await fetchWorker('/rooms/ABCDE', { method: 'POST' })).status).toBe(405);
		expect((await fetchWorker('/rooms/not-a-code!')).status).toBe(400);
	});

	it('refuses to create the same code twice', async () => {
		const roomCode = await createRoom();
		expect(await env.GAME_ROOM.getByName(roomCode).create(roomCode)).toBe(false);
	});

	it('closes sockets to a room that was never created with ROOM_NOT_FOUND / 4404', async () => {
		const client = await RoomSocket.open('NOPE7');
		expect(await client.error()).toMatchObject({ code: 'ROOM_NOT_FOUND', retryable: false });
		expect((await client.closed).code).toBe(4404);

		const stub = env.GAME_ROOM.getByName('NOPE7');
		const tables = await runInDurableObject(stub, (_instance, state) =>
			state.storage.sql
				.exec<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'`)
				.toArray(),
		);
		expect(tables).toEqual([]);
		expect(await stub.create('NOPE7')).toBe(true);
		expect(await stub.info()).toEqual({ exists: true, phase: 'lobby', memberCount: 0, teams: { A: [], B: [] } });
	});
});

describe('room handshake', () => {
	it('issues a private session and then a snapshot on join', async () => {
		const roomCode = await createRoom();
		const client = await RoomSocket.open(roomCode);
		try {
			const commandId = client.send({ type: 'room.join', displayName: '  Ana   Banana ' });
			const session = await client.domain('session.issued');
			expect(session.memberId).toMatch(/^m_[A-Za-z0-9_-]{12}$/);
			expect(session.resumeToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
			expect((await client.ack(commandId)).event.status).toBe('applied');
			const view = await client.view();
			expect(view.me).toMatchObject({ memberId: session.memberId, isHost: true, team: 'A', role: 'idle' });
			expect(view.members).toEqual([expect.objectContaining({ id: session.memberId, displayName: 'Ana Banana' })]);

			const stored = await runInDurableObject(env.GAME_ROOM.getByName(roomCode), (_instance, state) =>
				state.storage.sql.exec<{ token_hash: string; member_id: string }>('SELECT token_hash, member_id FROM sessions').toArray(),
			);
			expect(stored).toHaveLength(1);
			expect(stored[0]?.member_id).toBe(session.memberId);
			expect(stored[0]?.token_hash).toMatch(/^[0-9a-f]{64}$/);
			expect(stored[0]?.token_hash).not.toContain(session.resumeToken);
		} finally {
			client.close();
		}
	});

	it('gives each member a view with their own role and team', async () => {
		const roomCode = await createRoom();
		const ana = await joinRoom(roomCode, 'Ana');
		const ben = await joinRoom(roomCode, 'Ben');
		try {
			const benView = await ben.view();
			const anaView = await ana.view((view) => view.members.length === 2, 'two members');
			expect(anaView.me).toMatchObject({ memberId: ana.memberId, isHost: true, team: 'A' });
			expect(benView.me).toMatchObject({ memberId: ben.memberId, isHost: false, team: 'B' });
			expect(anaView.members.map((member) => member.id)).toEqual([ana.memberId, ben.memberId]);
			expect(anaView.lobby?.blockers).toContain('Waiting for Ben to ready up');
		} finally {
			ana.close();
			ben.close();
		}
	});

	it("keeps a guest browser's drawn and seen-it words as strict memory, the rest soft", async () => {
		const roomCode = await createRoom();
		const ana = await joinRoom(roomCode, 'Ana', {
			recentWordIds: ['animals/cat', 'food/pizza'],
			recentAvoidIds: ['nature/volcano', 'animals/cat'],
		});
		try {
			const members = await runInDurableObject(env.GAME_ROOM.getByName(roomCode), (_instance, state) => {
				const row = state.storage.sql.exec<{ value: string }>(`SELECT value FROM kv WHERE key = 'state.members'`).one();
				return JSON.parse(row.value) as { memory: { avoid: string[]; soft: string[] } }[];
			});
			expect(members[0]?.memory).toEqual({
				avoid: ['animals/cat', 'nature/volcano'],
				soft: ['food/pizza', 'animals/cat'],
			});
		} finally {
			ana.close();
		}
	});

	it('requires join or resume before any other command', async () => {
		const roomCode = await createRoom();
		const client = await RoomSocket.open(roomCode);
		try {
			const commandId = client.send({ type: 'lobby.ready', ready: true });
			expect(await client.error(commandId)).toMatchObject({ code: 'UNAUTHORIZED', retryable: false });
			const joined = client.send({ type: 'room.join', displayName: 'Ana' });
			await client.ack(joined);
			const again = client.send({ type: 'room.join', displayName: 'Ana' });
			expect(await client.error(again)).toMatchObject({ code: 'BAD_COMMAND' });
		} finally {
			client.close();
		}
	});

	it('resumes the same member after the socket closes', async () => {
		const roomCode = await createRoom();
		const first = await joinRoom(roomCode, 'Ana');
		const watcher = await joinRoom(roomCode, 'Ben');
		first.close();
		expect((await first.closed).code).toBe(1000);
		const offline = await watcher.view((view) => view.members.some((m) => m.id === first.memberId && !m.connected), 'Ana offline');
		expect(offline.members).toHaveLength(2);

		const resumed = await resumeRoom(roomCode, first.resumeToken ?? '');
		try {
			expect(resumed.memberId).toBe(first.memberId);
			expect(resumed.resumeToken).toBe(first.resumeToken);
			expect((await resumed.view()).me?.memberId).toBe(first.memberId);
			await watcher.view((view) => view.members.some((m) => m.id === first.memberId && m.connected), 'Ana back');
		} finally {
			resumed.close();
			watcher.close();
		}
	});

	it('resumes the same member after the Durable Object is evicted', async () => {
		const roomCode = await createRoom();
		const first = await joinRoom(roomCode, 'Ana');
		await run(first, { type: 'lobby.bot.add', team: 'B' });
		await evictDurableObject(env.GAME_ROOM.getByName(roomCode), { webSockets: 'close' });
		await first.closed;

		const resumed = await resumeRoom(roomCode, first.resumeToken ?? '');
		try {
			expect(resumed.memberId).toBe(first.memberId);
			const view = await resumed.view();
			expect(view.me).toMatchObject({ memberId: first.memberId, isHost: true });
			expect(view.members.map((member) => member.kind)).toEqual(['human', 'bot']);
			expect(view.members[0]?.connected).toBe(true);
		} finally {
			resumed.close();
		}
	});

	it('rejects an unknown resume token with UNAUTHORIZED', async () => {
		const roomCode = await createRoom();
		const client = await RoomSocket.open(roomCode);
		try {
			const withToken = client.send({ type: 'room.resume', resumeToken: 'not-a-real-token-0123456789' });
			expect(await client.error(withToken)).toMatchObject({ code: 'UNAUTHORIZED', retryable: false, commandId: withToken });
			const withoutToken = client.send({ type: 'room.resume' });
			expect(await client.error(withoutToken)).toMatchObject({ code: 'UNAUTHORIZED', retryable: false });
		} finally {
			client.close();
		}
	});

	it('rejects the token of a member who left the lobby', async () => {
		const roomCode = await createRoom();
		const host = await joinRoom(roomCode, 'Ana');
		const leaver = await joinRoom(roomCode, 'Ben');
		try {
			await run(leaver, { type: 'room.leave' });
			leaver.close();
			await host.view((view) => view.members.length === 1, 'Ben gone');
			const retry = await RoomSocket.open(roomCode);
			const commandId = retry.send({ type: 'room.resume', resumeToken: leaver.resumeToken ?? '' });
			expect(await retry.error(commandId)).toMatchObject({ code: 'UNAUTHORIZED' });
			retry.close();
		} finally {
			host.close();
		}
	});

	it('closes the older socket with 4001 when the same member connects again', async () => {
		const roomCode = await createRoom();
		const first = await joinRoom(roomCode, 'Ana');
		const second = await resumeRoom(roomCode, first.resumeToken ?? '');
		try {
			expect(await first.closed).toEqual({ code: 4001, reason: 'Replaced by a newer connection' });
			const view = await second.view();
			expect(view.members).toHaveLength(1);
			expect(view.members[0]?.connected).toBe(true);
			await run(second, { type: 'lobby.bot.add', team: 'B' });
			expect((await second.latestView()).members[0]?.connected).toBe(true);
		} finally {
			second.close();
		}
	});

	it('seats a retried join only from the session that first sent it', async () => {
		const roomCode = await createRoom();
		const join: ClientCommand = { type: 'room.join', displayName: 'Ana' };
		const sameCommand = { commandId: randomCommandId(), clientSeq: 7 };
		const original = await RoomSocket.open(roomCode);
		original.send(join, sameCommand);
		const seat = await original.domain('session.issued');
		await original.ack(sameCommand.commandId);

		const otherSession = await RoomSocket.open(roomCode);
		const sameSession = await RoomSocket.open(roomCode, original.sessionId);
		try {
			otherSession.send(join, sameCommand);
			expect(await otherSession.error(sameCommand.commandId)).toMatchObject({ code: 'BAD_COMMAND', retryable: false });
			expect(otherSession.hasDomain('session.issued')).toBe(false);
			await original.barrier();

			sameSession.send(join, sameCommand);
			expect((await sameSession.domain('session.issued')).memberId).toBe(seat.memberId);
			expect((await sameSession.ack(sameCommand.commandId)).event.status).toBe('duplicate');
			expect((await original.closed).code).toBe(4001);
			expect((await env.GAME_ROOM.getByName(roomCode).info()).memberCount).toBe(1);
		} finally {
			closeAll(original, otherSession, sameSession);
		}
	});

	it('replaces the resume token when a join is retried and leaves other members alone', async () => {
		const roomCode = await createRoom();
		const bystander = await joinRoom(roomCode, 'Ben');
		const join: ClientCommand = { type: 'room.join', displayName: 'Ana' };
		const sameCommand = { commandId: randomCommandId(), clientSeq: 3 };
		const first = await RoomSocket.open(roomCode);
		first.send(join, sameCommand);
		const neverReceived = await first.domain('session.issued');
		await first.ack(sameCommand.commandId);

		const retry = await RoomSocket.open(roomCode, first.sessionId);
		retry.send(join, sameCommand);
		const reissued = await retry.domain('session.issued');
		await retry.ack(sameCommand.commandId);
		const staleToken = await RoomSocket.open(roomCode);
		try {
			expect(reissued.memberId).toBe(neverReceived.memberId);
			expect(reissued.resumeToken).not.toBe(neverReceived.resumeToken);
			const storedHashes = await runInDurableObject(env.GAME_ROOM.getByName(roomCode), (_instance, state) =>
				state.storage.sql.exec('SELECT token_hash FROM sessions WHERE member_id = ?', reissued.memberId).toArray(),
			);
			expect(storedHashes).toHaveLength(1);

			const refused = staleToken.send({ type: 'room.resume', resumeToken: neverReceived.resumeToken });
			expect(await staleToken.error(refused)).toMatchObject({ code: 'UNAUTHORIZED' });
			const resumed = await resumeRoom(roomCode, reissued.resumeToken);
			expect(resumed.memberId).toBe(reissued.memberId);
			const bystanderAgain = await resumeRoom(roomCode, bystander.resumeToken ?? '');
			expect(bystanderAgain.memberId).toBe(bystander.memberId);
			closeAll(resumed, bystanderAgain);
		} finally {
			closeAll(bystander, first, retry, staleToken);
		}
	});

	it('closes the socket of a member the host removes', async () => {
		const roomCode = await createRoom();
		const host = await joinRoom(roomCode, 'Ana');
		const guest = await joinRoom(roomCode, 'Ben');
		try {
			await run(host, { type: 'lobby.member.remove', memberId: guest.memberId ?? '' });
			expect((await guest.closed).code).toBe(4003);
		} finally {
			host.close();
		}
	});
});

describe('room commands', () => {
	it('applies a duplicate commandId once and answers with a duplicate ack', async () => {
		const roomCode = await createRoom();
		const host = await joinRoom(roomCode, 'Ana');
		try {
			const commandId = randomCommandId();
			host.send({ type: 'lobby.bot.add', team: 'B' }, { commandId, clientSeq: 50 });
			const applied = await host.ack(commandId);
			expect(applied.event.status).toBe('applied');
			await host.view((view) => view.members.length === 2, 'bot added');

			host.send({ type: 'lobby.bot.add', team: 'B' }, { commandId, clientSeq: 50 });
			const duplicate = await host.ack(commandId);
			expect(duplicate.event.status).toBe('duplicate');
			expect(duplicate.roomSeq).toBe(applied.roomSeq);

			await host.barrier();
			const info = (await (await fetchWorker(`/rooms/${roomCode}`)).json()) as { memberCount: number };
			expect(info.memberCount).toBe(2);

			host.send({ type: 'lobby.bot.add', team: 'A' }, { commandId, clientSeq: 51 });
			expect(await host.error(commandId)).toMatchObject({ code: 'BAD_COMMAND' });
		} finally {
			host.close();
		}
	});

	it('still recognises duplicates in a room stored before command records were kept per member', async () => {
		const roomCode = await createRoom();
		const stub = env.GAME_ROOM.getByName(roomCode);
		const host = await joinRoom(roomCode, 'Ana');
		const addBot: ClientCommand = { type: 'lobby.bot.add', team: 'B' };
		const commandId = host.send(addBot, { clientSeq: 40 });
		await host.ack(commandId);
		await runInDurableObject(stub, (_instance, state) => {
			state.storage.sql.exec('DROP INDEX commands_by_member');
			state.storage.sql.exec(
				`INSERT INTO commands (command_id, member_id, signature, ack, created_at) VALUES ('c_departed', 'm_departed', 'sig', '{"clientSeq":1,"roomSeq":1}', 1)`,
			);
		});
		await evictDurableObject(stub, { webSockets: 'close' });
		await host.closed;

		const resumed = await resumeRoom(roomCode, host.resumeToken ?? '');
		try {
			resumed.send(addBot, { commandId, clientSeq: 40 });
			expect((await resumed.ack(commandId)).event.status).toBe('duplicate');
			const stored = await runInDurableObject(stub, (_instance, state) => ({
				indexes: state.storage.sql.exec(`SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'commands_by_member'`).toArray(),
				departed: state.storage.sql.exec(`SELECT command_id FROM commands WHERE member_id = 'm_departed'`).toArray(),
			}));
			expect(stored.indexes).toHaveLength(1);
			expect(stored.departed).toEqual([]);
		} finally {
			resumed.close();
		}
	});

	it("forgets a member's command records once they leave", async () => {
		const roomCode = await createRoom();
		const host = await joinRoom(roomCode, 'Ana');
		const leaver = await joinRoom(roomCode, 'Ben');
		try {
			await run(leaver, { type: 'lobby.ready', ready: true });
			await run(leaver, { type: 'room.leave' });
			await host.barrier();
			const remaining = await runInDurableObject(env.GAME_ROOM.getByName(roomCode), (_instance, state) =>
				state.storage.sql.exec<{ member_id: string }>('SELECT DISTINCT member_id FROM commands').toArray(),
			);
			expect(remaining).toEqual([{ member_id: host.memberId }]);
		} finally {
			closeAll(host, leaver);
		}
	});

	it('maps reducer rejections to protocol errors', async () => {
		const roomCode = await createRoom();
		const host = await joinRoom(roomCode, 'Ana');
		const guest = await joinRoom(roomCode, 'Ben');
		try {
			const start = guest.send({ type: 'match.start' });
			expect(await guest.error(start)).toMatchObject({ code: 'NOT_ALLOWED', retryable: false, commandId: start });
			const early = host.send({ type: 'match.start' });
			expect(await host.error(early)).toMatchObject({ code: 'NOT_ALLOWED', message: expect.stringContaining('needs at least 2 players') });
		} finally {
			host.close();
			guest.close();
		}
	});

	it('refuses the dev skip unless the server turns dev tools on', async () => {
		expect(devToolsEnabled(env)).toBe(false);
		expect(devToolsEnabled({ DEV_TOOLS: 'true' })).toBe(true);
		const roomCode = await createRoom();
		const host = await joinRoom(roomCode, 'Ana');
		try {
			const skip = host.send({ type: 'dev.skip-phase' });
			expect(await host.error(skip)).toMatchObject({ code: 'NOT_ALLOWED', message: 'Dev tools are off on this server.', commandId: skip });
		} finally {
			host.close();
		}
	});
});
