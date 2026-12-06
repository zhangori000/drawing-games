import { DurableObject } from 'cloudflare:workers';

import type { Env } from '../env';
import { reportUsage } from '../usage/client';
import { UsageTally } from '../usage/tally';

/**
 * Small lookup objects for sign-in (ADR 0015). Google and passkey sign-ins do
 * not start from a username, so each Google account number (`google:<sub>`)
 * and each passkey (`passkey:<credential id>`) gets its own object holding the
 * account it belongs to.
 *
 * A `key:<name>` object holds one random signing key the Worker keeps in
 * memory once read, so signed values (passkey sign-in challenges,
 * accounts/login-challenges.ts) need no storage per request. It never takes a
 * pointer.
 *
 * The account is the source of truth: a pointer whose account no longer lists
 * the method is stale, and callers check the account before trusting it.
 *
 * Callers validate input first; text that is empty or too long here is a bug
 * in the caller and throws.
 */
export type SignInPointerKind = 'google' | 'passkey' | 'key';

export type LinkResult = 'linked' | 'already-linked' | 'linked-elsewhere';

export const SIGN_IN_POINTER_LIMITS = Object.freeze({
	/** A passkey credential id is at most 1,023 bytes, about 1,364 base64url characters. */
	maxKeyLength: 1_536,
	maxAccountIdLength: 128,
});

/**
 * Each pointer object sees one or two calls and then sits idle, so it sends
 * its usage soon, as AccountActor does. The wait keeps the object awake, which
 * Cloudflare bills as duration, so it is short and counted as active time.
 *
 * Only a call that found or changed something sends it. A lookup that finds
 * nothing writes nothing, and the Worker already counts it in its own batched
 * tally when it refuses the sign-in, so sending it from here too would count
 * it twice and cost a meter request and a row for every made-up passkey
 * (security finding LD3).
 */
export const SIGN_IN_POINTER_USAGE_FLUSH_DELAY_MS = 1_000;
const POINTER_KEY = 'pointer';
const SIGNING_KEY = 'signing-key';
const SIGNING_KEY_BYTES = 32;

interface StoredPointer {
	readonly accountId: string;
	readonly linkedAtMs: number;
}

function requireText(value: unknown, what: string, maxLength: number): asserts value is string {
	if (typeof value !== 'string' || value.length === 0 || value.length > maxLength) {
		throw new TypeError(`${what} must be text of 1 to ${maxLength} characters`);
	}
}

export function signInPointerName(kind: SignInPointerKind, key: string): string {
	requireText(key, 'A sign-in pointer key', SIGN_IN_POINTER_LIMITS.maxKeyLength);
	return `${kind}:${key}`;
}

export function signInPointer(env: Pick<Env, 'SIGN_IN'>, kind: SignInPointerKind, key: string): DurableObjectStub<SignInPointer> {
	return env.SIGN_IN.getByName(signInPointerName(kind, key));
}

/**
 * Storage is the synchronous key-value API of the SQLite backend: no schema,
 * so looking up a pointer that does not exist writes nothing. Each read counts
 * as one row read and each write or delete as one row written, the way
 * Cloudflare bills it, for the free-plan usage meter.
 */
export class SignInPointer extends DurableObject<Env> {
	private readonly usage = new UsageTally(0);
	private usageFlushPlanned = false;

	async link(accountId: string): Promise<LinkResult> {
		requireText(accountId, 'An account id', SIGN_IN_POINTER_LIMITS.maxAccountIdLength);
		const nowMs = this.begin();
		const current = this.read<StoredPointer>(POINTER_KEY, nowMs);
		if (current !== undefined) {
			this.planUsageFlush();
			return current.accountId === accountId ? 'already-linked' : 'linked-elsewhere';
		}
		this.write<StoredPointer>(POINTER_KEY, { accountId, linkedAtMs: nowMs }, nowMs);
		return 'linked';
	}

	async lookup(): Promise<string | null> {
		const nowMs = this.begin();
		const accountId = this.read<StoredPointer>(POINTER_KEY, nowMs)?.accountId ?? null;
		if (accountId !== null) this.planUsageFlush();
		return accountId;
	}

	/** Removes the pointer only for the account it points at, then leaves nothing behind. */
	async unlink(accountId: string): Promise<boolean> {
		const nowMs = this.begin();
		if (this.read<StoredPointer>(POINTER_KEY, nowMs)?.accountId !== accountId) return false;
		await this.wipe(nowMs);
		return true;
	}

	/**
	 * A random 32-byte key, base64url, made the first time it is asked for and
	 * the same ever after. Only for `key:` objects, which nothing else touches.
	 */
	async signingKey(): Promise<string> {
		const nowMs = this.begin();
		const stored = this.read<string>(SIGNING_KEY, nowMs);
		if (typeof stored === 'string' && stored.length > 0) {
			this.planUsageFlush();
			return stored;
		}
		const bytes = crypto.getRandomValues(new Uint8Array(SIGNING_KEY_BYTES));
		const key = btoa(String.fromCharCode(...bytes))
			.replace(/\+/g, '-')
			.replace(/\//g, '_')
			.replace(/=+$/, '');
		this.write(SIGNING_KEY, key, nowMs);
		return key;
	}

	private read<T>(key: string, nowMs: number): T | undefined {
		this.usage.add({ rowsRead: 1 }, nowMs);
		return this.ctx.storage.kv.get<T>(key);
	}

	private write<T>(key: string, value: T, nowMs: number): void {
		this.usage.add({ rowsWritten: 1 }, nowMs);
		this.ctx.storage.kv.put(key, value);
		this.planUsageFlush();
	}

	private async wipe(nowMs: number): Promise<void> {
		this.usage.add({ rowsWritten: 1 }, nowMs);
		this.planUsageFlush();
		// Synchronous, before any await: once a wipe starts, no other call can
		// read the pointer.
		this.ctx.storage.kv.delete(POINTER_KEY);
		await this.ctx.storage.deleteAll();
	}

	private begin(): number {
		const nowMs = Date.now();
		this.usage.count('doRequest', nowMs);
		return nowMs;
	}

	/** Sends this object's usage in a moment, once, however many calls came meanwhile. */
	private planUsageFlush(): void {
		if (this.usageFlushPlanned) return;
		this.usageFlushPlanned = true;
		this.ctx.waitUntil(
			scheduler.wait(SIGN_IN_POINTER_USAGE_FLUSH_DELAY_MS).then(() => {
				this.usageFlushPlanned = false;
				const flushedAtMs = Date.now();
				this.usage.add({ activeMs: SIGN_IN_POINTER_USAGE_FLUSH_DELAY_MS }, flushedAtMs);
				return reportUsage(this.env, this.usage.takeReport(flushedAtMs, true));
			}),
		);
	}
}
