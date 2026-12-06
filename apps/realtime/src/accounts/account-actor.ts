import {
	EMPTY_ACCOUNT_STATS,
	WORD_MEMORY_LIMITS,
	type AccountProfileView,
	type MatchSummaryRecord,
	type PlayerWordMemory,
	type WordHistoryEvent,
} from '@drawing-games/game-core';
import {
	accountIdFromToken,
	changePasswordRequestSchema,
	loginRequestSchema,
	masterKeyOf,
	passkeyAuthenticationCredentialSchema,
	passkeyIdSchema,
	passkeyNicknameSchema,
	passkeyRegistrationRequestSchema,
	removePasswordRequestSchema,
	signupRequestSchema,
	usernameSchema,
	type AccountSecurityView,
	type AccountSignInMethods,
	type MasterKey,
	type PasskeyAuthenticationCredential,
	type PasskeyRegistrationRequest,
	type PasskeyView,
	type SignInWay,
} from '@drawing-games/protocol';
import { DurableObject } from 'cloudflare:workers';

import type { Env } from '../env';
import { signInPointer } from '../sign-in/sign-in-pointer';
import type { TurnstileOutcome } from '../turnstile';
import { reportUsage } from '../usage/client';
import { meterSql } from '../usage/metered-sql';
import { ACTIVE_GAP_CAP_MS, UsageTally, type UsageCounts } from '../usage/tally';
import { accountActorName } from './actor-name';
import {
	ensureWebAuthnUserId,
	insertAccount,
	readAccount,
	writeDisplayName,
	writeGoogleSub,
	writePassword,
	writeStats,
	type AccountRecord,
} from './account-store';
import type { VerifiedAccount } from './client';
import {
	createSessionToken,
	hasPassword,
	hashPassword,
	hashSessionToken,
	isSameStoredPassword,
	NO_PASSWORD,
	randomBase64Url,
	spendPasswordCheckTime,
	verifyPassword,
} from './crypto';
import { isMasterKeySignIn, requireFreshSignIn, requireMasterKeySignIn } from './fresh-sign-in';
import { isGoogleSub } from './google';
import { avoidedWordIds, insertMatch, insertWordEvents, recentMatches, recentWordEvents, wordRoleEntries } from './history-store';
import { ACCOUNT_LIMITS } from './limits';
import { describeError } from './log';
import {
	countPasskeys,
	deleteEveryPasskey,
	deletePasskey,
	findPasskey,
	findPasskeyByCredentialId,
	insertPasskey,
	listPasskeys,
	passkeyView,
	putRegistrationChallenge,
	recordPasskeyUse,
	renamePasskey,
	takeRegistrationChallenge,
} from './passkey-store';
import {
	counterWentBackwards,
	PASSKEY_LIMITS,
	passkeyNickname,
	verifyRegistration,
	verifySignIn,
	type PasskeyExpectations,
} from './passkeys';
import {
	ACCOUNT_MESSAGES,
	accountFailure,
	accountLockedMessage,
	displayNameRefusedMessage,
	rateLimitedMessage,
	tooManyFailedSignInsMessage,
	type AccountFailure,
	type AccountProfileResult,
	type AccountSecurityResult,
	type AccountSessionResult,
	type EveryPasskeyRemovedResult,
	type PasskeyChangeResult,
	type PasskeyListResult,
	type PasskeyRegistrationStartResult,
	type PasswordChangeResult,
} from './results';
import {
	accountSchemaExists,
	createAccountSchema,
	markPasskeyChallengeUsed,
	migrateAccountSchema,
	passkeyChallengeWasUsed,
} from './schema';
import {
	clearFailedLoginsOfClient,
	countLiveSessions,
	deleteSession,
	deleteSessionsOtherThan,
	failedLoginState,
	forgetBrowsersOtherThan,
	forgetExpiredFailedLogins,
	insertSession,
	isDeviceKey,
	isFreshSignIn,
	isKnownBrowser,
	markSessionSignedIn,
	newestFailedLoginAtMs,
	recordFailedLogin,
	rememberBrowser,
	replaceEverySession,
	sessionExists,
	touchSession,
	type StoredSession,
} from './session-store';
import { deriveWordMemory, foldMatchIntoStats } from './stats';
import { cleanPublicDisplayName, sanitizeMatchSummary, sanitizeWordEvent } from './validate';

export interface SignupInput {
	readonly username: string;
	readonly password: string;
	readonly displayName?: string;
}

export interface LoginInput {
	readonly username: string;
	readonly password: string;
}

export interface ChangePasswordInput {
	/** Absent when the account has no password and one is being added. */
	readonly currentPassword?: string;
	readonly newPassword: string;
	/** Also removes every passkey and the Google link in the same change (decision t). */
	readonly removeOtherWaysIn?: boolean;
}

/** Removing the password takes the password itself, typed in the same request (decision t). */
export interface RemovePasswordInput {
	readonly currentPassword: string;
}

/** The passkey sign-in challenge the Worker checked, which this account marks used. */
export interface PasskeyChallengeUse {
	readonly challengeId: string;
	readonly expiresAtMs: number;
}

/** A new account with Google as its only way in. The Worker verified `sub`. */
export interface GoogleSignupInput {
	readonly username: string;
	readonly sub: string;
}

/**
 * What the Worker learned about a request before calling the account. Outside
 * checks (Turnstile) run in the Worker, so an outside call never holds an
 * account object open; the account only reads their outcome.
 */
export interface AccountCallContext {
	/** The hashed X-Device key (device.ts), or null when the browser sent none. */
	readonly deviceKey?: string | null;
	/**
	 * Turnstile's verdict on this request's token. 'failed' also covers a
	 * missing token while Turnstile is configured; 'unverified' means
	 * Cloudflare could not answer; 'not-configured' means the owner has not
	 * switched Turnstile on.
	 */
	readonly humanCheck?: TurnstileOutcome;
	/**
	 * How long this network's budget of failed sign-ins on any usernames stays
	 * spent (password spraying), or 0. Only browsers the account does not know
	 * are refused for it.
	 */
	readonly networkSprayingForMs?: number;
}

/**
 * Which ways in besides the password this server can use right now, read by
 * the Worker from its settings (GOOGLE_CLIENT_ID, WEBAUTHN_*). A linked
 * Google account or a passkey the server has switched off cannot sign anyone
 * in, so it never counts as the way in that is left after a removal.
 */
export interface UsableSignInMethods {
	readonly google: boolean;
	readonly passkeys: boolean;
}

interface AuthenticatedSession {
	readonly account: AccountRecord;
	readonly session: StoredSession;
}

/** How long to wait before asking again while a Google link is being written. */
export const GOOGLE_CHANGE_RETRY_MS = 1_000;

const KEY_FOR_CLIENTS_THE_CALLER_DID_NOT_IDENTIFY = 'unidentified';

/**
 * For checks of the current password on forms that show no Turnstile widget
 * (changing the password): repeated failures from one network never ask for a
 * check the form cannot show. The account-wide lock refuses every caller there.
 */
const NO_HUMAN_CHECK_ON_THIS_FORM: TurnstileOutcome = 'not-configured';

export const ACCOUNT_USAGE_FLUSH_DELAY_MS = 1_000;

export const REFUSED_ACCOUNT_CALL_USAGE: Partial<UsageCounts> = Object.freeze({ doRequests: 1, activeMs: ACTIVE_GAP_CAP_MS });

export function countRefusedAccountCall(usage: UsageTally, nowMs = Date.now()): void {
	usage.add(REFUSED_ACCOUNT_CALL_USAGE, nowMs);
}

