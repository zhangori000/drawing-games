import { usageTodaySchema } from '@drawing-games/protocol';
import { env, listDurableObjectIds, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ACCOUNT_USAGE_FLUSH_DELAY_MS } from '../src/accounts/account-actor';
import { CLIENT_RATE_LIMITS } from '../src/client-limits';
import { IDLE_ROOM_TTL_MS, ROOM_MISSING_HEADER } from '../src/room/constants';
import { MISSING_ROOM_REQUEST_USAGE, type GameRoom } from '../src/room/game-room';
import { handleRoomsRequest } from '../src/room/routes';
import { rowsWrittenByDeletingRoom } from '../src/room/schema';
import { generateRoomCode } from '../src/room/secrets';
import { ACTIVE_GAP_CAP_MS, NO_USAGE, UsageTally, addUsage, utcDay, type DayUsage, type UsageCounts } from '../src/usage/tally';
import {
	REFUSED_WRITES_BEFORE_USED_UP,
	USAGE_DAYS_KEPT,
	USAGE_METER_NAME,
	createUsageSchema,
	readUsageDays,
} from '../src/usage/usage-meter';
import { actorStub, signup, uniqueUsername } from './accounts/helpers';
import { closeAll, createRoom, fetchWorker, joinRoom, randomSessionId, RoomSocket, run } from './room/harness';
import { WEB_APP_ORIGIN } from './web-origin';
import { ROWS_WRITTEN_BY_STATEMENT as ROWS } from './room/rows-written';

const DAY_MS = 24 * 60 * 60 * 1000;
const FAR_FUTURE_MS = Date.UTC(2150, 0, 1);
const FRONT_DOOR_REPORT_EVERY_MS = 30_000;

const openSockets: RoomSocket[] = [];

function meter() {
	return env.USAGE.getByName(USAGE_METER_NAME);
}

function farFutureMidnight(testNumber: number): number {
	return FAR_FUTURE_MS + testNumber * 30 * DAY_MS;
}

function onDay(day: string, counts: Partial<UsageCounts>): DayUsage {
	return { day, counts: { ...NO_USAGE, ...counts } };
}

function storedDay(day: string): Promise<UsageCounts | null> {
	return runInDurableObject(meter(), (_meter, state) => {
		createUsageSchema(state.storage.sql);
		return readUsageDays(state.storage.sql, day, day)[0]?.counts ?? null;
	});
}

function totalOf(days: readonly DayUsage[]): UsageCounts {
	return days.reduce((sum, { counts }) => addUsage(sum, counts), NO_USAGE);
}

function meterPending(): Promise<readonly DayUsage[]> {
	return runInDurableObject(meter(), (usageMeter) => usageMeter['usage'].pending());
}

function rowsWrittenSoFar(room: GameRoom): number {
	return totalOf(room['usage'].pending()).rowsWritten;
}

interface OpenedSocket {
	readonly socket: WebSocket;
	readonly closed: Promise<void>;
	readonly roomMissing: boolean;
}

function acceptSocket(response: Response): OpenedSocket {
	expect(response.status).toBe(101);
	const socket = response.webSocket;
	if (socket === null) throw new Error('Expected a WebSocket response');
	const closed = new Promise<void>((resolve) => socket.addEventListener('close', () => resolve()));
	socket.accept();
	return { socket, closed, roomMissing: response.headers.has(ROOM_MISSING_HEADER) };
}

async function openWithoutTheWorker(stub: DurableObjectStub<GameRoom>, roomCode: string): Promise<OpenedSocket> {
	return acceptSocket(
		await stub.fetch(`https://game-room.internal/socket?roomCode=${roomCode}&sessionId=${randomSessionId()}`, {
			headers: { Upgrade: 'websocket' },
		}),
	);
}

function roomsRequest(frontDoor: UsageTally, path: string, headers: HeadersInit = {}): Promise<Response> {
	const url = new URL(`https://example.com${path}`);
	return handleRoomsRequest(new Request(url, { headers }), env, url, frontDoor);
}

