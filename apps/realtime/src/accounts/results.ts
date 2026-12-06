import type { AccountProfileView } from '@drawing-games/game-core';
import type { AccountErrorBody, AccountSecurityView, MasterKey, PasskeyView } from '@drawing-games/protocol';

import type { PasskeyRegistrationStart } from './passkeys';

export type AccountErrorCode = AccountErrorBody['code'];

export interface AccountFailure {
	readonly ok: false;
	readonly code: AccountErrorCode;
	readonly error: string;
	readonly retryAfterMs?: number;
}

export interface AccountSessionSuccess {
	readonly ok: true;
	readonly token: string;
	readonly profile: AccountProfileView;
}

export type AccountSessionResult = AccountSessionSuccess | AccountFailure;

export type AccountProfileResult = { readonly ok: true; readonly profile: AccountProfileView } | AccountFailure;

export type AccountSecurityResult = { readonly ok: true; readonly security: AccountSecurityView } | AccountFailure;

/** A password change, with the session's new token when the change replaced it. */
export type PasswordChangeResult = { readonly ok: true; readonly security: AccountSecurityView; readonly token?: string } | AccountFailure;

export type PasskeyRegistrationStartResult = { readonly ok: true; readonly registration: PasskeyRegistrationStart } | AccountFailure;

export type PasskeyListResult = { readonly ok: true; readonly passkeys: readonly PasskeyView[] } | AccountFailure;

export type PasskeyChangeResult =
	{ readonly ok: true; readonly passkeys: readonly PasskeyView[]; readonly security: AccountSecurityView } | AccountFailure;

/** Every passkey removed, with the session's new token. */
export type EveryPasskeyRemovedResult =
	| { readonly ok: true; readonly token: string; readonly passkeys: readonly PasskeyView[]; readonly security: AccountSecurityView }
	| AccountFailure;

export function accountFailure(code: AccountErrorCode, error: string, retryAfterMs?: number): AccountFailure {
	return retryAfterMs === undefined ? { ok: false, code, error } : { ok: false, code, error, retryAfterMs };
}

export const ACCOUNT_MESSAGES = Object.freeze({
	usernameTaken: 'That username is taken. Try another one.',
	invalidCredentials: 'That username and password don’t match.',
	unauthorized: 'You’ve been signed out. Sign in again.',
	invalidDisplayName: 'Display names need at least one visible character.',
	unkindDisplayName: 'That name isn’t allowed here. Pick a different one.',
	unkindUsernameAsName: 'That username isn’t allowed here. Pick a different one.',
	humanCheckNeeded: 'Finish the quick human check, then try again.',
	reauthNeeded: 'For your safety, sign in again to do this.',
	masterKeyPasswordNeeded: 'To do this, sign in again with your password.',
	masterKeyGoogleNeeded: 'To do this, sign in again with Google.',
	passwordLeaked: 'That password has shown up in a data leak. Pick a different one.',
	wrongCurrentPassword: 'That current password isn’t right.',
	currentPasswordMissing: 'Type your current password too.',
	passwordAddedMeanwhile: 'Your account has a password now. Use Change password instead.',
	passwordRemovedMeanwhile: 'Your account has no password now. Reload the page to add one.',
	tooManyPasswordTries: 'Too many tries. Wait a few minutes and try again.',
	passkeysOff: 'Passkeys aren’t switched on for this server yet.',
	passkeyFailed: 'That passkey didn’t work. Try again.',
	passkeyExpired: 'That took too long. Try again.',
	passkeyUnknown: 'That passkey isn’t linked to an account here. It may have been removed. Pick another one, or log in another way.',
	passkeyInUse: 'That passkey belongs to a different account.',
	passkeyAlreadyAdded: 'That passkey is already on your account.',
	passkeyGone: 'That passkey isn’t on your account any more.',
	tooManyPasskeys: 'Your account has the most passkeys it can hold. Remove one first.',
	lastSignInMethod: 'Add another way to sign in before removing this one.',
	noPasswordToRemove: 'Your account has no password.',
	noOtherSignInMethod: 'Add a passkey or Google before removing your password.',
	googleOff: 'Sign in with Google isn’t switched on for this server yet.',
	googleFailed: 'Google couldn’t confirm it’s you. Try again.',
	googleUnavailable: 'Google isn’t answering right now. Try again in a minute.',
	googleUnknown: 'We don’t know that Google account.',
	googleInUse: 'That Google account is linked to a different account.',
	googleAlreadyLinked: 'Your account already has a Google account. Unlink it first.',
	googleNotLinked: 'Your account has no Google account linked.',
	googleBusy: 'Your Google sign-in is still being saved. Try again in a moment.',
	bodyTooLarge: 'Payload too large.',
	bodyNotObject: 'Body must be a JSON object.',
	internal: 'The account server had a problem. Try again in a moment.',
});

/** The refusal of a change that needs a sign-in with the master key, naming it (decision t). */
export function masterKeyNeededMessage(masterKey: MasterKey): string {
	return masterKey === 'password' ? ACCOUNT_MESSAGES.masterKeyPasswordNeeded : ACCOUNT_MESSAGES.masterKeyGoogleNeeded;
}

/**
 * Why a display name was refused. A sign-up without a display name uses the
 * username as the name, so the message names the username then.
 */
export function displayNameRefusedMessage(problem: 'invisible' | 'unkind', nameIsTheUsername: boolean): string {
	if (problem === 'invisible') return ACCOUNT_MESSAGES.invalidDisplayName;
	return nameIsTheUsername ? ACCOUNT_MESSAGES.unkindUsernameAsName : ACCOUNT_MESSAGES.unkindDisplayName;
}

export function rateLimitedMessage(retryAfterMs: number): string {
	return `Too many sign-in attempts. Try again in ${minutesText(retryAfterMs)}.`;
}

/**
 * For a browser the account does not know, on a network that failed many
 * sign-ins on any usernames. The player may never have failed at all, so it
 * names the network and offers the ways in it does not slow.
 */
export function tooManyFailedSignInsMessage(retryAfterMs: number): string {
	return `Lots of wrong passwords came from this network. Try again in ${minutesText(retryAfterMs)}, or log in with a passkey or Google.`;
}

/**
 * For a browser the account does not know while the account-wide lock is on.
 * The player may have made one try, so it says someone else made the rest
 * and offers the ways in the lock does not slow.
 */
export function accountLockedMessage(retryAfterMs: number): string {
	return `Someone has been trying to guess this account’s password. Try again in ${minutesText(retryAfterMs)}, or log in with a passkey or Google.`;
}

export function tooManySignupsMessage(retryAfterMs: number): string {
	return `Too many new accounts from this network. Try again in ${minutesText(retryAfterMs)}.`;
}

function minutesText(retryAfterMs: number): string {
	const minutes = Math.max(1, Math.ceil(retryAfterMs / 60_000));
	return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}
