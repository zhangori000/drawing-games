import {
	createDrawingState,
	drawingReducer,
	forgetHistory,
	isStrokeAction,
	retiredStrokeIds,
	type DrawingAction,
	type DrawingDocument,
	type DrawingState,
} from '@drawing-games/drawing-model';
import type { TeamRoundState } from '@drawing-games/game-core';
import {
	MAX_DRAWING_OPERATIONS_PER_BATCH,
	type CanvasOpsPayload,
	type CanvasSnapshotPayload,
	type ClientCommand,
} from '@drawing-games/protocol';
import { env, evictDurableObject, runInDurableObject } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CANVAS_LIMITS, COMMAND_RATE_LIMITS } from '../src/room/constants';
import type { GameRoom } from '../src/room/game-room';
import { closeAll, createRoom, joinRoom, randomCommandId, resumeRoom, run, type Envelope, type RoomSocket } from './room/harness';
import { ROWS_WRITTEN_BY_STATEMENT as ROWS } from './room/rows-written';

type RoomStub = ReturnType<typeof env.GAME_ROOM.getByName>;
type Eviction = 'hibernate' | 'close';

interface Batch {
	readonly commandId: string;
	readonly clientSeq: number;
	readonly operations: readonly DrawingAction[];
	readonly command: ClientCommand;
}

interface RoomWrites {
	readonly stateKeys: readonly string[];
	readonly canvasIds: readonly string[];
	readonly retiredIds: readonly string[];
	readonly commandIds: readonly string[];
	readonly rowsWritten: number;
}

interface StoredCanvas {
	readonly document: DrawingDocument;
	readonly retired: readonly string[];
}

interface DrawingRoom {
	readonly roomCode: string;
	readonly stub: RoomStub;
	readonly canvasId: string;
	readonly drawer: RoomSocket;
	readonly teammate: RoomSocket;
	readonly opponents: readonly RoomSocket[];
}

interface RestartedRoom {
	readonly room: DrawingRoom;
	readonly drawer: RoomSocket;
	readonly teammate: RoomSocket;
	readonly writes: () => Promise<RoomWrites>;
}

const EVICTIONS: readonly Eviction[] = ['hibernate', 'close'];
const NO_WRITES: RoomWrites = { stateKeys: [], canvasIds: [], retiredIds: [], commandIds: [], rowsWritten: 0 };
const EMPTY_DOCUMENT: DrawingDocument = { strokesById: {}, strokeOrder: [] };
const STYLE = { color: '#112233', width: 0.02, opacity: 1 } as const;
const SCRIPT_SEEDS = [1, 2, 3, 4, 5] as const;
const SCRIPT_BATCHES = 14;
const SCRIPT_SPLITS = [0, 5, 10, 13] as const;

const openSockets: RoomSocket[] = [];
let lastClientSeq = 10_000;

function track(client: RoomSocket): RoomSocket {
	openSockets.push(client);
	return client;
}

function begin(strokeId: string, x = 0.2): DrawingAction {
	return { type: 'stroke.begin', strokeId, point: { x, y: 0.2 }, style: STYLE };
}

function append(strokeId: string, startPointIndex: number): DrawingAction {
	return { type: 'stroke.append', strokeId, startPointIndex, points: [{ x: 0.5, y: (startPointIndex % 10) / 10 }] };
}

function end(strokeId: string, pointCount: number): DrawingAction {
	return { type: 'stroke.end', strokeId, pointCount };
}

function erase(strokeId: string): DrawingAction {
	return { type: 'stroke.delete', strokeId };
}

function stroke(strokeId: string): DrawingAction[] {
	return [begin(strokeId), append(strokeId, 1), end(strokeId, 2)];
}

function batch(operations: readonly DrawingAction[]): Batch {
	lastClientSeq += 1;
	return {
		commandId: randomCommandId(),
		clientSeq: lastClientSeq,
		operations,
		command: { type: 'drawing.batch', operations: [...operations] },
	};
}

function outcome(client: RoomSocket, commandId: string): Promise<Envelope> {
	return client.next(
		(e) => (e.event.type === 'command.ack' || e.event.type === 'protocol.error') && e.event.commandId === commandId,
		`outcome ${commandId}`,
	);
}

function settled(envelope: Envelope): string {
	if (envelope.event.type === 'command.ack') return envelope.event.status;
	if (envelope.event.type === 'protocol.error') return envelope.event.code;
	return envelope.event.type;
}

function sendBatch(client: RoomSocket, sent: Batch): Promise<Envelope> {
	client.send(sent.command, { commandId: sent.commandId, clientSeq: sent.clientSeq });
	return outcome(client, sent.commandId);
}

async function sendInOrder(client: RoomSocket, batches: readonly Batch[]): Promise<string[]> {
	const outcomes: string[] = [];
	for (const sent of batches) outcomes.push(settled(await sendBatch(client, sent)));
	return outcomes;
}

async function flood(client: RoomSocket, batches: readonly Batch[]): Promise<string[]> {
	for (const sent of batches) client.send(sent.command, { commandId: sent.commandId, clientSeq: sent.clientSeq });
	const outcomes = await Promise.all(batches.map((sent) => outcome(client, sent.commandId)));
	return outcomes.map(settled);
}

async function currentSeq(client: RoomSocket): Promise<number> {
	return (await client.ack(client.send({ type: 'rematch.vote', mode: 'decline' }))).roomSeq;
}

function rowsWrittenSoFar(room: GameRoom): number {
	return room['usage'].pending().reduce((sum, { counts }) => sum + counts.rowsWritten, 0);
}

async function watchWrites(stub: RoomStub): Promise<() => Promise<RoomWrites>> {
	const before = await runInDurableObject(stub, (room, state) => {
		const sql = state.storage.sql;
		sql.exec(`UPDATE kv SET value = ' ' || value WHERE key LIKE 'state.%'`);
		sql.exec('UPDATE canvases SET updated_at = -1');
		sql.exec(`UPDATE canvas_retired_strokes SET stroke_ids = ' ' || stroke_ids`);
		const retiredIds = sql
			.exec<{ canvas_id: string }>('SELECT canvas_id FROM canvas_retired_strokes')
			.toArray()
			.map((row) => row.canvas_id);
		const commandIds = sql
			.exec<{ command_id: string }>('SELECT command_id FROM commands')
			.toArray()
			.map((row) => row.command_id);
		return { retiredIds, commandIds, rowsWritten: rowsWrittenSoFar(room) };
	});
	const commandIdsBefore = new Set(before.commandIds);
	return () =>
		runInDurableObject(stub, (room, state) => {
			const sql = state.storage.sql;
			const retired = sql
				.exec<{ canvas_id: string; stroke_ids: string }>('SELECT canvas_id, stroke_ids FROM canvas_retired_strokes')
				.toArray();
			const stillStored = new Set(retired.map((row) => row.canvas_id));
			return {
				stateKeys: sql
					.exec<{ key: string }>(`SELECT key FROM kv WHERE key LIKE 'state.%' AND substr(value, 1, 1) <> ' ' ORDER BY key`)
					.toArray()
					.map((row) => row.key),
				canvasIds: sql
					.exec<{ canvas_id: string }>('SELECT canvas_id FROM canvases WHERE updated_at <> -1 ORDER BY canvas_id')
					.toArray()
					.map((row) => row.canvas_id),
				retiredIds: [
					...retired.filter((row) => !row.stroke_ids.startsWith(' ')).map((row) => row.canvas_id),
					...before.retiredIds.filter((canvasId) => !stillStored.has(canvasId)),
				].sort(),
				commandIds: sql
					.exec<{ command_id: string }>('SELECT command_id FROM commands ORDER BY rowid')
					.toArray()
					.map((row) => row.command_id)
					.filter((commandId) => !commandIdsBefore.has(commandId)),
				rowsWritten: rowsWrittenSoFar(room) - before.rowsWritten,
			};
		});
}

