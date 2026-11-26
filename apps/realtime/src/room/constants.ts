import { MAX_STROKES_PER_CANVAS } from '@drawing-games/drawing-model';
import { MAX_COMMAND_MESSAGE_BYTES } from '@drawing-games/protocol';

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 5;
export const ROOM_CODE_ATTEMPTS = 8;

export const MAX_MESSAGE_BYTES = MAX_COMMAND_MESSAGE_BYTES;

export const CANVAS_LIMITS = Object.freeze({ maxStrokes: MAX_STROKES_PER_CANVAS, maxPoints: 20_000 });
export const MAX_OPS_PER_EVENT = 256;
export const OPPONENT_PREVIEW_MIN_INTERVAL_MS = 800;

export const IDLE_ROOM_TTL_MS = 6 * 60 * 60 * 1000;

export const UNBOUND_SOCKET_TIMEOUT_MS = 30_000;

export const COMMAND_RATE_LIMITS = Object.freeze({
	control: { capacity: 20, refillPerSecond: 5 },
	drawing: { capacity: 240, refillPerSecond: 30 },
});

const COMMANDS_ONE_MEMBER_CAN_SEND_BACK_TO_BACK = COMMAND_RATE_LIMITS.control.capacity + COMMAND_RATE_LIMITS.drawing.capacity;
const FULL_BURSTS_A_MEMBER_CAN_RESEND_AFTER_RECONNECTING = 4;
export const COMMAND_LOG_RECORDS_PER_MEMBER =
	COMMANDS_ONE_MEMBER_CAN_SEND_BACK_TO_BACK * FULL_BURSTS_A_MEMBER_CAN_RESEND_AFTER_RECONNECTING;

export const CLOSE_CODES = Object.freeze({
	replaced: 4001,
	removed: 4003,
	handshakeTimeout: 4008,
	notFound: 4404,
	tooLarge: 1009,
	internal: 1011,
});

export const ROOM_MISSING_HEADER = 'X-Room-Missing';
