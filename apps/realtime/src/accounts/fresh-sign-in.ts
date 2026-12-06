import type { MasterKey } from '@drawing-games/protocol';

import { ACCOUNT_MESSAGES, accountFailure, masterKeyNeededMessage, type AccountFailure } from './results';
import { isFreshSignIn, type StoredSession } from './session-store';

/**
 * Changing how an account signs in needs a sign-in within the last 10 minutes
 * (ADR 0015), so a stolen session token alone cannot lock the owner out.
 * Answers REAUTH_REQUIRED otherwise; the web app then asks the player to sign
 * in again, which starts a fresh session.
 */
export function requireFreshSignIn(session: Pick<StoredSession, 'authenticatedAtMs'>, nowMs = Date.now()): AccountFailure | null {
	return isFreshSignIn(session, nowMs) ? null : accountFailure('REAUTH_REQUIRED', ACCOUNT_MESSAGES.reauthNeeded);
}

/** Whether this session signed in with the account's master key within the last 10 minutes. */
export function isMasterKeySignIn(
	session: Pick<StoredSession, 'authenticatedAtMs' | 'signedInWith'>,
	masterKey: MasterKey | null,
	nowMs: number,
): boolean {
	return masterKey !== null && session.signedInWith === masterKey && isFreshSignIn(session, nowMs);
}

/**
 * Removing a way in, unlinking Google and signing out other devices (ADR 0015,
 * decision t). An account with a master key (its password, or Google when it
 * has no password) needs a sign-in WITH it within the last 10 minutes: a
 * passkey or Google sign-in of a password account is fresh but not enough, so
 * a way in a thief added cannot take the owner's away. Answers
 * MASTER_KEY_REQUIRED, which names the way in to sign in with. An account with
 * only passkeys has no master key and keeps the plain fresh sign-in rule.
 */
export function requireMasterKeySignIn(
	session: Pick<StoredSession, 'authenticatedAtMs' | 'signedInWith'>,
	masterKey: MasterKey | null,
	nowMs = Date.now(),
): AccountFailure | null {
	if (masterKey === null) return requireFreshSignIn(session, nowMs);
	return isMasterKeySignIn(session, masterKey, nowMs) ? null : accountFailure('MASTER_KEY_REQUIRED', masterKeyNeededMessage(masterKey));
}