function storedCanvas(stub: RoomStub, canvasId: string): Promise<StoredCanvas | null> {
	return runInDurableObject(stub, (_room, state) => {
		const sql = state.storage.sql;
		const row = sql.exec<{ document: string }>('SELECT document FROM canvases WHERE canvas_id = ?', canvasId).toArray()[0];
		if (row === undefined) return null;
		const retired = sql
			.exec<{ stroke_ids: string }>('SELECT stroke_ids FROM canvas_retired_strokes WHERE canvas_id = ?', canvasId)
			.toArray()[0];
		return {
			document: JSON.parse(row.document) as DrawingDocument,
			retired: retired === undefined ? [] : (JSON.parse(retired.stroke_ids) as string[]),
		};
	});
}

function storedTeamRound(stub: RoomStub): Promise<TeamRoundState> {
	return runInDurableObject(stub, (_room, state) => {
		const row = state.storage.sql.exec<{ value: string }>(`SELECT value FROM kv WHERE key = 'state.match'`).one();
		const match = JSON.parse(row.value) as { round: { teams: { A: TeamRoundState } } };
		return match.round.teams.A;
	});
}

function liveTeamRound(stub: RoomStub): Promise<TeamRoundState> {
	return runInDurableObject(stub, (room) => {
		const teamRound = room['state']?.match?.round?.teams.A;
		if (teamRound === undefined) throw new Error('the room should be in a round');
		return teamRound;
	});
}

function liveCanvas(stub: RoomStub, canvasId: string): Promise<DrawingState> {
	return runInDurableObject(stub, (room) => {
		const canvas = room['canvases'].get(canvasId);
		if (canvas === null) throw new Error(`canvas ${canvasId} should exist`);
		return canvas.drawing;
	});
}

async function startDrawingRoom(): Promise<DrawingRoom> {
	const roomCode = await createRoom();
	const ana = track(await joinRoom(roomCode, 'Ana', { team: 'A' }));
	const ben = track(await joinRoom(roomCode, 'Ben', { team: 'A' }));
	const cy = track(await joinRoom(roomCode, 'Cy', { team: 'B' }));
	const dee = track(await joinRoom(roomCode, 'Dee', { team: 'B' }));
	const players = [ana, ben, cy, dee];
	await run(ana, { type: 'lobby.settings', patch: { sharedWord: false } });
	for (const guest of [ben, cy, dee]) await run(guest, { type: 'lobby.ready', ready: true });
	await run(ana, { type: 'match.start' });

	const drafts = await Promise.all(players.map((client) => client.view((view) => view.phase === 'word-draft', 'draft')));
	for (const [index, view] of drafts.entries()) {
		const mine = view.round?.mine;
		if (mine?.amDrawer === true)
			await run(players[index] as RoomSocket, { type: 'draft.select', optionId: mine.options?.[0]?.wordId ?? '' });
	}
	const views = await Promise.all(players.map((client) => client.view((view) => view.phase === 'drawing', 'drawing')));
	await Promise.all(players.map((client) => client.barrier()));
	for (const client of players) client.clearInbox();

	const drawerIndex = views.findIndex((view, index) => index < 2 && view.round?.mine?.amDrawer === true);
	const canvasId = views[drawerIndex]?.round?.mine?.canvasId;
	if (drawerIndex === -1 || canvasId === undefined) throw new Error('team A should have a drawer with a canvas');
	return {
		roomCode,
		stub: env.GAME_ROOM.getByName(roomCode),
		canvasId,
		drawer: players[drawerIndex] as RoomSocket,
		teammate: players[1 - drawerIndex] as RoomSocket,
		opponents: [cy, dee],
	};
}

async function evict(stub: RoomStub, eviction: Eviction): Promise<void> {
	await runInDurableObject(stub, (room) => room['previews'].clear());
	await evictDurableObject(stub, { webSockets: eviction });
}

async function evictAndReconnect(room: DrawingRoom, client: RoomSocket, eviction: Eviction): Promise<RoomSocket> {
	await evict(room.stub, eviction);
	if (eviction === 'hibernate') return client;
	await client.closed;
	return track(await resumeRoom(room.roomCode, client.resumeToken ?? ''));
}

async function restartAfter(eviction: Eviction, before: readonly Batch[]): Promise<RestartedRoom> {
	const room = await startDrawingRoom();
	expect(await sendInOrder(room.drawer, before)).toEqual(before.map(() => 'applied'));
	const drawer = await evictAndReconnect(room, room.drawer, eviction);
	const teammate = eviction === 'close' ? track(await resumeRoom(room.roomCode, room.teammate.resumeToken ?? '')) : room.teammate;
	await drawer.barrier();
	await teammate.barrier();
	drawer.clearInbox();
	teammate.clearInbox();
	return { room, drawer, teammate, writes: await watchWrites(room.stub) };
}

function isAppliedAck(commandId: string): (envelope: Envelope) => boolean {
	return (e) => e.event.type === 'command.ack' && e.event.commandId === commandId && e.event.status === 'applied';
}

function isCanvasSnapshot(canvasId: string): (envelope: Envelope) => boolean {
	return (e) =>
		e.event.type === 'domain.event' &&
		e.event.name === 'canvas.snapshot' &&
		(e.event.payload as { readonly canvasId?: unknown }).canvasId === canvasId;
}

function isCanvasSnapshotOf(canvasId: string, strokeOrder: readonly string[]): (envelope: Envelope) => boolean {
	return (e) =>
		isCanvasSnapshot(canvasId)(e) &&
		e.event.type === 'domain.event' &&
		JSON.stringify((e.event.payload as unknown as CanvasSnapshotPayload).document.strokeOrder) === JSON.stringify(strokeOrder);
}

function isHistoryReset(canvasId: string): (envelope: Envelope) => boolean {
	return (e) =>
		e.event.type === 'domain.event' &&
		e.event.name === 'canvas.history.reset' &&
		(e.event.payload as { readonly canvasId?: unknown }).canvasId === canvasId;
}

async function waitForResetAndResync(client: RoomSocket, canvasId: string, strokeOrder: readonly string[], fromIndex = 0): Promise<number> {
	const snapshotAt = await waitUntilReceived(client, isCanvasSnapshotOf(canvasId, strokeOrder), 'the resync', fromIndex);
	expect(snapshotAt).toBeGreaterThan(fromIndex);
	expect(client.indexOf(isHistoryReset(canvasId), fromIndex)).toBe(snapshotAt - 1);
	return snapshotAt;
}