function failedLoginClientKey(clientKey: unknown): string {
	if (typeof clientKey !== 'string' || clientKey.length === 0) return KEY_FOR_CLIENTS_THE_CALLER_DID_NOT_IDENTIFY;
	return clientKey.slice(0, ACCOUNT_LIMITS.maxClientKeyLength);
}

function deviceKeyOf(context: AccountCallContext | undefined): string | null {
	return isDeviceKey(context?.deviceKey) ? context.deviceKey : null;
}

function sprayingForMsOf(context: AccountCallContext | undefined): number {
	const value = context?.networkSprayingForMs;
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.ceil(value) : 0;
}

function sprayRefusal(sprayingForMs: number): AccountFailure {
	return accountFailure('RATE_LIMITED', tooManyFailedSignInsMessage(sprayingForMs), sprayingForMs);
}

function humanCheckOf(context: AccountCallContext | undefined): TurnstileOutcome {
	const outcome = context?.humanCheck;
	return outcome === 'passed' || outcome === 'failed' || outcome === 'unverified' ? outcome : 'not-configured';
}

/**
 * A lock refusing a password change speaks about tries, not sign-ins: the
 * player is already signed in. Retry-After still says how long to wait.
 */
function passwordChangeRefusal(refusal: AccountFailure): AccountFailure {
	return refusal.code === 'RATE_LIMITED' ? { ...refusal, error: ACCOUNT_MESSAGES.tooManyPasswordTries } : refusal;
}

function servedIfOk(result: { readonly ok: boolean }): boolean {
	return result.ok;
}

function servedIfNotNull(answer: unknown): boolean {
	return answer !== null;
}

function servedIfTrue(answer: boolean): boolean {
	return answer;
}

/** The session just written in another's place, as the security view reads it. */
function newSessionRecord(tokenHash: string, nowMs: number, authenticatedAtMs: number, signedInWith: SignInWay | null): StoredSession {
	return { tokenHash, createdAtMs: nowMs, lastUsedAtMs: nowMs, authenticatedAtMs, signedInWith };
}

export class AccountActor extends DurableObject<Env> {
	private readonly usage = new UsageTally(0);
	private readonly meteredSql = meterSql(this.ctx.storage.sql, this.usage);
	private schemaReady = false;
	private flushArmed = false;
	/**
	 * The Google account a sign-up, link or unlink is writing right now, or
	 * null. Its pointer and the account row are written one after the other,
	 * so meanwhile they disagree: a Google sign-in or a link elsewhere must
	 * not take the pointer for a stale one and remove it. Kept in memory
	 * only; a restart ends the write, and the account is the truth again.
	 */
	private googleChangeUnderWay: string | null = null;
	private readonly holdsAccount = (): boolean => this.schemaReady;

	async alarm(): Promise<void> {
		return this.metered(async () => {
			if (this.account() === null) return;
			forgetExpiredFailedLogins(this.sql, Date.now());
			await this.wakeToForgetFailedLoginsWhenTheyExpire();
		}, this.holdsAccount);
	}

	async signup(input: SignupInput, context?: AccountCallContext): Promise<AccountSessionResult> {
		return this.metered(async () => {
			const parsed = signupRequestSchema.safeParse(input);
			if (!parsed.success) return accountFailure('INVALID_INPUT', 'Check the username and password and try again.');
			const { username, password } = parsed.data;
			if (!this.isNamedFor(username)) return accountFailure('INVALID_INPUT', 'That username does not belong to this account.');
			if (this.account() !== null) return accountFailure('USERNAME_TAKEN', ACCOUNT_MESSAGES.usernameTaken);

			const name = cleanPublicDisplayName(parsed.data.displayName ?? username);
			if (!name.ok) return accountFailure('INVALID_INPUT', displayNameRefusedMessage(name.problem, parsed.data.displayName === undefined));
			const displayName = name.displayName;
			const browser = deviceKeyOf(context);

			const storedPassword = await hashPassword(password);
			const token = createSessionToken(username);
			const tokenHash = await hashSessionToken(token);

			if (this.account() !== null) return accountFailure('USERNAME_TAKEN', ACCOUNT_MESSAGES.usernameTaken);
			const nowMs = Date.now();
			const record: AccountRecord = {
				username,
				displayName,
				password: storedPassword,
				createdAtMs: nowMs,
				stats: EMPTY_ACCOUNT_STATS,
				webAuthnUserId: null,
				googleSub: null,
			};
			this.ctx.storage.transactionSync(() => {
				createAccountSchema(this.sql);
				insertAccount(this.sql, record);
				insertSession(this.sql, tokenHash, nowMs, 'password');
				if (browser !== null) rememberBrowser(this.sql, browser, nowMs);
			});
			this.schemaReady = true;
			return { ok: true, token, profile: this.buildProfile(record) };
		}, servedIfOk);
	}

	/**
	 * Signs in with a password. Order matters (review findings 2 and 3):
	 * an unknown username spends the time a password check takes; the
	 * per-network lock applies to every browser; the account-wide lock skips
	 * browsers that proved the password here in the last 60 days (a passkey
	 * or Google sign-in does not count, R3-ATK-2), and every other
	 * browser waits it out, whatever the human check says (security finding
	 * LD1); a network with repeated failures must pass the human check when
	 * Turnstile is on, and an unanswered check lets it through. A network whose budget of failed sign-ins on any usernames is
	 * spent (password spraying) waits, unless the browser is one this account
	 * knows, so a sprayer on a shared address cannot shut out everyone there.
	 */
	async login(input: LoginInput, clientKey: string, context?: AccountCallContext): Promise<AccountSessionResult> {
		return this.metered(async () => {
			const parsed = loginRequestSchema.safeParse(input);
			if (!parsed.success) return accountFailure('INVALID_INPUT', 'Check the username and password and try again.');
			const account = this.account();
			if (account === null || account.username !== parsed.data.username) {
				// No account knows this browser, so it waits like an unknown one would.
				const sprayingForMs = sprayingForMsOf(context);
				if (sprayingForMs > 0) return sprayRefusal(sprayingForMs);
				await spendPasswordCheckTime(parsed.data.password);
				return accountFailure('INVALID_CREDENTIALS', ACCOUNT_MESSAGES.invalidCredentials);
			}

			const client = failedLoginClientKey(clientKey);
			const browser = deviceKeyOf(context);
			const attemptAtMs = Date.now();
			const refusal = this.signInRefusal(client, browser, humanCheckOf(context), attemptAtMs, sprayingForMsOf(context));
			if (refusal !== null) return refusal;
			recordFailedLogin(this.sql, client, attemptAtMs);
			await this.wakeToForgetFailedLoginsWhenTheyExpire();
			if (!(await verifyPassword(parsed.data.password, account.password))) {
				return accountFailure('INVALID_CREDENTIALS', ACCOUNT_MESSAGES.invalidCredentials);
			}

			const token = createSessionToken(account.username);
			const tokenHash = await hashSessionToken(token);
			// Other calls run while the password is being checked. If the password
			// changed meanwhile, the change already signed every other session out,
			// and a session made from the old password must not slip in after it.
			const current = this.account();
			if (current === null || !isSameStoredPassword(current.password, account.password)) {
				return accountFailure('INVALID_CREDENTIALS', ACCOUNT_MESSAGES.invalidCredentials);
			}
			const signedInAtMs = Date.now();
			clearFailedLoginsOfClient(this.sql, client);
			insertSession(this.sql, tokenHash, signedInAtMs, 'password');
			if (browser !== null) rememberBrowser(this.sql, browser, signedInAtMs);
			return { ok: true, token, profile: this.buildProfile(current) };
		}, servedIfOk);
	}

