import { ROUND_MODES, type RoundMode } from '@drawing-games/game-core';
import { roomCodeSchema, sessionIdSchema } from '@drawing-games/protocol';

import { takeClientToken } from '../client-limits';
import type { Env } from '../env';
import { isWebSocketUpgrade, jsonResponse, methodNotAllowed, notFound, tooManyRequests, upgradeRequired } from '../http';
import type { UsageTally } from '../usage/tally';
import { ROOM_CODE_ATTEMPTS, ROOM_MISSING_HEADER } from './constants';
import { countMissingRoomRequest } from './game-room';
import { generateRoomCode } from './secrets';

const ROOM_ROUTE = /^\/rooms(?:\/([^/]+)(\/socket)?)?\/?$/;
const LOOKUP_LIMITED = 'Too many room lookups from this network. Try again in a moment.';

export async function handleRoomsRequest(request: Request, env: Env, url: URL, usage: UsageTally): Promise<Response> {
	const match = ROOM_ROUTE.exec(url.pathname);
	if (match === null) return notFound();
	const [, rawCode, socketSuffix] = match;

	if (rawCode === undefined) {
		if (request.method !== 'POST') return methodNotAllowed('POST');
		const retryAfterMs = takeClientToken(request, 'roomCreate');
		return retryAfterMs > 0
			? rateLimited('Too many new rooms from this network. Try again in a moment.', retryAfterMs)
			: createRoom(env, requestedModes(url));
	}
	if (socketSuffix === undefined) {
		if (request.method !== 'GET') return methodNotAllowed('GET');
		const retryAfterMs = takeClientToken(request, 'roomLookup');
		return retryAfterMs > 0 ? rateLimited(LOOKUP_LIMITED, retryAfterMs) : roomInfo(env, rawCode, usage);
	}

	if (request.method !== 'GET') return methodNotAllowed('GET');
	if (!isWebSocketUpgrade(request)) return upgradeRequired();
	const retryAfterMs = takeClientToken(request, 'roomLookup');
	if (retryAfterMs > 0) return rateLimited(LOOKUP_LIMITED, retryAfterMs);

	const roomCode = normalizeRoomCode(rawCode);
	const sessionIdResult = sessionIdSchema.safeParse(url.searchParams.get('sessionId'));
	if (roomCode === null || !sessionIdResult.success || url.searchParams.getAll('sessionId').length !== 1) {
		return jsonResponse({ error: 'Invalid room code or sessionId' }, 400);
	}

	const internalUrl = new URL('https://game-room.internal/socket');
	internalUrl.searchParams.set('roomCode', roomCode);
	internalUrl.searchParams.set('sessionId', sessionIdResult.data);
	const stub = env.GAME_ROOM.getByName(roomCode);
	const response = await stub.fetch(new Request(internalUrl, { method: 'GET', headers: request.headers }));
	if (!response.headers.has(ROOM_MISSING_HEADER)) return response;
	countMissingRoomRequest(usage);
	const headers = new Headers(response.headers);
	headers.delete(ROOM_MISSING_HEADER);
	return new Response(response.body, { status: response.status, statusText: response.statusText, headers, webSocket: response.webSocket });
}

function requestedModes(url: URL): RoundMode[] | null {
	const raw = url.searchParams.get('modes');
	if (raw === null) return null;
	const picked = new Set(raw.split(','));
	const modes = ROUND_MODES.filter((mode) => picked.has(mode));
	return modes.length === 0 || modes.length !== picked.size ? null : modes;
}

async function createRoom(env: Env, modes: RoundMode[] | null): Promise<Response> {
	for (let attempt = 0; attempt < ROOM_CODE_ATTEMPTS; attempt += 1) {
		const roomCode = generateRoomCode();
		if (await env.GAME_ROOM.getByName(roomCode).create(roomCode, modes)) {
			return jsonResponse({ roomCode }, 201);
		}
	}
	return jsonResponse({ error: 'Could not allocate a room code. Try again.' }, 503);
}

async function roomInfo(env: Env, rawCode: string, usage: UsageTally): Promise<Response> {
	const roomCode = normalizeRoomCode(rawCode);
	if (roomCode === null) return jsonResponse({ error: 'Invalid room code' }, 400);
	const info = await env.GAME_ROOM.getByName(roomCode).info();
	if (!info.exists) countMissingRoomRequest(usage);
	return jsonResponse(info, 200);
}

function rateLimited(error: string, retryAfterMs: number): Response {
	return tooManyRequests({ error, code: 'RATE_LIMITED', retryAfterMs }, retryAfterMs);
}

export function normalizeRoomCode(rawRoomCode: string): string | null {
	let decoded: string;
	try {
		decoded = decodeURIComponent(rawRoomCode);
	} catch {
		return null;
	}
	const result = roomCodeSchema.safeParse(decoded.trim().toUpperCase());
	return result.success ? result.data : null;
}