async function sendAndWaitForResync(client: RoomSocket, sent: Batch, canvasId: string, strokeOrder: readonly string[]): Promise<number> {
	client.send(sent.command, { commandId: sent.commandId, clientSeq: sent.clientSeq });
	const ackAt = await waitUntilReceived(client, isAppliedAck(sent.commandId), 'the applied ack');
	return waitForResetAndResync(client, canvasId, strokeOrder, ackAt);
}

function deletes(strokeId: string): (payload: CanvasOpsPayload) => boolean {
	return (payload) => payload.ops.some((op) => op.type === 'stroke.delete' && op.strokeId === strokeId);
}

function mentions(strokeId: string): (payload: CanvasOpsPayload) => boolean {
	return (payload) => payload.ops.some((op) => 'strokeId' in op && op.strokeId === strokeId);
}

function isCanvasOps(canvasId: string, predicate: (payload: CanvasOpsPayload) => boolean): (envelope: Envelope) => boolean {
	return (e) => {
		if (e.event.type !== 'domain.event' || e.event.name !== 'canvas.ops') return false;
		const payload = e.event.payload as unknown as CanvasOpsPayload;
		return payload.canvasId === canvasId && predicate(payload);
	};
}

function isCancelOf(canvasId: string, strokeId: string): (envelope: Envelope) => boolean {
	return isCanvasOps(canvasId, (payload) => {
		const [only, ...rest] = payload.ops;
		return rest.length === 0 && only?.type === 'stroke.delete' && only.strokeId === strokeId;
	});
}

async function waitUntilReceived(
	client: RoomSocket,
	predicate: (envelope: Envelope) => boolean,
	label: string,
	fromIndex = 0,
): Promise<number> {
	for (let waitedMs = 0; waitedMs < 4_000; waitedMs += 20) {
		const index = client.indexOf(predicate, fromIndex);
		if (index !== -1) return index;
		await new Promise((resolve) => setTimeout(resolve, 20));
	}
	throw new Error(`Timed out waiting for ${label}`);
}

async function expectOnlyTheAuthorResynced(
	{ room, drawer, teammate, writes }: RestartedRoom,
	sent: Batch,
	strokeOrder: readonly string[],
): Promise<void> {
	drawer.send(sent.command, { commandId: sent.commandId, clientSeq: sent.clientSeq });
	const snapshotAt = await waitUntilReceived(drawer, isCanvasSnapshot(room.canvasId), 'the canvas.snapshot after the ack');
	const ackAt = drawer.indexOf(isAppliedAck(sent.commandId));
	expect(ackAt).toBeGreaterThanOrEqual(0);
	expect(drawer.indexOf(isHistoryReset(room.canvasId))).toBe(snapshotAt - 1);
	expect(ackAt).toBeLessThan(snapshotAt - 1);
	expect((await drawer.domain('canvas.snapshot', (payload) => payload.canvasId === room.canvasId)).document.strokeOrder).toEqual(
		strokeOrder,
	);
	expect(await writes()).toEqual({
		stateKeys: [],
		canvasIds: [],
		retiredIds: [],
		commandIds: [sent.commandId],
		rowsWritten: ROWS.commandInsert,
	});
	await teammate.barrier();
	expect({
		ops: teammate.hasDomain('canvas.ops'),
		snapshot: teammate.hasDomain('canvas.snapshot'),
		reset: teammate.hasDomain('canvas.history.reset'),
	}).toEqual({ ops: false, snapshot: false, reset: false });
}

async function roomWithAFullCanvas(): Promise<DrawingRoom> {
	const room = await startDrawingRoom();
	const tapsPerBatch = MAX_DRAWING_OPERATIONS_PER_BATCH / 2;
	const fill = Array.from({ length: CANVAS_LIMITS.maxStrokes / tapsPerBatch }, (_, batchIndex) =>
		batch(
			Array.from({ length: tapsPerBatch }, (_, index) => `t${batchIndex * tapsPerBatch + index}`).flatMap((strokeId) => [
				begin(strokeId),
				end(strokeId, 1),
			]),
		),
	);
	expect(await sendInOrder(room.drawer, fill)).toEqual(fill.map(() => 'applied'));
	await room.drawer.barrier();
	await room.teammate.barrier();
	room.drawer.clearInbox();
	room.teammate.clearInbox();
	return room;
}

function seededRandom(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let mixed = state;
		mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
		mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
		return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
	};
}

function nextClientOp(client: DrawingState, random: () => number, freshStrokeId: () => string): DrawingAction {
	const point = () => ({ x: Math.round(random() * 1_000) / 1_000, y: Math.round(random() * 1_000) / 1_000 });
	const roll = random();
	const open = client.inProgressOrder[0];
	if (open !== undefined) {
		const points = client.inProgressById[open]?.points.length ?? 0;
		if (roll < 0.55) return { type: 'stroke.append', strokeId: open, startPointIndex: points, points: [point(), point()] };
		if (roll < 0.9) return end(open, points);
		return erase(open);
	}
	const finished = client.document.strokeOrder;
	if (roll < 0.5) return { type: 'stroke.begin', strokeId: freshStrokeId(), point: point(), style: STYLE };
	if (roll < 0.65 && finished.length > 0) return erase(finished[Math.floor(random() * finished.length)] as string);
	if (roll < 0.75) return { type: 'drawing.clear' };
	if (roll < 0.9) return { type: 'drawing.undo' };
	return { type: 'drawing.redo' };
}

function refusesUndoOrRedo(state: DrawingState, op: DrawingAction): boolean {
	return (op.type === 'drawing.undo' || op.type === 'drawing.redo') && drawingReducer(state, op) === state;
}

function drawingScript(seed: number): { readonly batches: Batch[]; readonly client: DrawingState } {
	const random = seededRandom(seed);
	let client = createDrawingState();
	let strokeNumber = 0;
	const batches: Batch[] = [];
	while (batches.length < SCRIPT_BATCHES) {
		const operations: DrawingAction[] = [];
		const size = 1 + Math.floor(random() * 3);
		let resyncsTheAuthor = false;
		while (operations.length < size) {
			const op = nextClientOp(client, random, () => `s${seed}-${(strokeNumber += 1)}`);
			operations.push(op);
			if (refusesUndoOrRedo(client, op)) {
				resyncsTheAuthor = true;
				client = forgetHistory(client);
			} else {
				client = drawingReducer(client, op);
			}
		}
		if (resyncsTheAuthor) client = forgetHistory(client);
		batches.push(batch(operations));
	}
	return { batches, client };
}

function replayOutcome(sent: Batch): string {
	return sent.operations.every(isStrokeAction) ? 'applied' : 'duplicate';
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
});

afterEach(() => {
	closeAll(...openSockets.splice(0));
	vi.useRealTimers();
});