	async logout(token: string): Promise<boolean> {
		return this.metered(async () => {
			const account = await this.authenticate(token);
			if (account === null) return false;
			deleteSession(this.sql, await hashSessionToken(token));
			return true;
		}, servedIfTrue);
	}

	async getProfile(token: string): Promise<AccountProfileView | null> {
		return this.metered(async () => {
			const account = await this.authenticate(token);
			return account === null ? null : this.buildProfile(account);
		}, servedIfNotNull);
	}

	async updateDisplayName(token: string, displayName: string): Promise<AccountProfileResult> {
		return this.metered(async () => {
			const account = await this.authenticate(token);
			if (account === null) return accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
			const name = typeof displayName === 'string' ? cleanPublicDisplayName(displayName) : null;
			if (name === null) return accountFailure('INVALID_INPUT', ACCOUNT_MESSAGES.invalidDisplayName);
			if (!name.ok) return accountFailure('INVALID_INPUT', displayNameRefusedMessage(name.problem, false));
			writeDisplayName(this.sql, name.displayName);
			return { ok: true, profile: this.buildProfile({ ...account, displayName: name.displayName }) };
		}, servedIfOk);
	}

	/** How the account signs in, how many sessions are signed in, and whether this one is fresh. */
	async security(token: string): Promise<AccountSecurityResult> {
		return this.metered(async () => {
			const signedIn = await this.authenticateSession(token);
			if (signedIn === null) return accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
			return { ok: true, security: this.securityView(signedIn, Date.now()) };
		}, servedIfOk);
	}

	/**
	 * Sets a new password after checking the current one (ADR 0015, decision
	 * t). Every session ends, this one too, and this caller gets a new token in
	 * its place (security finding F2), so a thief holding a copy of the old
	 * token loses it; only this browser stays known. The new session counts as
	 * a fresh sign-in with the password, the master key, because the player
	 * just typed it. With `removeOtherWaysIn` every passkey and the Google link
	 * go in the same transaction, so one step leaves only the new password.
	 *
	 * A wrong current password counts as a failed sign-in, and the same locks
	 * apply as at sign-in, so a stolen session cannot guess the password faster
	 * than the sign-in form allows. Every caller here waits out the
	 * account-wide lock, even a browser the account knows: the browser id sits
	 * in the same storage as the session token, so a stolen session would
	 * otherwise skip the lock and guess from as many networks as it can reach
	 * (decision s). This form has no human check. The leaked-password check
	 * runs in the Worker first.
	 *
	 * An account with no password adds one instead: that needs a fresh
	 * sign-in, with Google when Google is the master key, checks no current
	 * password, keeps this session, which then counts as a password sign-in,
	 * and signs nobody out. A request that sends a current password to such an
	 * account is refused instead, since it came from a page that still showed
	 * a password (LD-R3-1).
	 */
	async changePassword(
		token: string,
		input: ChangePasswordInput,
		clientKey: string,
		context?: AccountCallContext,
	): Promise<PasswordChangeResult> {
		return this.metered(async () => {
			const signedIn = await this.authenticateSession(token);
			if (signedIn === null) return accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
			const parsed = changePasswordRequestSchema.safeParse(input);
			if (!parsed.success) return accountFailure('INVALID_INPUT', 'Check the passwords and try again.');
			const { currentPassword, newPassword, removeOtherWaysIn = false } = parsed.data;
			// A change that sends the current password (and the box, which needs
			// it) was made on a page from before the password was removed: adding
			// one instead would drop the box and sign nobody out while that page
			// said it had (live-data review, LD-R3-1).
			if (!hasPassword(signedIn.account.password)) {
				return currentPassword === undefined
					? this.addPassword(signedIn, newPassword)
					: accountFailure('INVALID_INPUT', ACCOUNT_MESSAGES.passwordRemovedMeanwhile);
			}
			if (currentPassword === undefined) return accountFailure('INVALID_INPUT', ACCOUNT_MESSAGES.currentPasswordMissing);

			const client = failedLoginClientKey(clientKey);
			const wrong = await this.checkCurrentPassword(signedIn.account, currentPassword, client);
			if (wrong !== null) return wrong;
			const storedPassword = await hashPassword(newPassword);
			const newToken = createSessionToken(signedIn.account.username);
			const newTokenHash = await hashSessionToken(newToken);

			// Other calls ran while hashing: this session may have ended (another
			// change replaced every session), or the password been removed.
			const current = this.account();
			if (current === null || !sessionExists(this.sql, signedIn.session.tokenHash)) {
				return accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
			}
			if (!isSameStoredPassword(current.password, signedIn.account.password)) {
				return accountFailure('WRONG_PASSWORD', ACCOUNT_MESSAGES.wrongCurrentPassword);
			}
			const browser = deviceKeyOf(context);
			const changedAtMs = Date.now();
			const removed = this.ctx.storage.transactionSync(() => {
				writePassword(this.sql, storedPassword);
				clearFailedLoginsOfClient(this.sql, client);
				const passkeys = removeOtherWaysIn ? deleteEveryPasskey(this.sql) : [];
				if (removeOtherWaysIn) writeGoogleSub(this.sql, null);
				replaceEverySession(this.sql, newTokenHash, changedAtMs, 'password');
				forgetBrowsersOtherThan(this.sql, browser);
				if (browser !== null) rememberBrowser(this.sql, browser, changedAtMs);
				return { passkeys, googleSub: removeOtherWaysIn ? current.googleSub : null };
			});
			await this.unlinkPointersOf(removed.passkeys, removed.googleSub, current.username);
			const session = newSessionRecord(newTokenHash, changedAtMs, changedAtMs, 'password');
			return { ok: true, token: newToken, security: this.currentSecurityView(session, current, Date.now()) };
		}, servedIfOk);
	}

	/**
	 * Ends every session but this one. Needs a sign-in with the master key
	 * within 10 minutes (decision t), so a way in a thief added cannot sign
	 * the owner out.
	 */
	async signOutOthers(token: string, context?: AccountCallContext): Promise<AccountSecurityResult> {
		return this.metered(async () => {
			const signedIn = await this.authenticateSession(token);
			if (signedIn === null) return accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
			const nowMs = Date.now();
			const stale = requireMasterKeySignIn(signedIn.session, this.masterKey(signedIn.account), nowMs);
			if (stale !== null) return stale;
			const browser = deviceKeyOf(context);
			this.ctx.storage.transactionSync(() => {
				deleteSessionsOtherThan(this.sql, signedIn.session.tokenHash);
				forgetBrowsersOtherThan(this.sql, browser);
			});
			return { ok: true, security: this.currentSecurityView(signedIn.session, signedIn.account, nowMs) };
		}, servedIfOk);
	}

