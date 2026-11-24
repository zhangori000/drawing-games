import { WORD_MEMORY_LIMITS } from '@drawing-games/game-core';
import { MAX_DISPLAY_NAME_CODE_POINTS } from '@drawing-games/protocol';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const FAILED_LOGINS_THAT_LOCK_ONE_CLIENT_ADDRESS = 8;
const LOCKED_CLIENT_ADDRESSES_THAT_LOCK_THE_WHOLE_ACCOUNT = 10;

export const ACCOUNT_LIMITS = Object.freeze({
	pbkdf2Iterations: 100_000,
	saltBytes: 16,
	derivedKeyBytes: 32,
	tokenRandomBytes: 32,

	maxSessions: 10,
	sessionIdleMs: 180 * DAY_MS,

	maxFailedLogins: FAILED_LOGINS_THAT_LOCK_ONE_CLIENT_ADDRESS,
	maxFailedLoginsAcrossAddresses: FAILED_LOGINS_THAT_LOCK_ONE_CLIENT_ADDRESS * LOCKED_CLIENT_ADDRESSES_THAT_LOCK_THE_WHOLE_ACCOUNT,
	failedLoginWindowMs: 10 * MINUTE_MS,
	maxClientKeyLength: 80,

	storedWordEvents: 1000,
	storedMatches: 50,
	storedDrawnWords: 5000,
	storedSeenReports: WORD_MEMORY_LIMITS.avoid,
	profileWordEvents: 200,
	profileMatches: 30,

	maxEventsPerBatch: 500,
	maxDisplayNameLength: MAX_DISPLAY_NAME_CODE_POINTS,
});
