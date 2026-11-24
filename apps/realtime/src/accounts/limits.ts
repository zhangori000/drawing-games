import { WORD_MEMORY_LIMITS } from '@drawing-games/game-core';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export const ACCOUNT_LIMITS = Object.freeze({
	pbkdf2Iterations: 100_000,
	saltBytes: 16,
	derivedKeyBytes: 32,
	tokenRandomBytes: 32,

	maxSessions: 10,
	sessionIdleMs: 180 * DAY_MS,

	maxFailedLogins: 8,
	failedLoginWindowMs: 10 * MINUTE_MS,

	storedWordEvents: 1000,
	storedMatches: 50,
	storedDrawnWords: 5000,
	storedSeenReports: WORD_MEMORY_LIMITS.avoid,
	profileWordEvents: 200,
	profileMatches: 30,

	maxEventsPerBatch: 500,
	maxDisplayNameLength: 24,
});