	/**
	 * Starts adding a passkey: needs a fresh sign-in (ADR 0015). The account
	 * gets its random WebAuthn user id the first time, never its username. The
	 * challenge is kept for this session only, single use, for five minutes; a
	 * new request replaces it. The Worker turns this into the browser's options.
	 */
	async startPasskeyRegistration(token: string): Promise<PasskeyRegistrationStartResult> {
		return this.metered(async () => {
			const signedIn = await this.authenticateSession(token);
			if (signedIn === null) return accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
			const nowMs = Date.now();
			const stale = requireFreshSignIn(signedIn.session, nowMs);
			if (stale !== null) return stale;
			const existing = listPasskeys(this.sql);
			if (existing.length >= PASSKEY_LIMITS.maxPerAccount) return accountFailure('INVALID_INPUT', ACCOUNT_MESSAGES.tooManyPasskeys);
			const challenge = randomBase64Url(PASSKEY_LIMITS.challengeBytes);
			const userId = this.ctx.storage.transactionSync(() => {
				putRegistrationChallenge(this.sql, challenge, signedIn.session.tokenHash, nowMs + PASSKEY_LIMITS.challengeTtlMs);
				return ensureWebAuthnUserId(this.sql, randomBase64Url(PASSKEY_LIMITS.userIdBytes));
			});
			return {
				ok: true,
				registration: {
					username: signedIn.account.username,
					displayName: signedIn.account.displayName,
					userId,
					challenge,
					existing: existing.map(({ credentialId, transports }) => ({ credentialId, transports })),
				},
			};
		}, servedIfOk);
	}

	/**
	 * Finishes adding a passkey. Its pointer is linked to this account first,
	 * and a passkey linked to another account is refused. Only then does the
	 * account store it, after checking again what may have changed meanwhile.
	 */
	async registerPasskey(token: string, input: PasskeyRegistrationRequest, expected: PasskeyExpectations): Promise<PasskeyChangeResult> {
		return this.metered(async () => {
			const signedIn = await this.authenticateSession(token);
			if (signedIn === null) return accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
			const parsed = passkeyRegistrationRequestSchema.safeParse(input);
			if (!parsed.success) return accountFailure('INVALID_INPUT', ACCOUNT_MESSAGES.passkeyFailed);
			const tokenHash = signedIn.session.tokenHash;
			const challenge = takeRegistrationChallenge(this.sql, tokenHash, Date.now());
			if (challenge === null) return accountFailure('PASSKEY_FAILED', ACCOUNT_MESSAGES.passkeyExpired);
			const verified = await verifyRegistration(parsed.data.credential, challenge, expected);
			if (verified === null) return accountFailure('PASSKEY_FAILED', ACCOUNT_MESSAGES.passkeyFailed);
			const refused = this.passkeyAdditionRefusal(verified.credentialId);
			if (refused !== null) return refused;

			const username = signedIn.account.username;
			const link = await signInPointer(this.env, 'passkey', verified.credentialId).link(username);
			if (link === 'linked-elsewhere') return accountFailure('PASSKEY_IN_USE', ACCOUNT_MESSAGES.passkeyInUse);
			// Other calls ran while linking: this session may have ended, or a
			// passkey may have been added.
			const refusedNow = sessionExists(this.sql, tokenHash)
				? this.passkeyAdditionRefusal(verified.credentialId)
				: accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
			if (refusedNow !== null) {
				if (link === 'linked' && findPasskeyByCredentialId(this.sql, verified.credentialId) === null) {
					await this.unlinkPasskeyPointer(verified.credentialId, username);
				}
				return refusedNow;
			}
			const nowMs = Date.now();
			const passkeyId = randomBase64Url(PASSKEY_LIMITS.passkeyIdBytes);
			insertPasskey(this.sql, {
				id: passkeyId,
				credentialId: verified.credentialId,
				publicKey: verified.publicKey,
				counter: verified.counter,
				transports: verified.transports,
				deviceType: verified.deviceType,
				backedUp: verified.backedUp,
				nickname: passkeyNickname(parsed.data.nickname),
				createdAtMs: nowMs,
				lastUsedAtMs: null,
			});
			return { ok: true, passkeys: this.passkeyViews(), security: this.currentSecurityView(signedIn.session, signedIn.account, nowMs) };
		}, servedIfOk);
	}

	async listPasskeys(token: string): Promise<PasskeyListResult> {
		return this.metered(async () => {
			const signedIn = await this.authenticateSession(token);
			if (signedIn === null) return accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
			return { ok: true, passkeys: this.passkeyViews() };
		}, servedIfOk);
	}

	/** A new name only changes what the owner sees, so it needs no fresh sign-in. */
	async renamePasskey(token: string, passkeyId: string, nickname: string): Promise<PasskeyChangeResult> {
		return this.metered(async () => {
			const signedIn = await this.authenticateSession(token);
			if (signedIn === null) return accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
			const name = passkeyNicknameSchema.safeParse(nickname);
			if (!passkeyIdSchema.safeParse(passkeyId).success || !name.success) {
				return accountFailure('INVALID_INPUT', 'Give the passkey a name of up to 40 characters.');
			}
			if (findPasskey(this.sql, passkeyId) === null) return accountFailure('NOT_FOUND', ACCOUNT_MESSAGES.passkeyGone);
			renamePasskey(this.sql, passkeyId, passkeyNickname(name.data));
			return { ok: true, passkeys: this.passkeyViews(), security: this.securityView(signedIn, Date.now()) };
		}, servedIfOk);
	}

	/**
	 * Removes a passkey: needs a sign-in with the master key within 10 minutes
	 * (any sign-in for an account with only passkeys, decision t) and never
	 * removes the last way to sign in that this server can use. Like a password change, it signs
	 * out every other session and forgets every other browser, since the
	 * passkey may be on a lost phone; this session stays. The account forgets
	 * the passkey first, then its pointer goes.
	 */
	async removePasskey(
		token: string,
		passkeyId: string,
		usable: UsableSignInMethods,
		context?: AccountCallContext,
	): Promise<PasskeyChangeResult> {
		return this.metered(async () => {
			const signedIn = await this.authenticateSession(token);
			if (signedIn === null) return accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
			const nowMs = Date.now();
			const stale = requireMasterKeySignIn(signedIn.session, this.masterKey(signedIn.account), nowMs);
			if (stale !== null) return stale;
			const passkey = passkeyIdSchema.safeParse(passkeyId).success ? findPasskey(this.sql, passkeyId) : null;
			if (passkey === null) return accountFailure('NOT_FOUND', ACCOUNT_MESSAGES.passkeyGone);
			if (this.wouldLeaveNoSignInMethod('passkey', usable)) {
				return accountFailure('LAST_SIGN_IN_METHOD', ACCOUNT_MESSAGES.lastSignInMethod);
			}
			this.ctx.storage.transactionSync(() => {
				deletePasskey(this.sql, passkey.id);
				this.signOutEverywhereElse(signedIn.session.tokenHash, deviceKeyOf(context));
			});
			await this.unlinkPasskeyPointer(passkey.credentialId, signedIn.account.username);
			return {
				ok: true,
				passkeys: this.passkeyViews(),
				security: this.currentSecurityView(signedIn.session, signedIn.account, Date.now()),
			};
		}, servedIfOk);
	}