function roomRequestsCounted(stub: DurableObjectStub<GameRoom>): Promise<number> {
	return runInDurableObject(stub, (room) => totalOf(room['usage'].pending()).doRequests);
}

function closeSocket({ socket }: OpenedSocket): void {
	try {
		socket.close(1000, 'leaving');
	} catch {}
}

async function deleteAlarmsOfRoomsFromEarlierFiles(): Promise<void> {
	for (const id of await listDurableObjectIds(env.GAME_ROOM)) {
		await runInDurableObject(env.GAME_ROOM.get(id), (_room, state) => state.storage.deleteAlarm());
	}
}

async function addBots(host: RoomSocket): Promise<void> {
	for (const team of ['A', 'B', 'B'] as const) await run(host, { type: 'lobby.bot.add', team });
}

function usageFrom(address: string, init: RequestInit = {}): Promise<Response> {
	return fetchWorker('/usage', { ...init, headers: { 'CF-Connecting-IP': address, Origin: WEB_APP_ORIGIN } });
}

async function statuses(count: number, send: () => Promise<Response>): Promise<number[]> {
	const result: number[] = [];
	for (let index = 0; index < count; index += 1) {
		const response = await send();
		result.push(response.status);
		await response.body?.cancel();
	}
	return result;
}

beforeAll(deleteAlarmsOfRoomsFromEarlierFiles);

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
});

afterEach(() => {
	closeAll(...openSockets.splice(0));
	vi.useRealTimers();
});

