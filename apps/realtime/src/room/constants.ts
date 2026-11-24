import { MAX_COMMAND_MESSAGE_BYTES } from '@drawing-games/protocol';

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 5;
export const ROOM_CREATE_ATTEMPTS = 8;

export const MAX_MESSAGE_BYTES = MAX_COMMAND_MESSAGE_BYTES;
export const COMMAND_LOG_LIMIT = 1000;

export const CANVAS_LIMITS = Object.freeze({ maxStrokes: 400, maxPoints: 20_000 });
export const MAX_OPS_PER_EVENT = 256;
export const PREVIEW_INTERVAL_MS = 800;

export const IDLE_ROOM_TTL_MS = 6 * 60 * 60 * 1000;

export const HANDSHAKE_TIMEOUT_MS = 30_000;

export const COMMAND_RATE_LIMITS = Object.freeze({
	control: { capacity: 20, refillPerSecond: 5 },
	drawing: { capacity: 240, refillPerSecond: 30 },
});

export const CLOSE_CODES = Object.freeze({
	replaced: 4001,
	removed: 4003,
	handshakeTimeout: 4008,
	notFound: 4404,
	tooLarge: 1009,
	internal: 1011,
});
