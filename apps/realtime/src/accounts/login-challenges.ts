import type { Env } from '../env';
import { signInPointer } from '../sign-in/sign-in-pointer';
import { decodeBase64Url, encodeBase64Url } from './crypto';
import { PASSKEY_LIMITS, PASSKEY_LOGIN_PURPOSE } from './passkeys';

/**
 * Passkey sign-in challenges with no storage per request (security finding
 * F6). Asking for one needs no account, so anything stored per call could be
 * used to spend the free plan's daily Durable Object requests and rows.
 *
 * The challenge id is 10 random bytes followed by the expiry time (6 bytes,
 * milliseconds), base64url: 22 characters. The challenge the browser signs
 * is HMAC-SHA256(key, "passkey-login:" + id), base64url: 43 characters.
 * Nobody without the key can make a challenge for an id, and the expiry
 * cannot be pushed past five minutes from now. The account that accepts a
 * sign-in records the id as used until it expires, so each challenge signs
 * in once.
 *
 * The key is random, kept in one `key:passkey-login` SignInPointer object and
 * held in memory by each Worker isolate after its first successful read, so
 * it costs about one Durable Object request per isolate, not per sign-in.
 */

const NONCE_BYTES = 10;
const EXPIRY_BYTES = 6;
const CHALLENGE_ID_BYTES = NONCE_BYTES + EXPIRY_BYTES;
const KEY_NAME = 'passkey-login';

export interface LoginChallenge {
	readonly challengeId: string;
	/** What the browser's passkey signs. */
	readonly challenge: string;
	readonly expiresAtMs: number;
}

/**
 * Wraps `load` so its first successful result is kept and reused. Only a
 * finished load is kept, never one still running: a request that Cloudflare
 * cancels (the player's connection dropped) can leave its load unsettled for
 * good, and every later request on that isolate would wait on it forever
 * (third review, LD-R3-1). Requests that arrive together before the first
 * load finishes each load once; they get the same key, because the
 * SignInPointer object reads and writes it with no await in between.
 */
export function keepFirstLoaded<Input, Value>(load: (input: Input) => Promise<Value>): (input: Input) => Promise<Value> {
	let kept: { readonly value: Value } | null = null;
	return async (input) => {
		if (kept !== null) return kept.value;
		const value = await load(input);
		kept ??= { value };
		return kept.value;
	};
}

const signingKey = keepFirstLoaded(loadSigningKey);

async function loadSigningKey(env: Pick<Env, 'SIGN_IN'>): Promise<CryptoKey> {
	const raw = decodeBase64Url(await signInPointer(env, 'key', KEY_NAME).signingKey());
	if (raw === null || raw.length < 16) throw new Error('the passkey sign-in key is unreadable');
	return crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}

async function challengeFor(env: Pick<Env, 'SIGN_IN'>, challengeId: string): Promise<string> {
	const signature = await crypto.subtle.sign(
		'HMAC',
		await signingKey(env),
		new TextEncoder().encode(`${PASSKEY_LOGIN_PURPOSE}:${challengeId}`),
	);
	return encodeBase64Url(new Uint8Array(signature));
}

/** A new challenge that expires five minutes after `nowMs`. */
export async function issueLoginChallenge(env: Pick<Env, 'SIGN_IN'>, nowMs = Date.now()): Promise<LoginChallenge> {
	const expiresAtMs = nowMs + PASSKEY_LIMITS.challengeTtlMs;
	const bytes = new Uint8Array(CHALLENGE_ID_BYTES);
	crypto.getRandomValues(bytes.subarray(0, NONCE_BYTES));
	let remaining = expiresAtMs;
	for (let index = CHALLENGE_ID_BYTES - 1; index >= NONCE_BYTES; index -= 1) {
		bytes[index] = remaining % 256;
		remaining = Math.floor(remaining / 256);
	}
	const challengeId = encodeBase64Url(bytes);
	return { challengeId, challenge: await challengeFor(env, challengeId), expiresAtMs };
}

/** The challenge for an id this Worker issued and that has not expired, or null. */
export async function checkLoginChallenge(
	env: Pick<Env, 'SIGN_IN'>,
	challengeId: string,
	nowMs = Date.now(),
): Promise<LoginChallenge | null> {
	const bytes = decodeBase64Url(challengeId);
	if (bytes === null || bytes.length !== CHALLENGE_ID_BYTES || encodeBase64Url(bytes) !== challengeId) return null;
	let expiresAtMs = 0;
	for (let index = NONCE_BYTES; index < CHALLENGE_ID_BYTES; index += 1) expiresAtMs = expiresAtMs * 256 + (bytes[index] ?? 0);
	if (expiresAtMs <= nowMs || expiresAtMs > nowMs + PASSKEY_LIMITS.challengeTtlMs) return null;
	return { challengeId, challenge: await challengeFor(env, challengeId), expiresAtMs };
}