	/**
	 * Removes every passkey at once (decision t): for an account whose master
	 * key is Google, the step the password change's box is for a password
	 * account. Needs a sign-in with the master key within 10 minutes and never
	 * removes the last way in this server can use. Like the box, it signs out
	 * every other session, forgets every other browser, and gives this caller
	 * a new token in its place, keeping this session's sign-in.
	 */
	async removeEveryPasskey(token: string, usable: UsableSignInMethods, context?: AccountCallContext): Promise<EveryPasskeyRemovedResult> {
		return this.metered(async () => {
			const signedIn = await this.authenticateSession(token);
			if (signedIn === null) return accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
			const newToken = createSessionToken(signedIn.account.username);
			const newTokenHash = await hashSessionToken(newToken);
			// Everything from here to the write runs with no await, on the account as it is now.
			const current = this.account();
			if (current === null || !sessionExists(this.sql, signedIn.session.tokenHash)) {
				return accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
			}
			const nowMs = Date.now();
			const stale = requireMasterKeySignIn(signedIn.session, this.masterKey(current), nowMs);
			if (stale !== null) return stale;
			if (countPasskeys(this.sql) > 0 && this.wouldLeaveNoSignInMethod('every-passkey', usable)) {
				return accountFailure('LAST_SIGN_IN_METHOD', ACCOUNT_MESSAGES.lastSignInMethod);
			}
			const { session } = signedIn;
			const removed = this.ctx.storage.transactionSync(() => {
				const credentialIds = deleteEveryPasskey(this.sql);
				replaceEverySession(this.sql, newTokenHash, nowMs, session.signedInWith, session.authenticatedAtMs);
				forgetBrowsersOtherThan(this.sql, deviceKeyOf(context));
				return credentialIds;
			});
			await this.unlinkPointersOf(removed, null, current.username);
			const replaced = newSessionRecord(newTokenHash, nowMs, session.authenticatedAtMs, session.signedInWith);
			return {
				ok: true,
				token: newToken,
				passkeys: this.passkeyViews(),
				security: this.currentSecurityView(replaced, current, Date.now()),
			};
		}, servedIfOk);
	}

	/**
	 * Removes the password once a passkey (or Google) can sign in instead,
	 * which leaves nothing to guess (ADR 0015). Only the current password,
	 * typed in this same request, can remove it (decision t): a passkey or
	 * Google sign-in, however fresh, never takes the password away. The check
	 * follows the same locks as changing the password, and typing it counts as
	 * a fresh sign-in. The other way in must be one this server has switched
	 * on. Like a password change, it signs out every other session and forgets
	 * every other browser; this session stays.
	 */
	async removePassword(
		token: string,
		input: RemovePasswordInput,
		usable: UsableSignInMethods,
		clientKey: string,
		context?: AccountCallContext,
	): Promise<AccountSecurityResult> {
		return this.metered(async () => {
			const signedIn = await this.authenticateSession(token);
			if (signedIn === null) return accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
			if (!hasPassword(signedIn.account.password)) return accountFailure('INVALID_INPUT', ACCOUNT_MESSAGES.noPasswordToRemove);
			const parsed = removePasswordRequestSchema.safeParse(input);
			if (!parsed.success) return accountFailure('INVALID_INPUT', ACCOUNT_MESSAGES.currentPasswordMissing);
			if (this.wouldLeaveNoSignInMethod('password', usable)) {
				return accountFailure('LAST_SIGN_IN_METHOD', ACCOUNT_MESSAGES.noOtherSignInMethod);
			}
			const client = failedLoginClientKey(clientKey);
			const wrong = await this.checkCurrentPassword(signedIn.account, parsed.data.currentPassword, client);
			if (wrong !== null) return wrong;

			// Other calls ran during the check: this session may have ended, the
			// password changed, or the other way in been removed.
			const current = this.account();
			if (current === null || !sessionExists(this.sql, signedIn.session.tokenHash)) {
				return accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
			}
			if (!isSameStoredPassword(current.password, signedIn.account.password)) {
				return accountFailure('WRONG_PASSWORD', ACCOUNT_MESSAGES.wrongCurrentPassword);
			}
			if (this.wouldLeaveNoSignInMethod('password', usable)) {
				return accountFailure('LAST_SIGN_IN_METHOD', ACCOUNT_MESSAGES.noOtherSignInMethod);
			}
			this.ctx.storage.transactionSync(() => {
				writePassword(this.sql, NO_PASSWORD);
				clearFailedLoginsOfClient(this.sql, client);
				this.signOutEverywhereElse(signedIn.session.tokenHash, deviceKeyOf(context));
			});
			return { ok: true, security: this.currentSecurityView(signedIn.session, current, Date.now()) };
		}, servedIfOk);
	}

	/**
	 * Signs in with a passkey the Worker found through its pointer. The Worker
	 * checked the signed challenge; this account accepts each challenge once.
	 * NOT_FOUND means this account does not list the passkey, and the Worker
	 * removes the stale pointer.
	 *
	 * It remembers no browser: only a browser that proved the password skips
	 * the account-wide lock, so a thief's passkey cannot sign in with 20
	 * invented browser ids and push every browser the owner uses out of the
	 * list (third master-key review, R3-ATK-2). The fourth argument is no
	 * longer read; it stays so that a Worker and an account object on
	 * different versions during a deploy still agree on where `use` is.
	 */
	async signInWithPasskey(
		credential: PasskeyAuthenticationCredential,
		challenge: string,
		expected: PasskeyExpectations,
		_unusedContext: AccountCallContext | undefined,
		use: PasskeyChallengeUse,
	): Promise<AccountSessionResult> {
		return this.metered(async () => {
			const parsed = passkeyAuthenticationCredentialSchema.safeParse(credential);
			if (!parsed.success || typeof challenge !== 'string' || typeof use?.challengeId !== 'string' || !Number.isFinite(use.expiresAtMs)) {
				return accountFailure('INVALID_INPUT', ACCOUNT_MESSAGES.passkeyFailed);
			}
			const account = this.account();
			const stored = account === null ? null : findPasskeyByCredentialId(this.sql, parsed.data.id);
			if (account === null || stored === null) return accountFailure('NOT_FOUND', ACCOUNT_MESSAGES.passkeyUnknown);
			if (passkeyChallengeWasUsed(this.sql, use.challengeId)) return accountFailure('PASSKEY_FAILED', ACCOUNT_MESSAGES.passkeyExpired);
			// A passkey made for this account carries its WebAuthn user id.
			const userHandle = parsed.data.response.userHandle;
			if (userHandle && userHandle !== account.webAuthnUserId) return accountFailure('PASSKEY_FAILED', ACCOUNT_MESSAGES.passkeyFailed);
			const verified = await verifySignIn(parsed.data, stored, challenge, expected);
			if (verified === null) return accountFailure('PASSKEY_FAILED', ACCOUNT_MESSAGES.passkeyFailed);
			const token = createSessionToken(account.username);
			const tokenHash = await hashSessionToken(token);

			// Other calls ran meanwhile: the passkey may be gone, or another
			// sign-in may have moved its counter on.
			const current = this.account();
			const passkey = findPasskeyByCredentialId(this.sql, stored.credentialId);
			if (current === null || passkey === null) return accountFailure('NOT_FOUND', ACCOUNT_MESSAGES.passkeyUnknown);
			if (counterWentBackwards(passkey.counter, verified.counter)) return accountFailure('PASSKEY_FAILED', ACCOUNT_MESSAGES.passkeyFailed);
			// Another sign-in with the same answer may have finished meanwhile.
			if (passkeyChallengeWasUsed(this.sql, use.challengeId)) return accountFailure('PASSKEY_FAILED', ACCOUNT_MESSAGES.passkeyExpired);
			const signedInAtMs = Date.now();
			this.ctx.storage.transactionSync(() => {
				markPasskeyChallengeUsed(this.sql, use.challengeId, use.expiresAtMs, signedInAtMs);
				recordPasskeyUse(this.sql, passkey.id, { counter: verified.counter, backedUp: verified.backedUp, atMs: signedInAtMs });
				insertSession(this.sql, tokenHash, signedInAtMs, 'passkey');
			});
			return { ok: true, token, profile: this.buildProfile(current) };
		}, servedIfOk);
	}

