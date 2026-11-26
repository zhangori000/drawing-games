import {
	EMPTY_ACCOUNT_STATS,
	WORD_MEMORY_LIMITS,
	type AccountProfileView,
	type MatchSummaryRecord,
	type PlayerWordMemory,
	type WordHistoryEvent,
} from '@drawing-games/game-core';
import { accountIdFromToken, loginRequestSchema, signupRequestSchema } from '@drawing-games/protocol';
import { DurableObject } from 'cloudflare:workers';

import type { Env } from '../env';
import { reportUsage } from '../usage/client';
import { meterSql } from '../usage/metered-sql';
import { ACTIVE_GAP_CAP_MS, UsageTally, type UsageCounts } from '../usage/tally';
import { accountActorName } from './actor-name';
import { insertAccount, readAccount, writeDisplayName, writeStats, type AccountRecord } from './account-store';
import type { VerifiedAccount } from './client';
import { createSessionToken, hashPassword, hashSessionToken, verifyPassword } from './crypto';
import { avoidedWordIds, insertMatch, insertWordEvents, recentMatches, recentWordEvents, wordRoleEntries } from './history-store';
import { ACCOUNT_LIMITS } from './limits';
import { ACCOUNT_MESSAGES, accountFailure, rateLimitedMessage, type AccountProfileResult, type AccountSessionResult } from './results';
import { accountSchemaExists, createAccountSchema, migrateAccountSchema } from './schema';
import {
	clearFailedLoginsOfClient,
	deleteSession,
	forgetExpiredFailedLogins,
	insertSession,
	lockoutRemainingMs,
	newestFailedLoginAtMs,
	recordFailedLogin,
	touchSession,
} from './session-store';
import { deriveWordMemory, foldMatchIntoStats } from './stats';
import { sanitizeDisplayName, sanitizeMatchSummary, sanitizeWordEvent } from './validate';

export interface SignupInput {
	readonly username: string;
	readonly password: string;
	readonly displayName?: string;
}

export interface LoginInput {
	readonly username: string;
	readonly password: string;
}

const KEY_FOR_CLIENTS_THE_CALLER_DID_NOT_IDENTIFY = 'unidentified';

export const ACCOUNT_USAGE_FLUSH_DELAY_MS = 1_000;

export const REFUSED_ACCOUNT_CALL_USAGE: Partial<UsageCounts> = Object.freeze({ doRequests: 1, activeMs: ACTIVE_GAP_CAP_MS });

export function countRefusedAccountCall(usage: UsageTally, nowMs = Date.now()): void {
	usage.add(REFUSED_ACCOUNT_CALL_USAGE, nowMs);
}

function failedLoginClientKey(clientKey: unknown): string {
	if (typeof clientKey !== 'string' || clientKey.length === 0) return KEY_FOR_CLIENTS_THE_CALLER_DID_NOT_IDENTIFY;
	return clientKey.slice(0, ACCOUNT_LIMITS.maxClientKeyLength);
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

export class AccountActor extends DurableObject<Env> {
	private readonly usage = new UsageTally(0);
	private readonly meteredSql = meterSql(this.ctx.storage.sql, this.usage);
	private schemaReady = false;
	private flushArmed = false;
	private readonly holdsAccount = (): boolean => this.schemaReady;

	async alarm(): Promise<void> {
		return this.metered(async () => {
			if (this.account() === null) return;
			forgetExpiredFailedLogins(this.sql, Date.now());
			await this.wakeToForgetFailedLoginsWhenTheyExpire();
		}, this.holdsAccount);
	}

	async signup(input: SignupInput): Promise<AccountSessionResult> {
		return this.metered(async () => {
			const parsed = signupRequestSchema.safeParse(input);
			if (!parsed.success) return accountFailure('INVALID_INPUT', 'Check the username and password and try again.');
			const { username, password } = parsed.data;
			if (!this.isNamedFor(username)) return accountFailure('INVALID_INPUT', 'That username does not belong to this account.');
			if (this.account() !== null) return accountFailure('USERNAME_TAKEN', ACCOUNT_MESSAGES.usernameTaken);

			const displayName = sanitizeDisplayName(parsed.data.displayName ?? username);
			if (displayName === null) return accountFailure('INVALID_INPUT', ACCOUNT_MESSAGES.invalidDisplayName);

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
			};
			this.ctx.storage.transactionSync(() => {
				createAccountSchema(this.sql);
				insertAccount(this.sql, record);
				insertSession(this.sql, tokenHash, nowMs);
			});
			this.schemaReady = true;
			return { ok: true, token, profile: this.buildProfile(record) };
		}, servedIfOk);
	}

	async login(input: LoginInput, clientKey: string): Promise<AccountSessionResult> {
		return this.metered(async () => {
			const parsed = loginRequestSchema.safeParse(input);
			if (!parsed.success) return accountFailure('INVALID_INPUT', 'Check the username and password and try again.');
			const account = this.account();
			if (account === null || account.username !== parsed.data.username) {
				return accountFailure('INVALID_CREDENTIALS', ACCOUNT_MESSAGES.invalidCredentials);
			}

			const client = failedLoginClientKey(clientKey);
			const attemptAtMs = Date.now();
			const lockedForMs = lockoutRemainingMs(this.sql, client, attemptAtMs);
			if (lockedForMs !== null) return accountFailure('RATE_LIMITED', rateLimitedMessage(lockedForMs), lockedForMs);
			recordFailedLogin(this.sql, client, attemptAtMs);
			await this.wakeToForgetFailedLoginsWhenTheyExpire();
			if (!(await verifyPassword(parsed.data.password, account.password))) {
				return accountFailure('INVALID_CREDENTIALS', ACCOUNT_MESSAGES.invalidCredentials);
			}

			const token = createSessionToken(account.username);
			const tokenHash = await hashSessionToken(token);
			clearFailedLoginsOfClient(this.sql, client);
			insertSession(this.sql, tokenHash, Date.now());
			return { ok: true, token, profile: this.buildProfile(this.account() ?? account) };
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
			const cleaned = typeof displayName === 'string' ? sanitizeDisplayName(displayName) : null;
			if (cleaned === null) return accountFailure('INVALID_INPUT', ACCOUNT_MESSAGES.invalidDisplayName);
			writeDisplayName(this.sql, cleaned);
			return { ok: true, profile: this.buildProfile({ ...account, displayName: cleaned }) };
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
			if (this.schemaReady) migrateAccountSchema(this.sql);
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
		const account = this.account();
		if (account === null || typeof token !== 'string' || accountIdFromToken(token) !== account.username) return null;
		const tokenHash = await hashSessionToken(token);
		if (!touchSession(this.sql, tokenHash, Date.now())) return null;
		return this.account();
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