describe('UsageMeter', () => {
	it('merges two reports for one day into one row', async () => {
		const day = utcDay(farFutureMidnight(1));
		await meter().add([onDay(day, { rowsWritten: 5, doRequests: 1 })]);
		await meter().add([onDay(day, { rowsWritten: 7, socketMessages: 3 })]);

		expect(await storedDay(day)).toEqual({ ...NO_USAGE, rowsWritten: 12, doRequests: 1, socketMessages: 3 });
	});

	it('keeps each day of a report that spans midnight on its own row', async () => {
		const first = utcDay(farFutureMidnight(2));
		const second = utcDay(farFutureMidnight(2) + DAY_MS);
		await meter().add([onDay(first, { doRequests: 2 }), onDay(second, { doRequests: 3 }), onDay(second, { activeMs: 40 })]);

		expect(await storedDay(first)).toEqual({ ...NO_USAGE, doRequests: 2 });
		expect(await storedDay(second)).toEqual({ ...NO_USAGE, doRequests: 3, activeMs: 40 });
	});

	it('counts its own requests at once and its own rows one call later', async () => {
		const nowMs = farFutureMidnight(3);
		const day = utcDay(nowMs);
		vi.setSystemTime(nowMs);

		await meter().add([]);
		const first = (await storedDay(day)) ?? NO_USAGE;
		expect(first.doRequests).toBeGreaterThanOrEqual(1);
		const waiting = totalOf(await meterPending());
		expect(waiting.doRequests).toBe(0);
		expect(waiting.rowsWritten).toBeGreaterThanOrEqual(ROWS.usageDayUpsert);

		const summary = await meter().today();
		expect(summary.day).toBe(day);
		expect(summary.used.doRequests).toBeGreaterThanOrEqual(first.doRequests + 1);
		expect(summary.used.rowsWritten).toBeGreaterThanOrEqual(first.rowsWritten + ROWS.usageDayUpsert);

		await meter().add([]);
		const second = (await storedDay(day)) ?? NO_USAGE;
		expect(second.doRequests).toBeGreaterThanOrEqual(first.doRequests + 2);
		expect(second.rowsWritten).toBeGreaterThanOrEqual(first.rowsWritten + ROWS.usageDayUpsert);
		expect(second.rowsRead).toBeGreaterThan(first.rowsRead);
	});

	it(`keeps ${USAGE_DAYS_KEPT} days and deletes older rows on the first report of a day`, async () => {
		const nowMs = farFutureMidnight(4);
		const tooOld = utcDay(nowMs - USAGE_DAYS_KEPT * DAY_MS);
		const oldestKept = utcDay(nowMs - (USAGE_DAYS_KEPT - 1) * DAY_MS);
		await meter().add([onDay(tooOld, { rowsRead: 1 }), onDay(oldestKept, { rowsRead: 1 })]);
		expect(await storedDay(tooOld)).not.toBeNull();

		vi.setSystemTime(nowMs);
		await meter().add([]);

		expect(await storedDay(tooOld)).toBeNull();
		expect(await storedDay(oldestKept)).toEqual({ ...NO_USAGE, rowsRead: 1 });
	});

	it('stores only well-formed days and non-negative whole counts', async () => {
		const day = utcDay(farFutureMidnight(5));
		const report = [
			onDay('not-a-day', { rowsRead: 9 }),
			onDay(`${day}T00:00:00Z`, { rowsRead: 9 }),
			{
				day,
				counts: {
					rowsRead: -5,
					rowsWritten: 1.5,
					doRequests: 'many',
					socketMessages: Number.POSITIVE_INFINITY,
					workerRequests: 2 ** 60,
					activeMs: Number.NaN,
					matchesStarted: 3,
					extra: 4,
				},
			},
			{ day },
			null,
			'junk',
		];
		await meter().add(report as unknown as DayUsage[]);
		await meter().add('junk' as unknown as DayUsage[]);

		expect(await storedDay(day)).toEqual({ ...NO_USAGE, matchesStarted: 3 });
		expect(await storedDay('not-a-day')).toBeNull();
	});

	it('keeps refused reports in memory, says no matches are left that day after two refusals in a row, and stores them with the next write', async () => {
		const nowMs = farFutureMidnight(10);
		const day = utcDay(nowMs);
		vi.setSystemTime(nowMs);
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		try {
			await runInDurableObject(env.USAGE.getByName('refused-writes'), async (usageMeter, state) => {
				const sql = usageMeter['sql'];
				const exec = sql.exec.bind(sql);
				const refuseWrites = () =>
					vi.spyOn(sql, 'exec').mockImplementation((query, ...bindings) => {
						if (/^\s*(INSERT|DELETE)\b/.test(query)) throw new Error('Exceeded allowed rows written');
						return exec(query, ...bindings);
					});
				const stored = () => {
					createUsageSchema(state.storage.sql);
					return readUsageDays(state.storage.sql, day, day)[0]?.counts ?? null;
				};

				const refused = refuseWrites();
				await usageMeter.add([onDay(day, { rowsWritten: 40, matchesStarted: 1 })]);
				expect(REFUSED_WRITES_BEFORE_USED_UP).toBe(2);
				const afterOneRefusal = await usageMeter.today();
				expect(afterOneRefusal.matchesLeft).toBeGreaterThan(0);
				expect(afterOneRefusal.used.rowsWritten).toBeGreaterThanOrEqual(40);
				await usageMeter.add([onDay(day, { rowsWritten: 60, matchesStarted: 1, matchesEnded: 1, matchesFinished: 1 })]);
				const whileRefused = await usageMeter.today();
				expect(whileRefused).toMatchObject({ day, matchesLeft: 0, limitedBy: 'rowsWritten', matchesToday: 2, matchesMeasured: 1 });
				expect(whileRefused.used.rowsWritten).toBeGreaterThanOrEqual(100);
				expect(whileRefused.used.doRequests).toBeGreaterThanOrEqual(3);
				expect(stored()).toBeNull();
				expect(warn).toHaveBeenCalledWith(
					'usage: meter write refused',
					expect.objectContaining({ message: 'Exceeded allowed rows written' }),
				);

				refused.mockRestore();
				await usageMeter.add([]);
				expect(stored()).toMatchObject({ matchesStarted: 2, matchesEnded: 1, matchesFinished: 1 });
				expect(stored()?.rowsWritten).toBeGreaterThanOrEqual(100);
				expect(stored()?.doRequests).toBeGreaterThanOrEqual(2);
				expect(usageMeter['unsaved']).toEqual([]);
				const accepted = await usageMeter.today();
				expect(accepted.matchesLeft).toBeGreaterThan(0);
				expect(accepted.matchesToday).toBe(2);

				const refusedAgain = refuseWrites();
				await usageMeter.add([onDay(day, { rowsWritten: 5 })]);
				expect((await usageMeter.today()).matchesLeft).toBeGreaterThan(0);
				await usageMeter.add([onDay(day, { rowsWritten: 5 })]);
				expect((await usageMeter.today()).matchesLeft).toBe(0);
				vi.setSystemTime(nowMs + DAY_MS);
				expect((await usageMeter.today()).matchesLeft).toBeGreaterThan(0);
				refusedAgain.mockRestore();
			});
		} finally {
			warn.mockRestore();
		}
	});
});