describe('room writes while drawing', { timeout: 30_000 }, () => {
	it('writes nothing for batches that only begin or extend a stroke, and still fans them out', async () => {
		const { stub, canvasId, drawer, teammate } = await startDrawingRoom();
		const seq = await currentSeq(drawer);
		const writes = await watchWrites(stub);

		const acks = [await sendBatch(drawer, batch([begin('s1')])), await sendBatch(drawer, batch([append('s1', 1)]))];

		expect(acks.map((e) => [settled(e), e.roomSeq])).toEqual([
			['applied', seq],
			['applied', seq],
		]);
		expect(await writes()).toEqual(NO_WRITES);
		expect(await teammate.domain('canvas.ops', (payload) => payload.ops.some((op) => op.type === 'stroke.append'))).toMatchObject({
			canvasId,
		});
		const live = await liveTeamRound(stub);
		expect(live.inkLength).toBeGreaterThan(0);
		expect(live.inkTail).toMatchObject({ strokeId: 's1', pointCount: 2 });
		expect(live.firstStrokeAtMs).not.toBeNull();
	});

	it('writes only the match and the canvas for a batch that finishes a stroke', async () => {
		const { stub, canvasId, drawer } = await startDrawingRoom();
		expect(await sendInOrder(drawer, [batch([begin('s1'), append('s1', 1)])])).toEqual(['applied']);
		const seq = await currentSeq(drawer);
		const writes = await watchWrites(stub);

		const ended = await sendBatch(drawer, batch([end('s1', 2), begin('s2')]));

		expect([settled(ended), ended.roomSeq]).toEqual(['applied', seq]);
		expect(await writes()).toEqual({
			stateKeys: ['state.match'],
			canvasIds: [canvasId],
			retiredIds: [],
			commandIds: [],
			rowsWritten: ROWS.kvUpsertOfStoredKey + ROWS.canvasUpsertOfStoredCanvas,
		});
		expect((await storedTeamRound(stub)).strokeCount).toBe(1);
		expect((await storedCanvas(stub, canvasId))?.document.strokeOrder).toEqual(['s1']);
	});

	it('logs erase, undo, redo, cancel and clear and writes only the canvas rows they change, without rewriting room state', async () => {
		const { stub, canvasId, drawer } = await startDrawingRoom();
		expect(await sendInOrder(drawer, [batch(stroke('s1'))])).toEqual(['applied']);
		const steps: readonly {
			readonly label: string;
			readonly setup: readonly DrawingAction[];
			readonly ops: readonly DrawingAction[];
			readonly documentWritten: boolean;
			readonly retiredWritten: boolean;
			readonly canvasRows: number;
			readonly strokeOrder: readonly string[];
			readonly retired: readonly string[];
		}[] = [
			{
				label: 'erase',
				setup: [],
				ops: [erase('s1')],
				documentWritten: true,
				retiredWritten: true,
				canvasRows: ROWS.canvasUpsertOfStoredCanvas + ROWS.retiredIdsUpsert,
				strokeOrder: [],
				retired: ['s1'],
			},
			{
				label: 'undo the erase',
				setup: [],
				ops: [{ type: 'drawing.undo' }],
				documentWritten: true,
				retiredWritten: false,
				canvasRows: ROWS.canvasUpsertOfStoredCanvas,
				strokeOrder: ['s1'],
				retired: ['s1'],
			},
			{
				label: 'cancel',
				setup: [begin('c1'), append('c1', 1)],
				ops: [erase('c1')],
				documentWritten: false,
				retiredWritten: true,
				canvasRows: ROWS.retiredIdsUpsert,
				strokeOrder: ['s1'],
				retired: ['c1'],
			},
			{
				label: 'clear',
				setup: [],
				ops: [{ type: 'drawing.clear' }],
				documentWritten: true,
				retiredWritten: true,
				canvasRows: ROWS.canvasUpsertOfStoredCanvas + ROWS.retiredIdsUpsert,
				strokeOrder: [],
				retired: ['s1', 'c1'],
			},
			{
				label: 'undo the clear',
				setup: [],
				ops: [{ type: 'drawing.undo' }],
				documentWritten: true,
				retiredWritten: false,
				canvasRows: ROWS.canvasUpsertOfStoredCanvas,
				strokeOrder: ['s1'],
				retired: ['s1', 'c1'],
			},
			{
				label: 'undo the end',
				setup: [],
				ops: [{ type: 'drawing.undo' }],
				documentWritten: true,
				retiredWritten: true,
				canvasRows: ROWS.canvasUpsertOfStoredCanvas + ROWS.retiredIdsUpsert,
				strokeOrder: [],
				retired: ['s1', 'c1'],
			},
			{
				label: 'redo the end',
				setup: [],
				ops: [{ type: 'drawing.redo' }],
				documentWritten: true,
				retiredWritten: false,
				canvasRows: ROWS.canvasUpsertOfStoredCanvas,
				strokeOrder: ['s1'],
				retired: ['s1', 'c1'],
			},
		];
		for (const step of steps) {
			if (step.setup.length > 0) expect(await sendInOrder(drawer, [batch(step.setup)])).toEqual(['applied']);
			const writes = await watchWrites(stub);
			const sent = batch(step.ops);
			expect(await sendInOrder(drawer, [sent]), step.label).toEqual(['applied']);
			expect(await writes(), step.label).toEqual({
				stateKeys: [],
				canvasIds: step.documentWritten ? [canvasId] : [],
				retiredIds: step.retiredWritten ? [canvasId] : [],
				commandIds: [sent.commandId],
				rowsWritten: ROWS.commandInsert + step.canvasRows,
			});
			const stored = await storedCanvas(stub, canvasId);
			expect({ strokeOrder: stored?.document.strokeOrder, retired: stored?.retired }, step.label).toEqual({
				strokeOrder: step.strokeOrder,
				retired: step.retired,
			});
		}
	});

	it('still writes the core, the match and the log for a guess', async () => {
		const { stub, teammate } = await startDrawingRoom();
		const writes = await watchWrites(stub);

		const guessId = teammate.send({ type: 'guess.submit', text: 'zzzz' });

		expect(settled(await outcome(teammate, guessId))).toBe('applied');
		expect(await writes()).toEqual({
			stateKeys: ['state.core', 'state.match'],
			canvasIds: [],
			retiredIds: [],
			commandIds: [guessId],
			rowsWritten: 2 * ROWS.kvUpsertOfStoredKey + ROWS.commandInsert,
		});
	});

	it('answers a stroke batch resent in the same lifetime from memory, writing nothing and charging no budget', async () => {
		const { stub, drawer } = await startDrawingRoom();
		const sent = batch(stroke('s1'));
		const applied = await sendBatch(drawer, sent);
		expect(settled(applied)).toBe('applied');
		const writes = await watchWrites(stub);

		const resends = COMMAND_RATE_LIMITS.drawing.capacity + 10;
		for (let index = 0; index < resends; index += 1) drawer.send(sent.command, { commandId: sent.commandId, clientSeq: sent.clientSeq });
		const outcomes: Envelope[] = [];
		for (let index = 0; index < resends; index += 1) outcomes.push(await outcome(drawer, sent.commandId));

		expect(new Set(outcomes.map((e) => `${settled(e)}@${e.roomSeq}`))).toEqual(new Set([`duplicate@${applied.roomSeq}`]));
		expect(await writes()).toEqual(NO_WRITES);
		expect(await sendInOrder(drawer, [batch(stroke('s2'))])).toEqual(['applied']);
	});

	it('applies a flood of batches of one stroke in order, so none of them names a stroke the canvas never knew', async () => {
		const { stub, canvasId, drawer, teammate } = await startDrawingRoom();
		const batches = [
			batch([begin('long')]),
			...Array.from({ length: 219 }, (_, index) => batch([append('long', index + 1)])),
			batch([end('long', 220)]),
		];

		expect(await flood(drawer, batches)).toEqual(batches.map(() => 'applied'));

		expect((await storedCanvas(stub, canvasId))?.document.strokesById.long?.points).toHaveLength(220);
		await drawer.barrier();
		await teammate.barrier();
		expect([drawer.hasDomain('canvas.ops', deletes('long')), teammate.hasDomain('canvas.ops', deletes('long'))]).toEqual([false, false]);
	});

	it('sends nothing more about a stroke the full canvas refused when the rest of its drag arrives', async () => {
		const { stub, canvasId, drawer, teammate } = await roomWithAFullCanvas();

		const drag = [batch([begin('over')]), batch([append('over', 1)]), batch([append('over', 2)]), batch([end('over', 3)])];
		expect(await sendInOrder(drawer, drag)).toEqual(drag.map(() => 'applied'));
		await drawer.barrier();
		await teammate.barrier();

		const resetAt = drawer.indexOf(isHistoryReset(canvasId));
		expect({
			drawerSnapshots: drawer.count(isCanvasSnapshot(canvasId)),
			drawerResetRightBefore: resetAt >= 0 && resetAt === drawer.indexOf(isCanvasSnapshot(canvasId)) - 1,
			drawerOpsAboutOver: drawer.count(isCanvasOps(canvasId, mentions('over'))),
			drawerCorrection: drawer.has(isCancelOf(canvasId, 'over')),
			teammateOpsAboutOver: teammate.count(isCanvasOps(canvasId, mentions('over'))),
			teammateResets: teammate.count(isHistoryReset(canvasId)),
		}).toEqual({
			drawerSnapshots: 1,
			drawerResetRightBefore: true,
			drawerOpsAboutOver: 1,
			drawerCorrection: true,
			teammateOpsAboutOver: 0,
			teammateResets: 0,
		});
		expect((await liveCanvas(stub, canvasId)).document.strokeOrder).toHaveLength(CANVAS_LIMITS.maxStrokes);
	});
});

