import {
	EMPTY_WORD_MEMORY,
	LIVE_INK_FIELDS,
	advanceRoom,
	applyRoomCommand,
	changedOnlyIn,
	createRoomState,
	forgetUnfinishedStrokes,
	getNextWakeAtMs,
	type RoomCommand,
	type RoomCommandResult,
	type RoomEffect,
	type RoomPhase,
	type RoomState,
	type RoundMode,
} from '@drawing-games/game-core';
import {
	ROOM_DOMAIN_EVENT_NAMES,
	accountIdFromToken,
	commandEnvelopeV1Schema,
	roomCodeSchema,
	sessionIdSchema,
	type CommandEnvelopeV1,
	type JoinCommand,
	type ProtocolErrorCode,
	type ResumeCommand,
} from '@drawing-games/protocol';
import { DurableObject } from 'cloudflare:workers';

import { countRefusedAccountCall } from '../accounts/account-actor';
import { recordAccountMatch, recordAccountWords, verifyAccountToken, type VerifiedAccount } from '../accounts/client';
import { devToolsEnabled, type Env } from '../env';
import { isWebSocketUpgrade, jsonResponse, methodNotAllowed, upgradeRequired } from '../http';
import { reportUsage } from '../usage/client';
import { meterSql } from '../usage/metered-sql';
import { ACTIVE_GAP_CAP_MS, UsageTally, utcDay, type UsageCounts, type UsageEvent } from '../usage/tally';
import { applyCanvasEffects } from './canvas-effects';
import { CanvasStore } from './canvas-store';
import { CommandLimiter, commandLane, type CommandLane } from './command-limiter';
import { CommandLog, commandSignature, isExactResend, needsStoredDedupe, type CommandRecord } from './command-log';
import { mapMemberCommand, type MemberCommand } from './command-map';
import { CLOSE_CODES, IDLE_ROOM_TTL_MS, ROOM_MISSING_HEADER, UNBOUND_SOCKET_TIMEOUT_MS } from './constants';
import {
	MessageTooLargeError,
	decodeClientMessage,
	domainEvent,
	encodeEnvelope,
	errorEvent,
	messageTooLargeEvent,
	rateLimitedEvent,
	readCommandId,
	sniffCommandId,
} from './envelopes';
import { describeError } from './log';
import { RoomOutbox } from './outbox';
import { PreviewThrottle } from './preview-throttle';
import {
	EMPTY_ROOM_INFO_TEAMS,
	activeHumanIds,
	activeMemberCount,
	applyServerCommands,
	findActiveHuman,
	removedHumanIds,
	roomInfoTeams,
	type RoomInfoTeams,
} from './room-state';
import { createRoomSchema, roomSchemaExists, rowsWrittenByDeletingRoom, upgradeSchemaOfRoomStoredByOlderCode } from './schema';
import { createMemberId, createResumeToken, randomUint32, sha256Hex } from './secrets';
import { deleteMemberSessions, findSessionMember, replaceMemberSession } from './session-store';
import { SocketRegistry, safeClose, safeSend } from './sockets';
import { loadRoomState, saveRoomState } from './state-store';
import { startingWordMemory } from './word-memory';

export interface RoomInfo {
	readonly exists: boolean;
	readonly phase: RoomPhase | null;
	readonly memberCount: number;
	readonly teams: RoomInfoTeams;
}

interface CommitInput {
	readonly next: RoomState;
	readonly effects: readonly RoomEffect[];
	readonly command?: CommandRecord;
	readonly commandInMemoryOnly?: boolean;
	readonly session?: { readonly tokenHash: string; readonly memberId: string };
	readonly sender?: WebSocket;
	readonly afterPersistBeforeFanout?: (state: RoomState) => void;
}

interface CommandBudget {
	readonly lane: CommandLane;
	readonly alreadyCharged: boolean;
}

interface MatchUsage {
	readonly startedAtMs: number;
	readonly counts: Partial<UsageCounts>;
}

export const MISSING_ROOM_REQUEST_USAGE: Partial<UsageCounts> = Object.freeze({ doRequests: 1, activeMs: ACTIVE_GAP_CAP_MS });

