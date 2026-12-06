import { WORD_MEMORY_LIMITS } from '@drawing-games/game-core';
import { FRESH_SIGN_IN_MS, MAX_DISPLAY_NAME_CODE_POINTS } from '@drawing-games/protocol';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const FAILED_LOGINS_THAT_LOCK_ONE_CLIENT_ADDRESS = 8;
const LOCKED_CLIENT_ADDRESSES_THAT_LOCK_THE_WHOLE_ACCOUNT = 10;
const FAILED_LOGINS_BEFORE_ONE_NETWORK_MUST_PROVE_IT_IS_A_PERSON = 3;

export const ACCOUNT_LIMITS = Object.freeze({
	pbkdf2Iterations: 100_000,
	saltBytes: 16,
	derivedKeyBytes: 32,
	tokenRandomBytes: 32,

	maxSessions: 10,
	sessionIdleMs: 180 * DAY_MS,
	/** A session ends this long after its real sign-in, however often it is used (review finding 4). */
	sessionMaxAgeMs: 60 * DAY_MS,
	/** Changing how the account signs in needs a sign-in this recent (ADR 0015). */
	freshSignInMs: FRESH_SIGN_IN_MS,
	/** Browsers that signed in successfully skip the account-wide lock (review finding 2). */
	maxKnownBrowsers: 20,
	/** A remembered browser stops skipping the account-wide lock this long after its last successful sign-in. */
	knownBrowserMaxAgeMs: 60 * DAY_MS,

	maxFailedLogins: FAILED_LOGINS_THAT_LOCK_ONE_CLIENT_ADDRESS,
	maxFailedLoginsAcrossAddresses: FAILED_LOGINS_THAT_LOCK_ONE_CLIENT_ADDRESS * LOCKED_CLIENT_ADDRESSES_THAT_LOCK_THE_WHOLE_ACCOUNT,
	failedLoginWindowMs: 10 * MINUTE_MS,
	failedLoginsBeforeHumanCheck: FAILED_LOGINS_BEFORE_ONE_NETWORK_MUST_PROVE_IT_IS_A_PERSON,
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