describe('undo next to a stroke the full canvas refused', { timeout: 30_000 }, () => {
	const undo: DrawingAction = { type: 'drawing.undo' };

	it.each([
		{ name: 'an undo sent right after the refused stroke', first: [begin('over'), end('over', 1)], erased: [] as string[] },
		{
			name: 'an undo sent right after the refused stroke and an erase',
			first: [begin('over'), end('over', 1), erase('t5')],
			erased: ['t5'],
		},
	])('refuses $name and resyncs the drawer again, so it never undoes an older stroke', async ({ first, erased }) => {
		const { stub, canvasId, drawer, teammate } = await roomWithAFullCanvas();
		const kept = (await liveCanvas(stub, canvasId)).document.strokeOrder.filter((strokeId) => !erased.includes(strokeId));

		expect(await flood(drawer, [batch(first), batch([undo])])).toEqual(['applied', 'applied']);
		const firstResyncAt = await waitForResetAndResync(drawer, canvasId, kept);
		await waitForResetAndResync(drawer, canvasId, kept, firstResyncAt + 1);
		await teammate.barrier();

		expect(teammate.hasDomain('canvas.ops', (payload) => payload.ops.some((op) => op.type === 'drawing.undo'))).toBe(false);
		expect((await liveCanvas(stub, canvasId)).document.strokeOrder).toEqual(kept);
	});

	it('refuses an undo in the same batch as the refused stroke', async () => {
		const { stub, canvasId, drawer, teammate } = await roomWithAFullCanvas();
		const before = (await liveCanvas(stub, canvasId)).document.strokeOrder;

		expect(await sendInOrder(drawer, [batch([begin('over'), end('over', 1), undo])])).toEqual(['applied']);
		await waitForResetAndResync(drawer, canvasId, before);
		await teammate.barrier();

		expect(teammate.hasDomain('canvas.ops', (payload) => payload.ops.some((op) => op.type === 'drawing.undo'))).toBe(false);
		expect((await liveCanvas(stub, canvasId)).document.strokeOrder).toEqual(before);
	});
});