	/**
	 * Makes an account whose only way in is the Google account the Worker
	 * verified (ADR 0015), under the same username and display-name rules as
	 * sign-up. The Google pointer is linked first and the account written
	 * second; a pointer already linked to another account refuses. It
	 * remembers no browser, as a Google sign-in does not (R3-ATK-2).
	 */
	async signupWithGoogle(input: GoogleSignupInput): Promise<AccountSessionResult> {
		return this.metered(async () => {
			const parsed = usernameSchema.safeParse(input?.username);
			if (!parsed.success || !isGoogleSub(input.sub)) return accountFailure('INVALID_INPUT', 'Check the username and try again.');
			const username = parsed.data;
			const sub = input.sub;
			if (!this.isNamedFor(username)) return accountFailure('INVALID_INPUT', 'That username does not belong to this account.');
			if (this.account() !== null) return accountFailure('USERNAME_TAKEN', ACCOUNT_MESSAGES.usernameTaken);
			const name = cleanPublicDisplayName(username);
			if (!name.ok) return accountFailure('INVALID_INPUT', displayNameRefusedMessage(name.problem, true));
			return this.whileWritingGoogle(sub, async () => {
				const token = createSessionToken(username);
				const tokenHash = await hashSessionToken(token);
				if (this.account() !== null) return accountFailure('USERNAME_TAKEN', ACCOUNT_MESSAGES.usernameTaken);

				const link = await signInPointer(this.env, 'google', sub).link(username);
				if (link === 'linked-elsewhere') return accountFailure('GOOGLE_IN_USE', ACCOUNT_MESSAGES.googleInUse);
				// Other calls ran while linking: someone may have taken the username.
				if (this.account() !== null) {
					if (this.account()?.googleSub !== sub) await this.unlinkGooglePointer(sub, username);
					return accountFailure('USERNAME_TAKEN', ACCOUNT_MESSAGES.usernameTaken);
				}
				const nowMs = Date.now();
				const record: AccountRecord = {
					username,
					displayName: name.displayName,
					password: NO_PASSWORD,
					createdAtMs: nowMs,
					stats: EMPTY_ACCOUNT_STATS,
					webAuthnUserId: null,
					googleSub: sub,
				};
				this.ctx.storage.transactionSync(() => {
					createAccountSchema(this.sql);
					insertAccount(this.sql, record);
					insertSession(this.sql, tokenHash, nowMs, 'google');
				});
				this.schemaReady = true;
				return { ok: true, token, profile: this.buildProfile(record) };
			});
		}, servedIfOk);
	}

	/**
	 * Signs in with a Google account the Worker verified and found through its
	 * pointer. NOT_FOUND means this account does not list it, and the Worker
	 * removes the stale pointer. The new session counts as a fresh sign-in.
	 * Like a passkey sign-in it remembers no browser (R3-ATK-2): a thief's
	 * linked Google account must not push the owner's browsers out.
	 */
	async signInWithGoogle(sub: string): Promise<AccountSessionResult> {
		return this.metered(async () => {
			if (!isGoogleSub(sub)) return accountFailure('INVALID_INPUT', ACCOUNT_MESSAGES.googleFailed);
			const account = this.account();
			if (account === null || account.googleSub !== sub) return this.googleNotListed(sub);
			const token = createSessionToken(account.username);
			const tokenHash = await hashSessionToken(token);
			// Other calls ran meanwhile: Google may have been unlinked.
			const current = this.account();
			if (current === null || current.googleSub !== sub) return this.googleNotListed(sub);
			insertSession(this.sql, tokenHash, Date.now(), 'google');
			return { ok: true, token, profile: this.buildProfile(current) };
		}, servedIfOk);
	}

	/**
	 * Whether this account lists the Google account, or is writing it right
	 * now: the Worker's check of a pointer it found, before removing it.
	 */
	async listsGoogle(sub: string): Promise<boolean> {
		return this.metered(
			async () => isGoogleSub(sub) && (this.account()?.googleSub === sub || this.googleChangeUnderWay === sub),
			this.holdsAccount,
		);
	}

	/**
	 * Adds the Google account the Worker verified to this account. Needs a
	 * fresh sign-in (ADR 0015). An account holds one Google account; linking
	 * the one it has already is a no-op. The pointer is linked first, and a
	 * Google account linked to another account is refused.
	 */
	async linkGoogle(token: string, sub: string): Promise<AccountSecurityResult> {
		return this.metered(async () => {
			const signedIn = await this.authenticateSession(token);
			if (signedIn === null) return accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
			if (!isGoogleSub(sub)) return accountFailure('INVALID_INPUT', ACCOUNT_MESSAGES.googleFailed);
			const stale = requireFreshSignIn(signedIn.session, Date.now());
			if (stale !== null) return stale;
			const refused = this.googleLinkRefusal(sub);
			if (refused === 'already-linked') return { ok: true, security: this.securityView(signedIn, Date.now()) };
			if (refused !== null) return refused;

			const { tokenHash } = signedIn.session;
			const username = signedIn.account.username;
			return this.whileWritingGoogle(sub, async () => {
				const link = await signInPointer(this.env, 'google', sub).link(username);
				if (link === 'linked-elsewhere') return accountFailure('GOOGLE_IN_USE', ACCOUNT_MESSAGES.googleInUse);
				// Other calls ran while linking: this session may have ended, or
				// another Google account may have been linked.
				const refusedNow = sessionExists(this.sql, tokenHash)
					? this.googleLinkRefusal(sub)
					: accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
				if (refusedNow !== null && refusedNow !== 'already-linked') {
					if (this.account()?.googleSub !== sub) await this.unlinkGooglePointer(sub, username);
					return refusedNow;
				}
				if (refusedNow === null) writeGoogleSub(this.sql, sub);
				return { ok: true, security: this.currentSecurityView(signedIn.session, signedIn.account, Date.now()) };
			});
		}, servedIfOk);
	}

	/**
	 * Removes Google from this account: needs a sign-in with the master key
	 * within 10 minutes (decision t), so a Google account a thief linked to a
	 * password account cannot unlink itself, and never removes the last way to
	 * sign in that this server can use. Like removing
	 * a passkey (decision d), it signs out every other session and forgets
	 * every other browser, since the Google account may be in someone else's
	 * hands; this session stays. The account forgets it first, then its
	 * pointer goes.
	 */
	async unlinkGoogle(token: string, usable: UsableSignInMethods, context?: AccountCallContext): Promise<AccountSecurityResult> {
		return this.metered(async () => {
			const signedIn = await this.authenticateSession(token);
			if (signedIn === null) return accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
			const nowMs = Date.now();
			const stale = requireMasterKeySignIn(signedIn.session, this.masterKey(signedIn.account), nowMs);
			if (stale !== null) return stale;
			const sub = (this.account() ?? signedIn.account).googleSub;
			if (sub === null) return accountFailure('NOT_FOUND', ACCOUNT_MESSAGES.googleNotLinked);
			if (this.wouldLeaveNoSignInMethod('google', usable)) {
				return accountFailure('LAST_SIGN_IN_METHOD', ACCOUNT_MESSAGES.lastSignInMethod);
			}
			return this.whileWritingGoogle(sub, async () => {
				this.ctx.storage.transactionSync(() => {
					writeGoogleSub(this.sql, null);
					this.signOutEverywhereElse(signedIn.session.tokenHash, deviceKeyOf(context));
				});
				await this.unlinkGooglePointer(sub, signedIn.account.username);
				return { ok: true, security: this.currentSecurityView(signedIn.session, signedIn.account, Date.now()) };
			});
		}, servedIfOk);
	}

	async verifySession(token: string): Promise<VerifiedAccount | null> {
		return this.metered(async () => {
			const account = await this.authenticate(token);
			if (account === null) return null;
			return {
				accountId: account.username,
				displayName: account.displayName,
				memory: this.wordMemory(),
			};
		}, servedIfNotNull);
	}