describe('GET /usage', { timeout: 30_000 }, () => {
	it("returns today's usage with CORS and a one-minute cache", async () => {
		const response = await fetchWorker('/usage', { headers: { Origin: WEB_APP_ORIGIN } });

		expect(response.status).toBe(200);
		expect(response.headers.get('Cache-Control')).toBe('public, max-age=60');
		expect(response.headers.get('Access-Control-Allow-Origin')).toBe(WEB_APP_ORIGIN);
		expect(response.headers.get('Vary')).toBe('Origin');
		const body = usageTodaySchema.parse(await response.json());
		expect(body.day).toBe(utcDay(Date.now()));
		expect(body.resetsAtMs).toBeGreaterThan(Date.now());
	});

	it('allows only GET, and answers a preflight', async () => {
		const posted = await fetchWorker('/usage', { method: 'POST', headers: { Origin: WEB_APP_ORIGIN } });
		expect(posted.status).toBe(405);
		expect(posted.headers.get('Allow')).toBe('GET');
		expect(posted.headers.get('Access-Control-Allow-Origin')).toBe(WEB_APP_ORIGIN);

		const preflight = await fetchWorker('/usage', { method: 'OPTIONS', headers: { Origin: WEB_APP_ORIGIN } });
		expect(preflight.status).toBe(204);
		expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe(WEB_APP_ORIGIN);
	});

	it('limits usage checks per address, with Retry-After and CORS', async () => {
		const { capacity } = CLIENT_RATE_LIMITS.usageRead;

		expect(new Set(await statuses(capacity, () => usageFrom('203.0.113.60')))).toEqual(new Set([200]));
		const limited = await usageFrom('203.0.113.60');
		expect(limited.status).toBe(429);
		expect(limited.headers.get('Retry-After')).toBe('2');
		expect(limited.headers.get('Access-Control-Allow-Origin')).toBe(WEB_APP_ORIGIN);
		expect(await limited.json()).toMatchObject({ code: 'RATE_LIMITED', retryAfterMs: 2_000 });

		expect((await usageFrom('203.0.113.61')).status).toBe(200);
		vi.setSystemTime(Date.now() + 2_000);
		expect((await usageFrom('203.0.113.60')).status).toBe(200);
	});

	it('does not limit loopback clients', async () => {
		const { capacity } = CLIENT_RATE_LIMITS.usageRead;
		expect(new Set(await statuses(capacity + 5, () => usageFrom('127.0.0.1')))).toEqual(new Set([200]));
	});
});

describe('room usage tally', { timeout: 30_000 }, () => {
	it('counts one row written for each alarm the room sets', async () => {
		const roomCode = await createRoom();
		const stub = env.GAME_ROOM.getByName(roomCode);
		const rowsBefore = await runInDurableObject(stub, (room) => rowsWrittenSoFar(room));

		openSockets.push(await RoomSocket.open(roomCode));

		expect(await runInDurableObject(stub, (room) => rowsWrittenSoFar(room) - rowsBefore)).toBe(1);
	});
});