describe.each(EVICTIONS)('room writes across a %s eviction', (eviction) => {
	describe('resends', { timeout: 30_000 }, () => {
		it('applies a resent finished-stroke batch without touching the canvas, and counts the stroke again', async () => {
			const room = await startDrawingRoom();
			const sent = batch(stroke('s1'));
			expect(await sendInOrder(room.drawer, [sent])).toEqual(['applied']);
			const stored = await storedCanvas(room.stub, room.canvasId);
			expect((await storedTeamRound(room.stub)).strokeCount).toBe(1);

			const drawer = await evictAndReconnect(room, room.drawer, eviction);
			const writes = await watchWrites(room.stub);
			expect(await sendInOrder(drawer, [sent])).toEqual(['applied']);

			expect(await writes()).toEqual({
				stateKeys: ['state.match'],
				canvasIds: [],
				retiredIds: [],
				commandIds: [],
				rowsWritten: ROWS.kvUpsertOfStoredKey,
			});
			expect(await storedCanvas(room.stub, room.canvasId)).toEqual(stored);
			expect((await storedTeamRound(room.stub)).strokeCount).toBe(2);
		});

		it('keeps s2 and not s1 when [s1][clear][s2] is resent', async () => {
			const room = await startDrawingRoom();
			const batches = [batch(stroke('s1')), batch([{ type: 'drawing.clear' }]), batch(stroke('s2'))];
			expect(await sendInOrder(room.drawer, batches)).toEqual(['applied', 'applied', 'applied']);

			const drawer = await evictAndReconnect(room, room.drawer, eviction);
			expect(await sendInOrder(drawer, batches)).toEqual(['applied', 'duplicate', 'applied']);

			expect(await storedCanvas(room.stub, room.canvasId)).toMatchObject({ document: { strokeOrder: ['s2'] }, retired: ['s1'] });
			expect((await liveCanvas(room.stub, room.canvasId)).document.strokeOrder).toEqual(['s2']);
		});

		it('keeps the canvas empty when [s2][clear] is resent', async () => {
			const room = await startDrawingRoom();
			const batches = [batch(stroke('s2')), batch([{ type: 'drawing.clear' }])];
			expect(await sendInOrder(room.drawer, batches)).toEqual(['applied', 'applied']);

			const drawer = await evictAndReconnect(room, room.drawer, eviction);
			expect(await sendInOrder(drawer, batches)).toEqual(['applied', 'duplicate']);

			expect(await storedCanvas(room.stub, room.canvasId)).toEqual({ document: EMPTY_DOCUMENT, retired: ['s2'] });
			expect((await liveCanvas(room.stub, room.canvasId)).document).toEqual(EMPTY_DOCUMENT);
		});

		it('rebuilds a lost stroke when its begin batch is resent', async () => {
			const room = await startDrawingRoom();
			const begun = batch([begin('x')]);
			expect(await sendInOrder(room.drawer, [begun, batch([append('x', 1)])])).toEqual(['applied', 'applied']);

			const drawer = await evictAndReconnect(room, room.drawer, eviction);
			const teammate = eviction === 'close' ? track(await resumeRoom(room.roomCode, room.teammate.resumeToken ?? '')) : room.teammate;
			expect(await sendInOrder(drawer, [begun, batch([append('x', 1)]), batch([end('x', 2)])])).toEqual(['applied', 'applied', 'applied']);

			const stored = await storedCanvas(room.stub, room.canvasId);
			expect(stored?.document.strokeOrder).toEqual(['x']);
			expect(stored?.document.strokesById.x?.points).toHaveLength(2);
			expect((await storedTeamRound(room.stub)).strokeCount).toBe(1);
			await drawer.barrier();
			await teammate.barrier();
			expect([drawer.hasDomain('canvas.ops', deletes('x')), teammate.hasDomain('canvas.ops', deletes('x'))]).toEqual([false, false]);
		});

		it('cancels a stroke lost at the restart for everyone, resets and resyncs its author at its end, and writes nothing', async () => {
			const room = await startDrawingRoom();
			expect(await sendInOrder(room.drawer, [batch([begin('y')]), batch([append('y', 1)])])).toEqual(['applied', 'applied']);
			await room.teammate.domain('canvas.ops', (payload) => payload.ops.some((op) => op.type === 'stroke.begin' && op.strokeId === 'y'));
			await room.teammate.domain('canvas.ops', (payload) => payload.ops.some((op) => op.type === 'stroke.append' && op.strokeId === 'y'));

			const drawer = await evictAndReconnect(room, room.drawer, eviction);
			const teammate = eviction === 'close' ? track(await resumeRoom(room.roomCode, room.teammate.resumeToken ?? '')) : room.teammate;
			drawer.clearInbox();
			teammate.clearInbox();
			const writes = await watchWrites(room.stub);

			expect(await sendInOrder(drawer, [batch([append('y', 2)])])).toEqual(['applied']);
			const teammateCancelAt = await waitUntilReceived(teammate, isCancelOf(room.canvasId, 'y'), 'the cancel of y for the teammate');
			if (eviction === 'hibernate') {
				const wakeSnapshotAt = teammate.indexOf(isCanvasSnapshot(room.canvasId));
				expect(wakeSnapshotAt).toBeGreaterThanOrEqual(0);
				expect(wakeSnapshotAt).toBeLessThan(teammateCancelAt);
			}
			await waitUntilReceived(drawer, isCancelOf(room.canvasId, 'y'), 'the cancel of y for the drawer');
			expect(drawer.hasDomain('canvas.history.reset')).toBe(false);
			drawer.clearInbox();
			teammate.clearInbox();

			const resyncAt = await sendAndWaitForResync(drawer, batch([end('y', 3)]), room.canvasId, []);
			await waitUntilReceived(drawer, isCancelOf(room.canvasId, 'y'), 'the second cancel of y for the drawer', resyncAt);
			await waitUntilReceived(teammate, isCancelOf(room.canvasId, 'y'), 'the second cancel of y for the teammate');
			expect([teammate.hasDomain('canvas.snapshot'), teammate.hasDomain('canvas.history.reset')]).toEqual([false, false]);

			expect(await writes()).toEqual(NO_WRITES);
			expect(await storedCanvas(room.stub, room.canvasId)).toEqual({ document: EMPTY_DOCUMENT, retired: [] });
			const live = await liveCanvas(room.stub, room.canvasId);
			expect([live.document.strokeOrder, live.inProgressOrder]).toEqual([[], []]);
			expect((await liveTeamRound(room.stub)).strokeCount).toBe(0);
			if (eviction === 'hibernate') {
				for (const opponent of room.opponents) await opponent.barrier();
				expect(room.opponents.map((opponent) => opponent.hasDomain('canvas.ops', deletes('y')))).toEqual([false, false]);
			}
		});

		it('cancels a lost stroke when a batch acked before the restart is resent after a teammate woke the room', async () => {
			const room = await startDrawingRoom();
			const appended = batch([append('y', 1)]);
			expect(await sendInOrder(room.drawer, [batch([begin('y')]), appended])).toEqual(['applied', 'applied']);

			const drawer = await evictAndReconnect(room, room.drawer, eviction);
			const teammate = eviction === 'close' ? track(await resumeRoom(room.roomCode, room.teammate.resumeToken ?? '')) : room.teammate;
			await teammate.barrier();
			await drawer.barrier();
			drawer.clearInbox();
			teammate.clearInbox();
			const writes = await watchWrites(room.stub);

			expect(await sendInOrder(drawer, [appended])).toEqual(['applied']);
			await waitUntilReceived(teammate, isCancelOf(room.canvasId, 'y'), 'the cancel of the resent append for the teammate');
			await waitUntilReceived(drawer, isCancelOf(room.canvasId, 'y'), 'the cancel of the resent append for the drawer');
			expect([drawer.hasDomain('canvas.snapshot'), teammate.hasDomain('canvas.snapshot')]).toEqual([false, false]);
			drawer.clearInbox();
			teammate.clearInbox();

			const resyncAt = await sendAndWaitForResync(drawer, batch([end('y', 2)]), room.canvasId, []);
			await waitUntilReceived(drawer, isCancelOf(room.canvasId, 'y'), 'the cancel of the end for the drawer', resyncAt);
			await waitUntilReceived(teammate, isCancelOf(room.canvasId, 'y'), 'the cancel of the end for the teammate');
			expect(teammate.hasDomain('canvas.snapshot')).toBe(false);
			expect(await writes()).toEqual(NO_WRITES);
			expect((await liveCanvas(room.stub, room.canvasId)).document.strokeOrder).toEqual([]);
		});

		it('cancels an erase of a stroke lost at the restart without a reset and writes only its log entry', async () => {
			const room = await startDrawingRoom();
			expect(await sendInOrder(room.drawer, [batch([begin('y')]), batch([append('y', 1)])])).toEqual(['applied', 'applied']);
			const drawer = await evictAndReconnect(room, room.drawer, eviction);
			const teammate = eviction === 'close' ? track(await resumeRoom(room.roomCode, room.teammate.resumeToken ?? '')) : room.teammate;
			await teammate.barrier();
			await drawer.barrier();
			drawer.clearInbox();
			teammate.clearInbox();
			const writes = await watchWrites(room.stub);

			const erased = batch([erase('y')]);
			expect(await sendInOrder(drawer, [erased])).toEqual(['applied']);
			await waitUntilReceived(teammate, isCancelOf(room.canvasId, 'y'), 'the cancel of the erase for the teammate');
			await waitUntilReceived(drawer, isCancelOf(room.canvasId, 'y'), 'the cancel of the erase for the drawer');
			expect(await writes()).toEqual({
				stateKeys: [],
				canvasIds: [],
				retiredIds: [],
				commandIds: [erased.commandId],
				rowsWritten: ROWS.commandInsert,
			});
			expect([drawer.hasDomain('canvas.history.reset'), drawer.hasDomain('canvas.snapshot')]).toEqual([false, false]);
		});

		it('resets the drawer and forgets the room history at the snapshot that drops a lost stroke finished in one batch with a new one', async () => {
			const { room, drawer, teammate, writes } = await restartAfter(eviction, [
				batch(stroke('s0')),
				batch([begin('z')]),
				batch([append('z', 1)]),
			]);

			const ended = batch([end('z', 3), ...stroke('s6')]);
			expect(await flood(drawer, [batch([append('z', 2)]), ended])).toEqual(['applied', 'applied']);
			const resyncAt = await waitForResetAndResync(drawer, room.canvasId, ['s0', 's6']);
			expect(await writes()).toEqual({
				stateKeys: ['state.match'],
				canvasIds: [room.canvasId],
				retiredIds: [],
				commandIds: [],
				rowsWritten: ROWS.kvUpsertOfStoredKey + ROWS.canvasUpsertOfStoredCanvas,
			});
			const firstCancelAt = drawer.indexOf(isCancelOf(room.canvasId, 'z'));
			expect(firstCancelAt).toBeGreaterThanOrEqual(0);
			expect(firstCancelAt).toBeLessThan(resyncAt);
			await waitUntilReceived(drawer, isCancelOf(room.canvasId, 'z'), 'the cancel of the end for the drawer', resyncAt);
			await waitUntilReceived(teammate, isCancelOf(room.canvasId, 'z'), 'the cancel of z for the teammate');

			drawer.clearInbox();
			await sendAndWaitForResync(drawer, batch([{ type: 'drawing.undo' }]), room.canvasId, ['s0', 's6']);
			await teammate.barrier();
			expect(teammate.hasDomain('canvas.ops', (payload) => payload.ops.some((op) => op.type === 'drawing.undo'))).toBe(false);
			expect((await liveCanvas(room.stub, room.canvasId)).document.strokeOrder).toEqual(['s0', 's6']);
		});

		it('leaves no stroke open after [begin x][cancel x] is resent, so undo still works', async () => {
			const room = await startDrawingRoom();
			const batches = [batch([begin('x')]), batch([erase('x')])];
			expect(await sendInOrder(room.drawer, [batch(stroke('s0')), ...batches])).toEqual(['applied', 'applied', 'applied']);
			expect((await storedCanvas(room.stub, room.canvasId))?.retired).toEqual(['x']);

			const drawer = await evictAndReconnect(room, room.drawer, eviction);
			expect(await sendInOrder(drawer, batches)).toEqual(['applied', 'duplicate']);
			expect((await liveCanvas(room.stub, room.canvasId)).inProgressOrder).toEqual([]);

			expect(await sendInOrder(drawer, [batch(stroke('s1')), batch([{ type: 'drawing.undo' }])])).toEqual(['applied', 'applied']);
			expect((await storedCanvas(room.stub, room.canvasId))?.document.strokeOrder).toEqual(['s0']);
		});

		it('acks a back-to-back resend of 40 stroke batches without rate limiting', async () => {
			const room = await startDrawingRoom();
			const batches = [batch([begin('long')]), ...Array.from({ length: 219 }, (_, index) => batch([append('long', index + 1)]))];
			expect(await flood(room.drawer, batches)).toEqual(batches.map(() => 'applied'));

			const drawer = await evictAndReconnect(room, room.drawer, eviction);
			const resent = batches.slice(-40);
			expect(await flood(drawer, resent)).toEqual(resent.map(() => 'applied'));
		});
	});

	describe('undo and redo after the restart', { timeout: 30_000 }, () => {
		it('corrects the drawer with a snapshot when an undo reaches history from before the restart', async () => {
			const restarted = await restartAfter(eviction, [batch(stroke('s1')), batch(stroke('s2'))]);
			await expectOnlyTheAuthorResynced(restarted, batch([{ type: 'drawing.undo' }]), ['s1', 's2']);
			expect((await storedCanvas(restarted.room.stub, restarted.room.canvasId))?.document.strokeOrder).toEqual(['s1', 's2']);
		});

		it('corrects the drawer with a snapshot when a redo reaches history from before the restart', async () => {
			const restarted = await restartAfter(eviction, [batch(stroke('s1')), batch([{ type: 'drawing.undo' }])]);
			await expectOnlyTheAuthorResynced(restarted, batch([{ type: 'drawing.redo' }]), []);
			expect((await storedCanvas(restarted.room.stub, restarted.room.canvasId))?.document.strokeOrder).toEqual([]);
		});

		it('refuses a redo sent before the snapshot of a refused undo arrives, so the room never redoes a step the drawer did not', async () => {
			const { room, drawer, teammate } = await restartAfter(eviction, [batch(stroke('s1')), batch(stroke('s2'))]);
			expect(await sendInOrder(drawer, [batch(stroke('s3')), batch([{ type: 'drawing.undo' }])])).toEqual(['applied', 'applied']);
			await teammate.domain('canvas.ops', (payload) => payload.ops.some((op) => op.type === 'drawing.undo'));
			await teammate.barrier();
			drawer.clearInbox();
			teammate.clearInbox();

			const undone = batch([{ type: 'drawing.undo' }]);
			const redone = batch([{ type: 'drawing.redo' }]);
			expect(await flood(drawer, [undone, redone])).toEqual(['applied', 'applied']);
			const firstResyncAt = await waitForResetAndResync(drawer, room.canvasId, ['s1', 's2']);
			await waitForResetAndResync(drawer, room.canvasId, ['s1', 's2'], firstResyncAt + 1);

			await teammate.barrier();
			expect({
				ops: teammate.hasDomain('canvas.ops'),
				snapshot: teammate.hasDomain('canvas.snapshot'),
				reset: teammate.hasDomain('canvas.history.reset'),
			}).toEqual({ ops: false, snapshot: false, reset: false });
			expect((await liveCanvas(room.stub, room.canvasId)).document.strokeOrder).toEqual(['s1', 's2']);
			expect((await storedCanvas(room.stub, room.canvasId))?.document.strokeOrder).toEqual(['s1', 's2']);
		});

		it('answers a resent undo from the stored log, without applying it again or sending a snapshot', async () => {
			const undone = batch([{ type: 'drawing.undo' }]);
			const { room, drawer } = await restartAfter(eviction, [batch(stroke('s1')), undone]);
			const stored = await storedCanvas(room.stub, room.canvasId);

			expect(await sendInOrder(drawer, [undone])).toEqual(['duplicate']);
			await drawer.barrier();

			expect([drawer.hasDomain('canvas.snapshot'), drawer.hasDomain('canvas.history.reset')]).toEqual([false, false]);
			expect(await storedCanvas(room.stub, room.canvasId)).toEqual(stored);
		});

		it('fans out an undo of a stroke drawn after the restart and sends the drawer no snapshot', async () => {
			const { room, drawer, teammate } = await restartAfter(eviction, [batch(stroke('s1')), batch(stroke('s2'))]);

			expect(await sendInOrder(drawer, [batch(stroke('s3')), batch([{ type: 'drawing.undo' }])])).toEqual(['applied', 'applied']);

			const undone = await teammate.domain('canvas.ops', (payload) => payload.ops.some((op) => op.type === 'drawing.undo'));
			expect(undone.ops).toEqual([{ type: 'drawing.undo' }]);
			await drawer.barrier();
			expect([drawer.hasDomain('canvas.snapshot'), drawer.hasDomain('canvas.history.reset')]).toEqual([false, false]);
			expect((await storedCanvas(room.stub, room.canvasId))?.document.strokeOrder).toEqual(['s1', 's2']);
		});
	});

	describe('retired ids', { timeout: 30_000 }, () => {
		it('reloads a retired list that still holds an id an undo put back to the same canvas, and rewrites it when that id leaves again', async () => {
			const room = await startDrawingRoom();
			const drawn = [batch(stroke('s1')), batch(stroke('s2'))];
			const erasedAndCleared = [batch([erase('s2')]), batch([{ type: 'drawing.clear' }])];
			expect(await sendInOrder(room.drawer, [...drawn, ...erasedAndCleared])).toEqual(['applied', 'applied', 'applied', 'applied']);
			expect((await storedCanvas(room.stub, room.canvasId))?.retired).toEqual(['s1', 's2']);

			const undoWrites = await watchWrites(room.stub);
			const undone = batch([{ type: 'drawing.undo' }]);
			expect(await sendInOrder(room.drawer, [undone])).toEqual(['applied']);
			expect(await undoWrites()).toEqual({
				stateKeys: [],
				canvasIds: [room.canvasId],
				retiredIds: [],
				commandIds: [undone.commandId],
				rowsWritten: ROWS.commandInsert + ROWS.canvasUpsertOfStoredCanvas,
			});
			const before = await liveCanvas(room.stub, room.canvasId);
			expect([before.document.strokeOrder, retiredStrokeIds(before)]).toEqual([['s1'], ['s2']]);
			expect(await storedCanvas(room.stub, room.canvasId)).toEqual({ document: before.document, retired: ['s1', 's2'] });

			const drawer = await evictAndReconnect(room, room.drawer, eviction);
			const after = await liveCanvas(room.stub, room.canvasId);
			expect({ document: after.document, knownStrokeIds: after.knownStrokeIds, retired: retiredStrokeIds(after) }).toEqual({
				document: before.document,
				knownStrokeIds: before.knownStrokeIds,
				retired: ['s2'],
			});

			expect(await sendInOrder(drawer, drawn)).toEqual(['applied', 'applied']);
			const resent = await liveCanvas(room.stub, room.canvasId);
			expect({ document: resent.document, inProgressOrder: resent.inProgressOrder }).toEqual({
				document: before.document,
				inProgressOrder: [],
			});

			const eraseWrites = await watchWrites(room.stub);
			const erasedAgain = batch([erase('s1')]);
			expect(await sendInOrder(drawer, [erasedAgain])).toEqual(['applied']);
			expect(await eraseWrites()).toEqual({
				stateKeys: [],
				canvasIds: [room.canvasId],
				retiredIds: [room.canvasId],
				commandIds: [erasedAgain.commandId],
				rowsWritten: ROWS.commandInsert + ROWS.canvasUpsertOfStoredCanvas + ROWS.retiredIdsUpsert,
			});
			const stored = await storedCanvas(room.stub, room.canvasId);
			expect({ document: stored?.document, retired: [...(stored?.retired ?? [])].sort() }).toEqual({
				document: EMPTY_DOCUMENT,
				retired: ['s1', 's2'],
			});
		});
	});

	describe('room state', { timeout: 30_000 }, () => {
		it('restores the ink length a presence commit saved and forgets the open stroke', async () => {
			const room = await startDrawingRoom();
			expect(await sendInOrder(room.drawer, [batch([begin('x')]), batch([append('x', 1), append('x', 2)])])).toEqual([
				'applied',
				'applied',
			]);
			const live = await liveTeamRound(room.stub);
			expect(live.inkTail).toMatchObject({ strokeId: 'x', pointCount: 3 });
			expect((await storedTeamRound(room.stub)).inkLength).toBeUndefined();

			const [leaver] = room.opponents;
			if (leaver === undefined) throw new Error('an opponent should be in the room');
			leaver.close();
			await room.teammate.view(
				(view) => view.members.some((member) => member.id === leaver.memberId && !member.connected),
				'leaver offline',
			);
			expect(await storedTeamRound(room.stub)).toMatchObject({ inkLength: live.inkLength, inkTail: live.inkTail });

			await evictAndReconnect(room, room.drawer, eviction);
			const restored = await liveTeamRound(room.stub);
			expect(restored.inkLength).toBe(live.inkLength);
			expect(restored.inkTail).toBeUndefined();
		});

		it('never shows a seq below an acked roomSeq', async () => {
			const room = await startDrawingRoom();
			const acked: number[] = [];
			const expectApplied = (envelope: Envelope) => {
				expect(settled(envelope)).toBe('applied');
				acked.push(envelope.roomSeq);
			};
			expectApplied(await sendBatch(room.drawer, batch([begin('a'), append('a', 1)])));
			expectApplied(await outcome(room.teammate, room.teammate.send({ type: 'guess.submit', text: 'zzzz' })));
			expectApplied(await sendBatch(room.drawer, batch([append('a', 2), end('a', 3)])));
			expectApplied(await sendBatch(room.drawer, batch([begin('b')])));
			expect(acked[1]).toBeGreaterThan(acked[0] ?? Number.POSITIVE_INFINITY);
			expect(acked.slice(1)).toEqual([acked[1], acked[1], acked[1]]);

			await evict(room.stub, eviction);
			const resumed = track(await resumeRoom(room.roomCode, room.drawer.resumeToken ?? ''));
			expect((await resumed.view()).seq).toBeGreaterThanOrEqual(Math.max(...acked));
		});
	});

	describe('scripted replay', { timeout: 30_000 }, () => {
		it.each(SCRIPT_SEEDS)('keeps the stored canvas when any suffix of script %i is resent', async (seed) => {
			const room = await startDrawingRoom();
			const { batches, client } = drawingScript(seed);
			expect(await sendInOrder(room.drawer, batches)).toEqual(batches.map(() => 'applied'));
			const stored = await storedCanvas(room.stub, room.canvasId);
			expect(stored?.document).toEqual(client.document);
			const reloaded = createDrawingState({ document: client.document, retiredStrokeIds: stored?.retired ?? [] });
			expect(retiredStrokeIds(reloaded).sort()).toEqual(retiredStrokeIds(client).sort());

			let drawer = room.drawer;
			for (const split of SCRIPT_SPLITS) {
				drawer = await evictAndReconnect(room, drawer, eviction);
				const suffix = batches.slice(split);
				expect(await sendInOrder(drawer, suffix), `split ${split}`).toEqual(suffix.map(replayOutcome));
				expect(await storedCanvas(room.stub, room.canvasId), `split ${split}`).toEqual(stored);
				const live = await liveCanvas(room.stub, room.canvasId);
				expect(live.document, `split ${split}`).toEqual(client.document);
				expect(
					live.inProgressOrder.every((strokeId) => client.inProgressOrder.includes(strokeId)),
					`split ${split}`,
				).toBe(true);
			}
		});
	});
});