	async recordWords(events: readonly WordHistoryEvent[]): Promise<number> {
		return this.metered(async () => {
			const account = this.account();
			if (account === null) return 0;
			const valid = events.slice(0, ACCOUNT_LIMITS.maxEventsPerBatch).flatMap((event) => {
				const clean = sanitizeWordEvent(event);
				return clean === null ? [] : [clean];
			});
			if (valid.length === 0) return 0;
			return this.ctx.storage.transactionSync(() => {
				const outcome = insertWordEvents(this.sql, valid);
				if (outcome.newlyDrawn > 0) {
					writeStats(this.sql, { ...account.stats, distinctWordsDrawn: account.stats.distinctWordsDrawn + outcome.newlyDrawn });
				}
				return outcome.inserted;
			});
		}, this.holdsAccount);
	}

	async recordMatch(summary: MatchSummaryRecord): Promise<boolean> {
		return this.metered(async () => {
			const account = this.account();
			const valid = sanitizeMatchSummary(summary);
			if (account === null || valid === null) return false;
			return this.ctx.storage.transactionSync(() => {
				if (!insertMatch(this.sql, valid)) return false;
				writeStats(this.sql, foldMatchIntoStats(account.stats, valid));
				return true;
			});
		}, this.holdsAccount);
	}

	private get sql(): SqlStorage {
		return this.meteredSql;
	}

	private async metered<T>(call: () => Promise<T>, served: (answer: T) => boolean): Promise<T> {
		let wasServed = false;
		try {
			const answer = await call();
			wasServed = served(answer);
			return answer;
		} finally {
			this.meterCall(wasServed);
		}
	}

	private meterCall(served: boolean): void {
		const nowMs = Date.now();
		if (served) this.usage.count('doRequest', nowMs);
		else this.usage.add({}, nowMs);
		if (this.flushArmed || !(served || this.holdsRowsWritten())) return;
		this.flushArmed = true;
		this.ctx.waitUntil(scheduler.wait(ACCOUNT_USAGE_FLUSH_DELAY_MS).then(() => this.flushUsage()));
	}

	private holdsRowsWritten(): boolean {
		return this.usage.pending().some(({ counts }) => counts.rowsWritten > 0);
	}

	private flushUsage(): Promise<void> {
		this.flushArmed = false;
		const nowMs = Date.now();
		this.usage.add({ activeMs: ACCOUNT_USAGE_FLUSH_DELAY_MS }, nowMs);
		return reportUsage(this.env, this.usage.takeReport(nowMs, true));
	}

	private async wakeToForgetFailedLoginsWhenTheyExpire(): Promise<void> {
		const newestAtMs = newestFailedLoginAtMs(this.sql);
		if (newestAtMs === null) return;
		const firstMomentEveryFailureHasExpiredMs = newestAtMs + ACCOUNT_LIMITS.failedLoginWindowMs;
		this.usage.add({ rowsWritten: 1 }, Date.now());
		await this.ctx.storage.setAlarm(firstMomentEveryFailureHasExpiredMs);
	}

	private account(): AccountRecord | null {
		if (!this.schemaReady) {
			this.schemaReady = accountSchemaExists(this.sql);
			if (this.schemaReady) migrateAccountSchema(this.sql, Date.now());
		}
		return this.schemaReady ? readAccount(this.sql) : null;
	}

	private wordMemory(): PlayerWordMemory {
		return deriveWordMemory(avoidedWordIds(this.sql, WORD_MEMORY_LIMITS.avoid), wordRoleEntries(this.sql));
	}

	private isNamedFor(username: string): boolean {
		const name = this.ctx.id.name;
		return name === undefined || name === accountActorName(username);
	}

	private async authenticate(token: string): Promise<AccountRecord | null> {
		return (await this.authenticateSession(token))?.account ?? null;
	}

	private async authenticateSession(token: string): Promise<AuthenticatedSession | null> {
		const account = this.account();
		if (account === null || typeof token !== 'string' || accountIdFromToken(token) !== account.username) return null;
		const session = touchSession(this.sql, await hashSessionToken(token), Date.now());
		if (session === null) return null;
		const current = this.account();
		return current === null ? null : { account: current, session };
	}

	/**
	 * Why a sign-in attempt may not even try its password, or null when it
	 * may. See login() for the rules. The account-wide lock lets no unknown
	 * browser through, even one that passed the human check: solving checks
	 * from many networks must not turn the lock back into guessing, and a
	 * budget of tries kept anywhere but in the failed_logins rows would reset
	 * whenever the object leaves memory (security finding LD1). Passkeys and
	 * Google never pass through here, so the owner still has those.
	 */
	private signInRefusal(
		client: string,
		browser: string | null,
		humanCheck: TurnstileOutcome,
		nowMs: number,
		sprayingForMs = 0,
	): AccountFailure | null {
		const state = failedLoginState(this.sql, client, nowMs);
		if (state.networkLockedForMs !== null) {
			return accountFailure('RATE_LIMITED', rateLimitedMessage(state.networkLockedForMs), state.networkLockedForMs);
		}
		const knownBrowser = browser !== null && isKnownBrowser(this.sql, browser, nowMs);
		if (sprayingForMs > 0 && !knownBrowser) return sprayRefusal(sprayingForMs);
		if (state.accountLockedForMs !== null && !knownBrowser) {
			return accountFailure('RATE_LIMITED', accountLockedMessage(state.accountLockedForMs), state.accountLockedForMs);
		}
		if (state.networkFailures >= ACCOUNT_LIMITS.failedLoginsBeforeHumanCheck && humanCheck === 'failed') {
			return accountFailure('TURNSTILE_REQUIRED', ACCOUNT_MESSAGES.humanCheckNeeded);
		}
		return null;
	}

	/**
	 * Checks a current password typed in a change: changing or removing the
	 * password. A wrong one counts as a failed sign-in, and every caller waits
	 * out the account-wide lock, even a browser the account knows (decision s).
	 * Null when it is right.
	 */
	private async checkCurrentPassword(account: AccountRecord, typed: string, client: string): Promise<AccountFailure | null> {
		const attemptAtMs = Date.now();
		// No browser here: a known browser must not skip the account-wide lock on these forms.
		const refusal = this.signInRefusal(client, null, NO_HUMAN_CHECK_ON_THIS_FORM, attemptAtMs);
		if (refusal !== null) return passwordChangeRefusal(refusal);
		recordFailedLogin(this.sql, client, attemptAtMs);
		await this.wakeToForgetFailedLoginsWhenTheyExpire();
		return (await verifyPassword(typed, account.password)) ? null : accountFailure('WRONG_PASSWORD', ACCOUNT_MESSAGES.wrongCurrentPassword);
	}