export function countMissingRoomRequest(usage: UsageTally, nowMs = Date.now()): void {
	usage.add(MISSING_ROOM_REQUEST_USAGE, nowMs);
}

const SEAT_EXPIRED = 'This seat is no longer in the room. Join again.';
const ALARM_RETRY_DELAY_MS = 5_000;
const USAGE_REPORT_EVERY_MS = 15_000;

export class GameRoom extends DurableObject<Env> {
	private readonly usage = new UsageTally(USAGE_REPORT_EVERY_MS);
	private readonly meteredSql = meterSql(this.ctx.storage.sql, this.usage);
	private state: RoomState | null = null;
	private stored: RoomState | null = null;
	private readonly sockets: SocketRegistry;
	private readonly canvases: CanvasStore;
	private readonly commandLog: CommandLog;
	private readonly outbox: RoomOutbox;
	private readonly previews: PreviewThrottle;
	private readonly limiter = new CommandLimiter();
	private readonly handshakeClosed = new WeakSet<WebSocket>();
	private lastRequestedAlarmAtMs: number | null = null;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		this.sockets = new SocketRegistry(ctx);
		this.canvases = new CanvasStore(this.sql);
		this.commandLog = new CommandLog(this.sql);
		this.outbox = new RoomOutbox(this.sockets, this.canvases);
		this.previews = new PreviewThrottle((canvasId) => {
			if (this.state !== null) this.outbox.previewToWatchers(this.state, canvasId);
		});
		void ctx.blockConcurrencyWhile(async () => {
			this.load();
			this.guarded('presence reconcile', () => this.reconcilePresence());
			await this.armAlarm();
		});
	}

	async create(roomCode: string, modes: readonly RoundMode[] | null = null): Promise<boolean> {
		this.countUsage('doRequest');
		const code = roomCodeSchema.safeParse(roomCode);
		const name = this.ctx.id.name;
		if (!code.success || (name !== undefined && name !== code.data) || this.state !== null) return false;
		const created = createRoomState({ roomCode: code.data, nowMs: Date.now(), seed: randomUint32() });
		const state = modes === null ? created : { ...created, settings: { ...created.settings, roundModes: [...modes] } };
		this.ctx.storage.transactionSync(() => {
			createRoomSchema(this.sql);
			saveRoomState(this.sql, null, state);
		});
		this.state = state;
		this.stored = state;
		await this.armAlarm();
		return true;
	}

	async info(): Promise<RoomInfo> {
		const state = this.state;
		if (state === null) return { exists: false, phase: null, memberCount: 0, teams: EMPTY_ROOM_INFO_TEAMS };
		this.countUsage('doRequest');
		return { exists: true, phase: state.phase, memberCount: activeMemberCount(state), teams: roomInfoTeams(state) };
	}

	async fetch(request: Request): Promise<Response> {
		const roomMissing = this.state === null;
		if (!roomMissing) this.countUsage('doRequest');
		const response = await this.answerSocketRequest(request);
		if (roomMissing) response.headers.set(ROOM_MISSING_HEADER, '1');
		return response;
	}

	async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
		if (this.state !== null) this.countUsage('socketMessage');
		const entry = this.sockets.entry(ws);
		if (entry === null) {
			safeClose(ws, CLOSE_CODES.internal, 'Invalid connection state');
			return;
		}
		const state = this.state;
		if (state === null) {
			sendRoomNotFound(ws, this.ctx.id.name ?? '');
			return;
		}

		let raw: unknown;
		try {
			raw = decodeClientMessage(message);
		} catch (error) {
			const commandId = sniffCommandId(message);
			if (error instanceof MessageTooLargeError) {
				this.outbox.send(ws, state, messageTooLargeEvent(commandId));
				safeClose(ws, CLOSE_CODES.tooLarge, 'Message too large');
			} else {
				this.outbox.send(ws, state, errorEvent('BAD_COMMAND', 'Commands must be JSON.', commandId));
			}
			return;
		}
		const commandId = readCommandId(raw);
		const lane = commandLane(raw);
		const logged = commandId === undefined ? null : this.commandLog.find(commandId);
		const mayBeFreeResend = logged !== null && logged.memberId === entry.memberId;
		if (!mayBeFreeResend && this.refuseWhenOverBudget(ws, lane, commandId)) return;

		const parsed = commandEnvelopeV1Schema.safeParse(raw);
		const envelope = parsed.success ? parsed.data : null;
		const speaksForThisConnection = envelope !== null && envelope.roomCode === state.roomCode && envelope.sessionId === entry.sessionId;
		if (envelope === null || !speaksForThisConnection) {
			if (mayBeFreeResend && this.refuseWhenOverBudget(ws, lane, commandId)) return;
			if (envelope === null)
				this.outbox.send(ws, state, errorEvent('BAD_COMMAND', 'Command is not a valid protocol v1 envelope.', commandId));
			else this.reject(ws, envelope, 'UNAUTHORIZED', 'Command identity does not match this connection.');
			return;
		}

		try {
			await this.dispatch(ws, envelope, { lane, alreadyCharged: !mayBeFreeResend });
			await this.armAlarm();
		} catch (error) {
			console.error('room: command failed', { command: envelope.command.type, ...describeError(error) });
			this.reloadFromStorage();
			this.reject(ws, envelope, 'INTERNAL', 'The room could not process this command. Try again.', true);
		}
	}

	async webSocketClose(ws: WebSocket, code: number): Promise<void> {
		safeClose(ws, isSendableCloseCode(code) ? code : 1000, 'Closing');
		this.reportWhenLastMemberLeft(await this.releaseClosedSocket(ws));
	}

	async webSocketError(ws: WebSocket): Promise<void> {
		safeClose(ws, CLOSE_CODES.internal, 'WebSocket error');
		this.reportWhenLastMemberLeft(await this.releaseClosedSocket(ws));
	}

	async alarm(): Promise<void> {
		this.countUsage('doRequest');
		this.lastRequestedAlarmAtMs = null;
		const state = this.state;
		if (state === null) return;
		const nowMs = Date.now();
		const ok = this.guarded('alarm', () => {
			const result = advanceRoom(state, nowMs);
			if (result.state !== state || result.effects.length > 0) this.commit({ next: result.state, effects: result.effects });
		});
		this.closeExpiredHandshakes(nowMs);
		if (ok && this.isIdle(nowMs)) {
			await this.destroy();
			return;
		}
		await this.armAlarm(ok ? undefined : nowMs + ALARM_RETRY_DELAY_MS);
	}

	private async answerSocketRequest(request: Request): Promise<Response> {
		if (request.method !== 'GET') return methodNotAllowed('GET');
		if (!isWebSocketUpgrade(request)) return upgradeRequired();
		const url = new URL(request.url);
		const roomCode = roomCodeSchema.safeParse(url.searchParams.get('roomCode'));
		const sessionId = sessionIdSchema.safeParse(url.searchParams.get('sessionId'));
		if (!roomCode.success || !sessionId.success) return jsonResponse({ error: 'Invalid room code or sessionId' }, 400);

		const pair = new WebSocketPair();
		const [client, server] = [pair[0], pair[1]];
		if (this.state === null || this.state.roomCode !== roomCode.data) {
			this.ctx.acceptWebSocket(server);
			sendRoomNotFound(server, roomCode.data);
		} else {
			this.sockets.accept(server, sessionId.data, Date.now());
			await this.armAlarm();
		}
		return new Response(null, { status: 101, webSocket: client });
	}

	private async dispatch(ws: WebSocket, envelope: CommandEnvelopeV1, budget: CommandBudget): Promise<void> {
		const signature = await commandSignature(envelope);

		if (this.state === null || !this.sockets.isOpen(ws)) return;
		const memberId = this.sockets.entry(ws)?.memberId ?? null;
		const { command } = envelope;
		const isHandshake = command.type === 'room.join' || command.type === 'room.resume';
		const logged = this.commandLog.find(envelope.commandId);
		if (!isHandshake && memberId !== null && logged !== null && isExactResend(logged, memberId, signature)) {
			this.sendAck(ws, this.requireState().roomCode, logged.roomSeq, envelope, 'duplicate');
			return;
		}
		if (!budget.alreadyCharged && this.refuseWhenOverBudget(ws, budget.lane, envelope.commandId)) return;

		if (command.type === 'room.join' || command.type === 'room.resume') {
			if (memberId !== null) this.reject(ws, envelope, 'BAD_COMMAND', 'This connection has already joined the room.');
			else if (command.type === 'room.join') await this.join(ws, envelope, command, signature, logged);
			else if (logged !== null) this.rejectReusedCommandId(ws, envelope);
			else await this.resume(ws, envelope, command);
		} else if (memberId === null) {
			this.reject(ws, envelope, 'UNAUTHORIZED', 'Join or resume the room first.');
		} else if (logged !== null) {
			this.rejectReusedCommandId(ws, envelope);
		} else {
			await this.runMemberCommand(ws, memberId, envelope, command, signature);
		}
	}

	private refuseWhenOverBudget(ws: WebSocket, lane: CommandLane, commandId: string | undefined): boolean {
		const state = this.state;
		if (state === null) return true;
		const memberId = this.sockets.entry(ws)?.memberId ?? null;
		const retryAfterMs = this.limiter.takeOrRetryAfterMs(ws, memberId, lane, Date.now());
		if (retryAfterMs === 0) return false;
		this.outbox.send(ws, state, rateLimitedEvent(commandId, retryAfterMs));
		return true;
	}

	private async join(
		ws: WebSocket,
		envelope: CommandEnvelopeV1,
		command: JoinCommand,
		signature: string,
		logged: CommandRecord | null,
	): Promise<void> {
		if (logged === null) await this.joinAsNewMember(ws, envelope, command, signature);
		else if (logged.signature !== signature) this.rejectReusedCommandId(ws, envelope);
		else await this.reseatRetriedJoin(ws, envelope, signature);
	}

	private async joinAsNewMember(ws: WebSocket, envelope: CommandEnvelopeV1, command: JoinCommand, signature: string): Promise<void> {
		const account = command.accountToken === undefined ? null : await this.verifyAccount(command.accountToken);
		const memberId = createMemberId();
		const resumeToken = createResumeToken();
		const tokenHash = await sha256Hex(resumeToken);

		if (!this.sockets.canHandshake(ws)) return;
		const joinedMeanwhile = this.commandLog.find(envelope.commandId);
		if (joinedMeanwhile !== null) {
			if (joinedMeanwhile.signature !== signature) this.rejectReusedCommandId(ws, envelope);
			else this.seat(ws, envelope, joinedMeanwhile.memberId, account, { resumeToken, tokenHash, ack: 'duplicate' });
			return;
		}
		const result = applyRoomCommand(
			this.requireState(),
			{
				type: 'member.join',
				memberId,
				displayName: command.displayName,
				accountId: account?.accountId ?? null,
				memory: startingWordMemory(account?.memory ?? null, {
					soft: command.recentWordIds ?? [],
					avoid: command.recentAvoidIds ?? [],
				}),
				...(command.team === undefined ? {} : { preferredTeam: command.team }),
			},
			Date.now(),
		);
		if (!result.ok) {
			this.commitRejection(ws, envelope, result);
			return;
		}
		this.commit({
			next: result.state,
			effects: result.effects,
			command: { commandId: envelope.commandId, memberId, signature, clientSeq: envelope.clientSeq, roomSeq: result.state.seq },
			session: { tokenHash, memberId },
			sender: ws,
			afterPersistBeforeFanout: (state) => this.completeHandshake(ws, state, envelope, memberId, resumeToken, 'applied'),
		});
	}

	private async reseatRetriedJoin(ws: WebSocket, envelope: CommandEnvelopeV1, signature: string): Promise<void> {
		const resumeToken = createResumeToken();
		const tokenHash = await sha256Hex(resumeToken);

		const logged = this.commandLog.find(envelope.commandId);
		const memberId = logged !== null && logged.signature === signature ? logged.memberId : null;
		this.seat(ws, envelope, memberId, null, { resumeToken, tokenHash, ack: 'duplicate' });
	}

	private async resume(ws: WebSocket, envelope: CommandEnvelopeV1, command: ResumeCommand): Promise<void> {
		const resumeToken = command.resumeToken;
		if (resumeToken === undefined) {
			this.reject(ws, envelope, 'UNAUTHORIZED', SEAT_EXPIRED);
			return;
		}
		const tokenHash = await sha256Hex(resumeToken);
		const accountToken = command.accountToken;
		const account =
			accountToken !== undefined && this.seatLacksAccount(findSessionMember(this.sql, tokenHash))
				? await this.verifyAccount(accountToken)
				: null;

		this.seat(ws, envelope, findSessionMember(this.sql, tokenHash), account, { resumeToken, ack: 'applied' });
	}

	private seat(
		ws: WebSocket,
		envelope: CommandEnvelopeV1,
		memberId: string | null,
		account: VerifiedAccount | null,
		issue: { readonly resumeToken: string; readonly tokenHash?: string; readonly ack: 'applied' | 'duplicate' },
	): void {
		if (!this.sockets.canHandshake(ws)) return;
		const prev = this.requireState();
		const member = memberId === null ? undefined : findActiveHuman(prev, memberId);
		if (member === undefined) {
			this.reject(ws, envelope, 'UNAUTHORIZED', SEAT_EXPIRED);
			return;
		}
		const commands: RoomCommand[] = [{ type: 'member.presence', memberId: member.id, connected: true }];
		if (account !== null && member.accountId === null) {
			commands.push({
				type: 'member.link-account',
				memberId: member.id,
				accountId: account.accountId,
				memory: startingWordMemory(account.memory),
			});
		}
		const { state: next, effects } = applyServerCommands(prev, commands, Date.now());
		for (const older of this.sockets.socketsOf(member.id)) {
			if (older === ws) continue;
			this.sockets.unbind(older);
			safeClose(older, CLOSE_CODES.replaced, 'Replaced by a newer connection');
		}
		this.commit({
			next,
			effects,
			...(issue.tokenHash === undefined ? {} : { session: { tokenHash: issue.tokenHash, memberId: member.id } }),
			sender: ws,
			afterPersistBeforeFanout: (state) => this.completeHandshake(ws, state, envelope, member.id, issue.resumeToken, issue.ack),
		});
	}

	private completeHandshake(
		ws: WebSocket,
		state: RoomState,
		envelope: CommandEnvelopeV1,
		memberId: string,
		resumeToken: string,
		status: 'applied' | 'duplicate',
	): void {
		this.sockets.bind(ws, memberId);
		this.outbox.send(ws, state, domainEvent({ name: ROOM_DOMAIN_EVENT_NAMES.sessionIssued, payload: { memberId, resumeToken } }));
		this.sendAck(ws, state.roomCode, state.seq, envelope, status);
	}

	private async runMemberCommand(
		ws: WebSocket,
		memberId: string,
		envelope: CommandEnvelopeV1,
		command: MemberCommand,
		signature: string,
	): Promise<void> {
		if (command.type === 'dev.skip-phase' && !devToolsEnabled(this.env)) {
			this.reject(ws, envelope, 'NOT_ALLOWED', 'Dev tools are off on this server.');
			return;
		}
		const mapped = mapMemberCommand(command, memberId);
		const tokenToLink = mapped.kind === 'link-account' ? mapped.accountToken : null;
		const account = tokenToLink === null ? null : await this.verifyAccount(tokenToLink);

		if (!this.sockets.isStillBoundTo(ws, memberId)) return;
		if (tokenToLink !== null && account === null) {
			this.reject(ws, envelope, 'UNAUTHORIZED', 'That account session has expired. Log in again.');
			return;
		}
		const loggedMeanwhile = this.commandLog.find(envelope.commandId);
		if (loggedMeanwhile !== null) {
			if (isExactResend(loggedMeanwhile, memberId, signature)) {
				this.sendAck(ws, this.requireState().roomCode, loggedMeanwhile.roomSeq, envelope, 'duplicate');
			} else {
				this.rejectReusedCommandId(ws, envelope);
			}
			return;
		}
		const roomCommand: RoomCommand | null =
			mapped.kind === 'room' ? mapped.command : mapped.kind === 'link-account' ? linkAccountCommand(memberId, account) : null;
		const prev = this.requireState();
		const result: RoomCommandResult =
			roomCommand === null ? { ok: true, state: prev, effects: [] } : applyRoomCommand(prev, roomCommand, Date.now());
		if (!result.ok) {
			this.commitRejection(ws, envelope, result);
			return;
		}
		this.commit({
			next: result.state,
			effects: result.effects,
			command: { commandId: envelope.commandId, memberId, signature, clientSeq: envelope.clientSeq, roomSeq: result.state.seq },
			commandInMemoryOnly: !needsStoredDedupe(command),
			sender: ws,
			afterPersistBeforeFanout: (state) => {
				if (mapped.kind === 'canvas-sync') this.outbox.resyncCanvases(state, ws);
				this.sendAck(ws, state.roomCode, state.seq, envelope, 'applied');
			},
		});
	}

	private commitRejection(ws: WebSocket, envelope: CommandEnvelopeV1, result: Extract<RoomCommandResult, { ok: false }>): void {
		const code: ProtocolErrorCode = result.error.code;
		this.commit({
			next: result.state,
			effects: result.effects,
			afterPersistBeforeFanout: () => this.reject(ws, envelope, code, result.error.message),
		});
	}

	private commit(input: CommitInput): void {
		const prev = this.requireState();
		const { next, effects } = input;
		const nowMs = Date.now();
		const { changes, startedMatch } = applyCanvasEffects(this.canvases, prev, next, effects);
		const matchCounts = matchUsage(prev, next, startedMatch);
		const matchChanged = matchCounts.length > 0;
		const removed = removedHumanIds(prev, next);
		const stored = this.stored ?? prev;
		const saveState = !changedOnlyIn(stored, next, LIVE_INK_FIELDS);
		const logCommand = input.command !== undefined && input.commandInMemoryOnly !== true ? input.command : null;
		this.ctx.storage.transactionSync(() => {
			if (saveState) saveRoomState(this.sql, stored, next);
			this.canvases.flush(nowMs);
			if (logCommand !== null) this.commandLog.insert(logCommand, nowMs);
			if (input.session !== undefined) replaceMemberSession(this.sql, input.session.tokenHash, input.session.memberId, nowMs);
			if (removed.length > 0) {
				deleteMemberSessions(this.sql, removed);
				this.commandLog.forgetMembers(removed);
			}
		});
		this.state = next;
		if (saveState) this.stored = next;
		if (input.command !== undefined && logCommand === null) this.commandLog.remember(input.command);
		if (startedMatch) this.previews.clear();
		for (const { startedAtMs, counts } of matchCounts) this.usage.add(counts, nowMs, utcDay(startedAtMs));

		this.runEffects(next, effects);
		input.afterPersistBeforeFanout?.(next);
		for (const memberId of removed) {
			this.limiter.forgetMember(memberId);
			for (const ws of this.sockets.socketsOf(memberId)) {
				this.sockets.unbind(ws, nowMs);
				if (ws !== input.sender) safeClose(ws, CLOSE_CODES.removed, 'Removed from the room');
			}
		}
		this.outbox.views(next, nowMs);
		this.outbox.canvasesFor(next, changes);
		for (const canvasId of changes.previewDirtyCanvasIds) this.previews.request(canvasId);
		if (matchChanged) this.reportUsage(true);
		else this.reportWhenLastMemberLeft(removed.length > 0);
	}

	private runEffects(state: RoomState, effects: readonly RoomEffect[]): void {
		for (const effect of effects) {
			switch (effect.type) {
				case 'guess.feedback':
					this.outbox.toMember(
						state,
						effect.memberId,
						domainEvent({ name: ROOM_DOMAIN_EVENT_NAMES.guessFeedback, payload: { text: effect.text, verdict: effect.verdict } }),
					);
					break;
				case 'account.words':
					this.ctx.waitUntil(recordAccountWords(this.env, effect.accountId, effect.events));
					break;
				case 'account.match':
					this.ctx.waitUntil(recordAccountMatch(this.env, effect.accountId, effect.summary));
					break;
				case 'canvas.reset':
				case 'canvas.ops':
					break;
			}
		}
	}

	private async releaseClosedSocket(ws: WebSocket): Promise<boolean> {
		const memberId = this.sockets.entry(ws)?.memberId ?? null;
		if (memberId === null) return false;
		this.sockets.unbind(ws);
		const state = this.state;
		if (state === null || this.sockets.socketsOf(memberId).length > 0) return true;
		if (findActiveHuman(state, memberId)?.connected !== true) return true;
		this.guarded('presence', () => {
			const { state: next, effects } = applyServerCommands(state, [{ type: 'member.presence', memberId, connected: false }], Date.now());
			this.commit({ next, effects });
		});
		await this.armAlarm();
		return true;
	}

	private reconcilePresence(): void {
		const state = this.state;
		if (state === null) return;
		const online = this.sockets.memberIds();
		const commands: RoomCommand[] = state.members
			.filter((member) => member.kind === 'human' && member.left !== true && member.connected && !online.has(member.id))
			.map((member) => ({ type: 'member.presence', memberId: member.id, connected: false }));
		if (commands.length === 0) return;
		const { state: next, effects } = applyServerCommands(state, commands, Date.now());
		this.commit({ next, effects });
	}

	private load(): void {
		if (!roomSchemaExists(this.sql)) {
			this.state = null;
			return;
		}
		upgradeSchemaOfRoomStoredByOlderCode(this.sql);
		const loaded = loadRoomState(this.sql);
		this.state = loaded === null ? null : forgetUnfinishedStrokes(loaded);
		this.stored = this.state;
		if (this.state !== null) this.commandLog.forgetEveryoneExcept(activeHumanIds(this.state));
	}

	private reloadFromStorage(): void {
		this.previews.clear();
		this.canvases.dropCache();
		this.commandLog.reset();
		this.sockets.forgetDeliveries();
		this.lastRequestedAlarmAtMs = null;
		this.load();
	}

	private closeExpiredHandshakes(nowMs: number): void {
		for (const { ws, unboundSinceMs } of this.sockets.unbound()) {
			if (nowMs - unboundSinceMs < UNBOUND_SOCKET_TIMEOUT_MS || this.handshakeClosed.has(ws)) continue;
			this.handshakeClosed.add(ws);
			safeClose(ws, CLOSE_CODES.handshakeTimeout, 'Join or resume the room first');
		}
	}

	private nextHandshakeDeadlineMs(): number | null {
		let earliest: number | null = null;
		for (const { ws, unboundSinceMs } of this.sockets.unbound()) {
			if (this.handshakeClosed.has(ws)) continue;
			const deadline = unboundSinceMs + UNBOUND_SOCKET_TIMEOUT_MS;
			if (earliest === null || deadline < earliest) earliest = deadline;
		}
		return earliest;
	}

	private isIdle(nowMs: number): boolean {
		const state = this.state;
		return state !== null && !this.sockets.hasBoundSockets() && nowMs - state.lastActivityAtMs >= IDLE_ROOM_TTL_MS;
	}

	private async destroy(): Promise<void> {
		const state = this.state;
		const roomCode = state?.roomCode ?? this.ctx.id.name ?? '';
		for (const ws of this.sockets.open()) sendRoomNotFound(ws, roomCode);
		this.state = null;
		this.stored = null;
		this.previews.clear();
		this.canvases.dropCache();
		this.commandLog.reset();
		this.lastRequestedAlarmAtMs = null;
		const openMatch = state?.match?.endedAtMs === null ? state.match : null;
		const nowMs = Date.now();
		this.usage.add({ rowsWritten: rowsWrittenByDeletingRoom(this.sql) + 1 }, nowMs);
		if (openMatch !== null) this.usage.add({ matchesEnded: 1 }, nowMs, utcDay(openMatch.startedAtMs));
		await this.ctx.storage.deleteAlarm();
		await this.ctx.storage.deleteAll();
		this.reportUsage(true);
	}

	private armAlarm(notBeforeMs?: number): Promise<void> {
		const state = this.state;
		if (state === null) return Promise.resolve();
		let atMs = this.idleCleanupAtMs(state, Date.now());
		for (const candidate of [getNextWakeAtMs(state), this.nextHandshakeDeadlineMs()]) {
			if (candidate !== null) atMs = Math.min(atMs, candidate);
		}
		if (notBeforeMs !== undefined) atMs = Math.max(atMs, notBeforeMs);
		if (atMs === this.lastRequestedAlarmAtMs) return Promise.resolve();
		this.lastRequestedAlarmAtMs = atMs;
		this.usage.add({ rowsWritten: 1 }, Date.now());
		return this.ctx.storage.setAlarm(atMs);
	}

	private idleCleanupAtMs(state: RoomState, nowMs: number): number {
		const dueAtMs = state.lastActivityAtMs + IDLE_ROOM_TTL_MS;
		const overdueWhileMembersAreConnected = dueAtMs <= nowMs && this.sockets.hasBoundSockets();
		return overdueWhileMembersAreConnected ? nowMs + IDLE_ROOM_TTL_MS : dueAtMs;
	}

	private get sql(): SqlStorage {
		return this.meteredSql;
	}

	private countUsage(event: UsageEvent): void {
		this.usage.count(event, Date.now());
		this.reportUsage(false);
	}

	private reportUsage(force: boolean): void {
		const report = this.usage.takeReport(Date.now(), force);
		if (report.length > 0) this.ctx.waitUntil(reportUsage(this.env, report));
	}

	private reportWhenLastMemberLeft(memberLeft: boolean): void {
		if (memberLeft && this.state !== null && !this.sockets.hasBoundSockets()) this.reportUsage(true);
	}

	private async verifyAccount(token: string): Promise<VerifiedAccount | null> {
		const account = await verifyAccountToken(this.env, token);
		if (account === null && accountIdFromToken(token) !== null) countRefusedAccountCall(this.usage);
		return account;
	}

	private seatLacksAccount(memberId: string | null): boolean {
		const state = this.state;
		return memberId !== null && state !== null && findActiveHuman(state, memberId)?.accountId === null;
	}

	private requireState(): RoomState {
		if (this.state === null) throw new Error('Room does not exist');
		return this.state;
	}

	private guarded(label: string, work: () => void): boolean {
		try {
			work();
			return true;
		} catch (error) {
			console.error(`room: ${label} failed`, describeError(error));
			this.reloadFromStorage();
			return false;
		}
	}

	private sendAck(ws: WebSocket, roomCode: string, roomSeq: number, envelope: CommandEnvelopeV1, status: 'applied' | 'duplicate'): void {
		safeSend(
			ws,
			encodeEnvelope(roomCode, roomSeq, { type: 'command.ack', commandId: envelope.commandId, clientSeq: envelope.clientSeq, status }),
		);
	}

	private reject(ws: WebSocket, envelope: CommandEnvelopeV1, code: ProtocolErrorCode, message: string, retryable = false): void {
		safeSend(ws, encodeEnvelope(envelope.roomCode, this.state?.seq ?? 0, errorEvent(code, message, envelope.commandId, retryable)));
	}

	private rejectReusedCommandId(ws: WebSocket, envelope: CommandEnvelopeV1): void {
		this.reject(ws, envelope, 'BAD_COMMAND', 'That commandId was already used for a different command.');
	}
}