describe('usage reports', { timeout: 30_000 }, () => {
	it('reports a room at once when a match starts and when its last socket closes', async () => {
		const nowMs = farFutureMidnight(6);
		const day = utcDay(nowMs);
		vi.setSystemTime(nowMs);
		const roomCode = await createRoom();
		const host = await joinRoom(roomCode, 'Ana');
		openSockets.push(host);
		for (const team of ['A', 'B', 'B'] as const) await run(host, { type: 'lobby.bot.add', team });
		expect((await storedDay(day))?.matchesStarted ?? 0).toBe(0);

		await run(host, { type: 'match.start' });

		await vi.waitFor(async () => expect(await storedDay(day)).toMatchObject({ matchesStarted: 1 }));
		const started = await storedDay(day);
		expect(started?.rowsWritten).toBeGreaterThan(0);
		expect(started?.socketMessages).toBe(5);

		await host.barrier();
		host.close();
		await vi.waitFor(async () => expect((await storedDay(day))?.socketMessages).toBe(6));
	});

	it('reports Worker requests once the front door has counted for 30 seconds', async () => {
		const nowMs = farFutureMidnight(7);
		const day = utcDay(nowMs);
		vi.setSystemTime(nowMs - 60_000);
		await (await fetchWorker('/health')).body?.cancel();
		vi.setSystemTime(nowMs);

		await (await fetchWorker('/health')).body?.cancel();
		await vi.waitFor(async () => expect((await storedDay(day))?.workerRequests).toBe(1));
		await (await fetchWorker('/health')).body?.cancel();
		vi.setSystemTime(nowMs + 30_000);
		await (await fetchWorker('/health')).body?.cancel();

		await vi.waitFor(async () => expect((await storedDay(day))?.workerRequests).toBe(3));
	});

	it('reports an account actor shortly after a signup', async () => {
		const nowMs = farFutureMidnight(8);
		const day = utcDay(nowMs);
		vi.setSystemTime(nowMs);
		const username = uniqueUsername('meter');

		await signup(username);
		const actorUsage = () =>
			runInDurableObject(actorStub(username), (actor) => ({ pending: actor['usage'].pending(), flushArmed: actor['flushArmed'] }));
		const signedUp = await actorUsage();
		const before = (await storedDay(day)) ?? NO_USAGE;
		expect(signedUp.flushArmed).toBe(true);
		expect(signedUp.pending).toEqual([
			{ day, counts: expect.objectContaining({ doRequests: 1, activeMs: ACTIVE_GAP_CAP_MS, socketMessages: 0, workerRequests: 0 }) },
		]);
		const { rowsWritten } = totalOf(signedUp.pending);
		expect(rowsWritten).toBeGreaterThan(0);

		await vi.waitFor(async () => expect(await actorUsage()).toEqual({ pending: [], flushArmed: false }), {
			timeout: ACCOUNT_USAGE_FLUSH_DELAY_MS * 4,
		});
		await vi.waitFor(async () => {
			const stored = (await storedDay(day)) ?? NO_USAGE;
			expect(stored.rowsWritten - before.rowsWritten).toBeGreaterThanOrEqual(rowsWritten);
			expect(stored.activeMs - before.activeMs).toBeGreaterThanOrEqual(ACTIVE_GAP_CAP_MS + ACCOUNT_USAGE_FLUSH_DELAY_MS);
		});
	});

	it('reports at least the teardown estimate when idle cleanup deletes a room', async () => {
		const nowMs = farFutureMidnight(9);
		const day = utcDay(nowMs);
		vi.setSystemTime(nowMs);
		const roomCode = await createRoom();
		const stub = env.GAME_ROOM.getByName(roomCode);
		const before = await runInDurableObject(stub, (room, state) => ({
			pending: rowsWrittenSoFar(room),
			teardown: rowsWrittenByDeletingRoom(state.storage.sql) + 1,
		}));
		expect(before.pending).toBeGreaterThan(0);

		const storedBefore = (await storedDay(day)) ?? NO_USAGE;

		vi.setSystemTime(nowMs + IDLE_ROOM_TTL_MS + 1_000);
		expect(await runDurableObjectAlarm(stub)).toBe(true);
		expect(await runInDurableObject(stub, (room) => ({ exists: room['state'] !== null, pending: room['usage'].pending() }))).toEqual({
			exists: false,
			pending: [],
		});

		await vi.waitFor(async () =>
			expect(((await storedDay(day)) ?? NO_USAGE).rowsWritten - storedBefore.rowsWritten).toBeGreaterThanOrEqual(
				before.pending + before.teardown,
			),
		);
	});

	it('leaves sockets that never joined to the 15 s cadence instead of reporting when they close, and counts none on a missing room', async () => {
		const nowMs = farFutureMidnight(11);
		const day = utcDay(nowMs);
		vi.setSystemTime(nowMs);
		const missingCode = generateRoomCode();
		const existingCode = generateRoomCode();
		const existing = env.GAME_ROOM.getByName(existingCode);
		expect(await existing.create(existingCode)).toBe(true);
		const rooms = [
			{ roomCode: missingCode, stub: env.GAME_ROOM.getByName(missingCode), sockets: 3, doRequests: 0, roomMissing: true },
			{ roomCode: existingCode, stub: existing, sockets: 2, doRequests: 1 + 2, roomMissing: false },
		];

		for (const { roomCode, stub, sockets, doRequests, roomMissing } of rooms) {
			const closes = await runInDurableObject(stub, (room) => vi.spyOn(room, 'webSocketClose'));
			for (let index = 0; index < sockets; index += 1) {
				const opened = await openWithoutTheWorker(stub, roomCode);
				expect(opened.roomMissing, roomCode).toBe(roomMissing);
				if (stub !== existing) await opened.closed;
				closeSocket(opened);
			}
			await vi.waitFor(() => expect(closes.mock.settledResults.filter((result) => result.type === 'fulfilled')).toHaveLength(sockets));
			expect(await roomRequestsCounted(stub), roomCode).toBe(doRequests);
			closes.mockRestore();
		}
		expect(await storedDay(day)).toBeNull();
	});

	it('counts no message that reaches a socket to a missing room, so that room has nothing to report', async () => {
		const roomCode = generateRoomCode();
		const stub = env.GAME_ROOM.getByName(roomCode);
		const messages = await runInDurableObject(stub, (room) => vi.spyOn(room, 'webSocketMessage'));
		const opened = await openWithoutTheWorker(stub, roomCode);
		expect(opened.roomMissing).toBe(true);
		opened.socket.send(JSON.stringify({ type: 'room.resume' }));
		await vi.waitFor(() => expect(messages.mock.settledResults.filter((result) => result.type === 'fulfilled')).toHaveLength(1));
		await opened.closed;
		const counted = await runInDurableObject(stub, (room) => {
			const { socketMessages, activeMs } = totalOf(room['usage'].pending());
			return { socketMessages, activeMs };
		});
		expect(counted).toEqual({ socketMessages: 0, activeMs: 0 });
		messages.mockRestore();
	});

	it('counts each lookup or socket that finds no room once, at the front door, and each one an existing room answers only in that room', async () => {
		const nowMs = farFutureMidnight(17);
		const day = utcDay(nowMs);
		vi.setSystemTime(nowMs);
		const frontDoor = new UsageTally(FRONT_DOOR_REPORT_EVERY_MS);
		const missingCode = generateRoomCode();
		const missing = env.GAME_ROOM.getByName(missingCode);
		const existingCode = generateRoomCode();
		const existing = env.GAME_ROOM.getByName(existingCode);
		expect(await existing.create(existingCode)).toBe(true);
		const existingBefore = await roomRequestsCounted(existing);
		const socketPath = (roomCode: string) => `/rooms/${roomCode}/socket?sessionId=${randomSessionId()}`;

		const missingLookup = await roomsRequest(frontDoor, `/rooms/${missingCode}`);
		expect(await missingLookup.json()).toMatchObject({ exists: false });
		const missingSocket = acceptSocket(await roomsRequest(frontDoor, socketPath(missingCode), { Upgrade: 'websocket' }));
		await missingSocket.closed;

		expect(missingSocket.roomMissing).toBe(false);
		expect(frontDoor.pending()).toEqual([
			{
				day,
				counts: {
					...NO_USAGE,
					doRequests: 2 * (MISSING_ROOM_REQUEST_USAGE.doRequests ?? 0),
					activeMs: 2 * (MISSING_ROOM_REQUEST_USAGE.activeMs ?? 0),
				},
			},
		]);
		expect(MISSING_ROOM_REQUEST_USAGE).toEqual({ doRequests: 1, activeMs: ACTIVE_GAP_CAP_MS });
		expect(await roomRequestsCounted(missing)).toBe(0);

		const existingLookup = await roomsRequest(frontDoor, `/rooms/${existingCode}`);
		expect(await existingLookup.json()).toMatchObject({ exists: true });
		const existingSocket = acceptSocket(await roomsRequest(frontDoor, socketPath(existingCode), { Upgrade: 'websocket' }));

		expect(existingSocket.roomMissing).toBe(false);
		expect(totalOf(frontDoor.pending()).doRequests).toBe(2);
		expect((await roomRequestsCounted(existing)) - existingBefore).toBe(2);
		closeSocket(existingSocket);
		expect(frontDoor.takeReport(nowMs + FRONT_DOOR_REPORT_EVERY_MS - 1)).toEqual([]);
		expect(await storedDay(day)).toBeNull();
	});

	it('reports at once when the last member leaves the lobby', async () => {
		const nowMs = farFutureMidnight(12);
		const day = utcDay(nowMs);
		vi.setSystemTime(nowMs);
		const roomCode = await createRoom();
		const host = await joinRoom(roomCode, 'Ana');
		openSockets.push(host);

		await run(host, { type: 'room.leave' });

		await vi.waitFor(async () => expect((await storedDay(day))?.socketMessages).toBe(2));
	});

	it('counts a match when it ends, and as finished only when it reaches the final scores', async () => {
		const nowMs = farFutureMidnight(13);
		const day = utcDay(nowMs);
		vi.setSystemTime(nowMs);
		const roomCode = await createRoom();
		const stub = env.GAME_ROOM.getByName(roomCode);
		const host = await joinRoom(roomCode, 'Ana', { team: 'A' });
		openSockets.push(host);
		await addBots(host);
		await run(host, { type: 'lobby.settings', patch: { rounds: 2, showdown: false } });
		await run(host, { type: 'match.start' });
		await vi.waitFor(async () => expect(await storedDay(day)).toMatchObject({ matchesStarted: 1, matchesEnded: 0, matchesFinished: 0 }));

		let view = await host.view((entry) => entry.phase === 'word-draft', 'draft');
		for (let step = 0; step < 12 && view.phase !== 'stats'; step += 1) {
			const phase = view.phase;
			vi.setSystemTime((view.phaseDeadlineAtMs ?? Date.now()) + 1);
			expect(await runDurableObjectAlarm(stub)).toBe(true);
			view = await host.view((entry) => entry.phase !== phase, `after ${phase}`);
		}
		expect(view.phase).toBe('stats');
		await vi.waitFor(async () => expect(await storedDay(day)).toMatchObject({ matchesStarted: 1, matchesEnded: 1, matchesFinished: 1 }));

		await run(host, { type: 'rematch.vote', mode: 'change-settings' });
		await addBots(host);
		await run(host, { type: 'match.start' });
		await run(host, { type: 'surrender.vote', approve: true });
		await host.view((entry) => entry.phase === 'stats', 'forfeited');
		await vi.waitFor(async () => expect(await storedDay(day)).toMatchObject({ matchesStarted: 2, matchesEnded: 2, matchesFinished: 1 }));

		await run(host, { type: 'rematch.vote', mode: 'change-settings' });
		await addBots(host);
		await run(host, { type: 'match.start' });
		await run(host, { type: 'room.leave' });
		await vi.waitFor(async () => expect(await storedDay(day)).toMatchObject({ matchesStarted: 3, matchesEnded: 3, matchesFinished: 1 }));
		expect(await runInDurableObject(stub, (room) => room['state']?.match?.abandoned)).toBe(true);
	});

	it('counts the end of a match that runs past midnight on the day it started', async () => {
		const midnightMs = farFutureMidnight(15);
		const startDay = utcDay(midnightMs - 1);
		const endDay = utcDay(midnightMs);
		vi.setSystemTime(midnightMs - 60_000);
		const roomCode = await createRoom();
		const stub = env.GAME_ROOM.getByName(roomCode);
		const host = await joinRoom(roomCode, 'Ana', { team: 'A' });
		openSockets.push(host);
		await addBots(host);
		await run(host, { type: 'lobby.settings', patch: { rounds: 2, showdown: false } });
		await run(host, { type: 'match.start' });
		await vi.waitFor(async () => expect(await storedDay(startDay)).toMatchObject({ matchesStarted: 1, matchesEnded: 0 }));

		vi.setSystemTime(midnightMs + 1_000);
		let view = await host.view((entry) => entry.phase === 'word-draft', 'draft');
		for (let step = 0; step < 12 && view.phase !== 'stats'; step += 1) {
			const phase = view.phase;
			vi.setSystemTime(Math.max(view.phaseDeadlineAtMs ?? 0, Date.now()) + 1);
			expect(await runDurableObjectAlarm(stub)).toBe(true);
			view = await host.view((entry) => entry.phase !== phase, `after ${phase}`);
		}
		expect(view.phase).toBe('stats');
		expect(utcDay(Date.now())).toBe(endDay);

		await vi.waitFor(async () =>
			expect(await storedDay(startDay)).toMatchObject({ matchesStarted: 1, matchesEnded: 1, matchesFinished: 1 }),
		);
		expect((await storedDay(endDay)) ?? NO_USAGE).toMatchObject({ matchesStarted: 0, matchesEnded: 0, matchesFinished: 0 });
		expect(((await storedDay(endDay)) ?? NO_USAGE).doRequests).toBeGreaterThan(0);
	});

	it('counts a match still open when the room is deleted after midnight as ended on the day it started', async () => {
		const midnightMs = farFutureMidnight(16);
		const startDay = utcDay(midnightMs - 1);
		const endDay = utcDay(midnightMs);
		vi.setSystemTime(midnightMs - 60_000);
		const roomCode = await createRoom();
		const stub = env.GAME_ROOM.getByName(roomCode);
		const host = await joinRoom(roomCode, 'Ana');
		openSockets.push(host);
		await addBots(host);
		await run(host, { type: 'match.start' });
		await vi.waitFor(async () => expect(await storedDay(startDay)).toMatchObject({ matchesStarted: 1, matchesEnded: 0 }));

		vi.setSystemTime(midnightMs + 1_000);
		await runInDurableObject(stub, (room) => room['destroy']());

		await vi.waitFor(async () =>
			expect(await storedDay(startDay)).toMatchObject({ matchesStarted: 1, matchesEnded: 1, matchesFinished: 0 }),
		);
		const deletedOn = (await storedDay(endDay)) ?? NO_USAGE;
		expect(deletedOn).toMatchObject({ matchesStarted: 0, matchesEnded: 0, matchesFinished: 0 });
		expect(deletedOn.rowsWritten).toBeGreaterThan(0);
	});

	it('counts a match still open when the room is deleted as ended, not finished', async () => {
		const nowMs = farFutureMidnight(14);
		const day = utcDay(nowMs);
		vi.setSystemTime(nowMs);
		const roomCode = await createRoom();
		const stub = env.GAME_ROOM.getByName(roomCode);
		const host = await joinRoom(roomCode, 'Ana');
		openSockets.push(host);
		await addBots(host);
		await run(host, { type: 'match.start' });
		await vi.waitFor(async () => expect(await storedDay(day)).toMatchObject({ matchesStarted: 1, matchesEnded: 0 }));

		await runInDurableObject(stub, (room) => room['destroy']());

		await vi.waitFor(async () => expect(await storedDay(day)).toMatchObject({ matchesStarted: 1, matchesEnded: 1, matchesFinished: 0 }));
	});
});