	/**
	 * Adds a first password to an account that has none. See changePassword().
	 * The new password becomes the master key, so an account whose master key
	 * is Google needs a Google sign-in for it (decision t): otherwise a passkey
	 * a thief added could add a password and take the master key. An account
	 * with only passkeys has no master key, so any fresh sign-in may.
	 *
	 * The session then counts as a password sign-in made just now, as a
	 * password change does (master-key review, X8): the player just typed the
	 * new master key, and could sign in with it at once anyway, so removing a
	 * way in right after asks for nothing more.
	 */
	private async addPassword(signedIn: AuthenticatedSession, newPassword: string): Promise<PasswordChangeResult> {
		const stale = requireMasterKeySignIn(signedIn.session, this.masterKey(signedIn.account), Date.now());
		if (stale !== null) return stale;
		const storedPassword = await hashPassword(newPassword);
		const { tokenHash } = signedIn.session;
		// Other calls ran while hashing: this session may have ended, or a password been added.
		if (!sessionExists(this.sql, tokenHash)) return accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
		const current = this.account();
		if (current === null) return accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
		if (hasPassword(current.password)) return accountFailure('INVALID_INPUT', ACCOUNT_MESSAGES.passwordAddedMeanwhile);
		const addedAtMs = Date.now();
		this.ctx.storage.transactionSync(() => {
			writePassword(this.sql, storedPassword);
			markSessionSignedIn(this.sql, tokenHash, addedAtMs, 'password');
		});
		const session: StoredSession = {
			...signedIn.session,
			lastUsedAtMs: Math.max(signedIn.session.lastUsedAtMs, addedAtMs),
			authenticatedAtMs: addedAtMs,
			signedInWith: 'password',
		};
		return { ok: true, security: this.currentSecurityView(session, current, addedAtMs) };
	}

	/**
	 * Ends every session but this one and forgets every browser but this one,
	 * as a password change does. Call inside the caller's transaction.
	 */
	private signOutEverywhereElse(tokenHash: string, browser: string | null): void {
		deleteSessionsOtherThan(this.sql, tokenHash);
		forgetBrowsersOtherThan(this.sql, browser);
	}

	private securityView({ account, session }: AuthenticatedSession, nowMs: number): AccountSecurityView {
		const methods = this.signInMethods(account);
		return {
			methods,
			sessionCount: countLiveSessions(this.sql, nowMs),
			freshSignIn: isFreshSignIn(session, nowMs),
			masterKeySignIn: isMasterKeySignIn(session, masterKeyOf(methods), nowMs),
		};
	}

	/**
	 * The account's master key as stored right now (decision t), falling back
	 * to the copy the caller read when the account is gone.
	 */
	private masterKey(fallback: AccountRecord): MasterKey | null {
		return masterKeyOf(this.signInMethods(this.account() ?? fallback));
	}

	private signInMethods(account: AccountRecord): AccountSignInMethods {
		return { password: hasPassword(account.password), passkeys: countPasskeys(this.sql), google: account.googleSub !== null };
	}

	/**
	 * Whether taking away one passkey, the password or Google would leave no
	 * way to sign in that this server can use: a linked Google account or a
	 * passkey while the server has it switched off does not count. Reads the
	 * account as stored right now, never a copy from before an await, so two
	 * removals at once cannot both pass on old numbers; the caller writes its
	 * removal before its next await.
	 */
	private wouldLeaveNoSignInMethod(removing: 'passkey' | 'every-passkey' | 'password' | 'google', usable: UsableSignInMethods): boolean {
		const account = this.account();
		if (account === null) return true;
		const methods = this.signInMethods(account);
		const passkeysRemoved = removing === 'every-passkey' ? methods.passkeys : removing === 'passkey' ? 1 : 0;
		const passkeysLeft = usable?.passkeys === true ? methods.passkeys - passkeysRemoved : 0;
		const passwordLeft = methods.password && removing !== 'password';
		const googleLeft = usable?.google === true && methods.google && removing !== 'google';
		return !passwordLeft && !googleLeft && passkeysLeft <= 0;
	}

	/**
	 * Runs a write of this Google account's pointer and row, one at a time
	 * per account: while one is under way another answers "try again in a
	 * moment", and readers of the pointer do not take it for a stale one.
	 * `write` starts at once, before any await.
	 */
	private async whileWritingGoogle<T extends { readonly ok: boolean }>(sub: string, write: () => Promise<T>): Promise<T | AccountFailure> {
		if (this.googleChangeUnderWay !== null) {
			return accountFailure('RATE_LIMITED', ACCOUNT_MESSAGES.googleBusy, GOOGLE_CHANGE_RETRY_MS);
		}
		this.googleChangeUnderWay = sub;
		try {
			return await write();
		} finally {
			this.googleChangeUnderWay = null;
		}
	}

	/**
	 * The answer when this account does not list the Google account: NOT_FOUND
	 * (the Worker then removes the stale pointer), or "try again in a moment"
	 * while a link or unlink of it is being written here.
	 */
	private googleNotListed(sub: string): AccountFailure {
		return this.googleChangeUnderWay === sub
			? accountFailure('RATE_LIMITED', ACCOUNT_MESSAGES.googleBusy, GOOGLE_CHANGE_RETRY_MS)
			: accountFailure('NOT_FOUND', ACCOUNT_MESSAGES.googleUnknown);
	}

	/**
	 * Why this Google account may not be linked now, as the account is stored
	 * at this moment: 'already-linked' when it is linked here already.
	 */
	private googleLinkRefusal(sub: string): AccountFailure | 'already-linked' | null {
		const account = this.account();
		if (account === null) return accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
		if (account.googleSub === sub) return 'already-linked';
		return account.googleSub === null ? null : accountFailure('INVALID_INPUT', ACCOUNT_MESSAGES.googleAlreadyLinked);
	}

	private passkeyViews(): PasskeyView[] {
		return listPasskeys(this.sql).map(passkeyView);
	}

	/** The session's security view with the account as it is now. */
	private currentSecurityView(session: StoredSession, fallback: AccountRecord, nowMs: number): AccountSecurityView {
		return this.securityView({ account: this.account() ?? fallback, session }, nowMs);
	}

	/** Why this credential may not be added now, or null when it may. */
	private passkeyAdditionRefusal(credentialId: string): AccountFailure | null {
		if (findPasskeyByCredentialId(this.sql, credentialId) !== null)
			return accountFailure('INVALID_INPUT', ACCOUNT_MESSAGES.passkeyAlreadyAdded);
		if (countPasskeys(this.sql) >= PASSKEY_LIMITS.maxPerAccount) return accountFailure('INVALID_INPUT', ACCOUNT_MESSAGES.tooManyPasskeys);
		return null;
	}

	/**
	 * The account is the source of truth, so a pointer left behind when this
	 * fails is harmless: the next sign-in with it finds the account does not
	 * list the passkey and removes the pointer then.
	 */
	private async unlinkPasskeyPointer(credentialId: string, username: string): Promise<void> {
		try {
			await signInPointer(this.env, 'passkey', credentialId).unlink(username);
		} catch (error) {
			console.warn('accounts: removing a passkey pointer failed', describeError(error));
		}
	}

	/** As for passkeys: a pointer left behind when this fails is removed at its next sign-in. */
	private async unlinkGooglePointer(sub: string, username: string): Promise<void> {
		try {
			await signInPointer(this.env, 'google', sub).unlink(username);
		} catch (error) {
			console.warn('accounts: removing a Google pointer failed', describeError(error));
		}
	}

	/** After the account forgot several ways in at once: their pointers go, one after another. */
	private async unlinkPointersOf(credentialIds: readonly string[], googleSub: string | null, username: string): Promise<void> {
		for (const credentialId of credentialIds) await this.unlinkPasskeyPointer(credentialId, username);
		if (googleSub !== null) await this.unlinkGooglePointer(googleSub, username);
	}

	private buildProfile(account: AccountRecord): AccountProfileView {
		return {
			accountId: account.username,
			username: account.username,
			displayName: account.displayName,
			createdAtMs: account.createdAtMs,
			stats: account.stats,
			recentWords: recentWordEvents(this.sql, ACCOUNT_LIMITS.profileWordEvents),
			recentMatches: recentMatches(this.sql, ACCOUNT_LIMITS.profileMatches),
			avoidedWordCount: avoidedWordIds(this.sql, WORD_MEMORY_LIMITS.avoid).length,
		};
	}
}
