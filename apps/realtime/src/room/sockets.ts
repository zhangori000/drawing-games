import { sessionIdSchema } from '@drawing-games/protocol';

export interface SocketAttachment {
	readonly sessionId: string;
	readonly memberId: string | null;
	readonly unboundSinceMs?: number;
}

export interface SocketEntry {
	readonly sessionId: string;
	memberId: string | null;
	unboundSinceMs: number;
	lastSentViewJsonWithoutSeq: string | null;
	sentFullCanvasIds: Set<string>;
	sentPreviewCanvasIds: Set<string>;
}

export interface BoundSocket {
	readonly ws: WebSocket;
	readonly memberId: string;
	readonly entry: SocketEntry;
}

const READY_STATE_OPEN = 1;

export class SocketRegistry {
	private readonly entries = new WeakMap<WebSocket, SocketEntry>();

	constructor(private readonly ctx: DurableObjectState) {}

	accept(ws: WebSocket, sessionId: string, nowMs: number): void {
		this.ctx.acceptWebSocket(ws);
		this.persist(ws, { sessionId, memberId: null, unboundSinceMs: nowMs });
		this.entries.set(ws, freshEntry(sessionId, null, nowMs));
	}

	entry(ws: WebSocket): SocketEntry | null {
		const cached = this.entries.get(ws);
		if (cached !== undefined) return cached;
		const attachment = readAttachment(ws);
		if (attachment === null) return null;
		const entry = freshEntry(attachment.sessionId, attachment.memberId, attachment.unboundSinceMs ?? Date.now());
		this.entries.set(ws, entry);
		return entry;
	}

	bind(ws: WebSocket, memberId: string): void {
		const entry = this.entry(ws);
		if (entry === null) return;
		this.persist(ws, { sessionId: entry.sessionId, memberId });
		this.entries.set(ws, freshEntry(entry.sessionId, memberId, entry.unboundSinceMs));
	}

	unbind(ws: WebSocket, nowMs = Date.now()): void {
		const entry = this.entry(ws);
		if (entry === null || entry.memberId === null) return;
		entry.memberId = null;
		entry.unboundSinceMs = nowMs;
		this.persist(ws, { sessionId: entry.sessionId, memberId: null, unboundSinceMs: nowMs });
	}

	bound(): BoundSocket[] {
		const result: BoundSocket[] = [];
		for (const ws of this.ctx.getWebSockets()) {
			if (ws.readyState !== READY_STATE_OPEN) continue;
			const entry = this.entry(ws);
			const memberId = entry?.memberId ?? null;
			if (entry === null || memberId === null) continue;
			result.push({ ws, memberId, entry });
		}
		return result;
	}

	socketsOf(memberId: string): WebSocket[] {
		return this.bound()
			.filter((socket) => socket.memberId === memberId)
			.map((socket) => socket.ws);
	}

	isOpen(ws: WebSocket): boolean {
		return ws.readyState === READY_STATE_OPEN;
	}

	canHandshake(ws: WebSocket): boolean {
		return this.isOpen(ws) && this.entry(ws)?.memberId === null;
	}

	isStillBoundTo(ws: WebSocket, memberId: string): boolean {
		return this.isOpen(ws) && this.entry(ws)?.memberId === memberId;
	}

	memberIds(): Set<string> {
		return new Set(this.bound().map((socket) => socket.memberId));
	}

	hasBoundSockets(): boolean {
		return this.bound().length > 0;
	}

	unbound(): { readonly ws: WebSocket; readonly unboundSinceMs: number }[] {
		const result: { ws: WebSocket; unboundSinceMs: number }[] = [];
		for (const ws of this.ctx.getWebSockets()) {
			if (ws.readyState !== READY_STATE_OPEN) continue;
			const entry = this.entry(ws);
			if (entry === null || entry.memberId !== null) continue;
			result.push({ ws, unboundSinceMs: entry.unboundSinceMs });
		}
		return result;
	}

	open(): WebSocket[] {
		return this.ctx.getWebSockets().filter((ws) => ws.readyState === READY_STATE_OPEN);
	}

	forgetDeliveries(): void {
		for (const ws of this.ctx.getWebSockets()) {
			const entry = this.entry(ws);
			if (entry === null) continue;
			entry.lastSentViewJsonWithoutSeq = null;
			entry.sentFullCanvasIds = new Set();
			entry.sentPreviewCanvasIds = new Set();
		}
	}

	private persist(ws: WebSocket, attachment: SocketAttachment): void {
		attemptOnSocketThatMayHaveClosed(() => ws.serializeAttachment(attachment));
	}
}

function freshEntry(sessionId: string, memberId: string | null, unboundSinceMs: number): SocketEntry {
	return {
		sessionId,
		memberId,
		unboundSinceMs,
		lastSentViewJsonWithoutSeq: null,
		sentFullCanvasIds: new Set(),
		sentPreviewCanvasIds: new Set(),
	};
}

function readAttachment(ws: WebSocket): SocketAttachment | null {
	const value: unknown = ws.deserializeAttachment();
	if (typeof value !== 'object' || value === null || !('sessionId' in value) || !('memberId' in value)) return null;
	const sessionId = sessionIdSchema.safeParse(value.sessionId);
	const memberId = value.memberId;
	if (!sessionId.success || (memberId !== null && typeof memberId !== 'string')) return null;
	const since = 'unboundSinceMs' in value ? value.unboundSinceMs : undefined;
	return typeof since === 'number' && Number.isFinite(since)
		? { sessionId: sessionId.data, memberId, unboundSinceMs: since }
		: { sessionId: sessionId.data, memberId };
}

type SocketAttempt = 'done' | 'socket-had-closed';

function attemptOnSocketThatMayHaveClosed(operation: () => void): SocketAttempt {
	try {
		operation();
		return 'done';
	} catch {
		return 'socket-had-closed';
	}
}

export function safeSend(ws: WebSocket, data: string): void {
	attemptOnSocketThatMayHaveClosed(() => ws.send(data));
}

export function safeClose(ws: WebSocket, code: number, reason: string): void {
	attemptOnSocketThatMayHaveClosed(() => ws.close(code, reason));
}