function linkAccountCommand(memberId: string, account: VerifiedAccount | null): RoomCommand {
	return {
		type: 'member.link-account',
		memberId,
		accountId: account?.accountId ?? null,
		memory: account === null ? EMPTY_WORD_MEMORY : startingWordMemory(account.memory),
	};
}

function matchUsage(prev: RoomState, next: RoomState, startedMatch: boolean): readonly MatchUsage[] {
	const counted: MatchUsage[] = [];
	const match = prev.match;
	const after = match !== null && next.match?.number === match.number ? next.match : null;
	if (match !== null && match.endedAtMs === null && (after === null || after.endedAtMs !== null)) {
		counted.push({
			startedAtMs: match.startedAtMs,
			counts: { matchesEnded: 1, matchesFinished: after?.endedReason === 'completed' ? 1 : 0 },
		});
	}
	if (startedMatch && next.match !== null) counted.push({ startedAtMs: next.match.startedAtMs, counts: { matchesStarted: 1 } });
	return counted;
}

function isSendableCloseCode(code: number): boolean {
	return code === 1000 || (code >= 3000 && code <= 4999);
}

function sendRoomNotFound(ws: WebSocket, roomCode: string): void {
	safeSend(ws, encodeEnvelope(roomCode, 0, errorEvent('ROOM_NOT_FOUND', 'This room does not exist.')));
	safeClose(ws, CLOSE_CODES.notFound, 'Room not found');
}
