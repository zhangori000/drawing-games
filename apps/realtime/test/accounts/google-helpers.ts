import type { AccountSecurityView } from '@drawing-games/protocol';
import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey, type JWK, type JWTPayload } from 'jose';
import { expect } from 'vitest';

import { googleNonceHash } from '../../src/accounts/google';
import { replaceAccountOutsideChecksForTests } from '../../src/accounts/outside-checks';
import type { Env } from '../../src/env';
import worker from '../../src/index';
import { signInPointer } from '../../src/sign-in/sign-in-pointer';
import { readJson, type SessionBody } from './helpers';

/** The OAuth client id the Google tests switch Sign in with Google on with. */
export const GOOGLE_CLIENT_ID = 'test-client.apps.googleusercontent.com';

/** A nonce in the shape the web app makes: 32 random bytes, base64url. */
export function newNonce(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(32));
	return btoa(String.fromCharCode(...bytes))
		.replace(/\+/g, '-')
		.replace(/\//g, '_')
		.replace(/=+$/, '');
}

/** A Google account number: Google's are about 21 digits. */
export function newSub(): string {
	return `1${Array.from(crypto.getRandomValues(new Uint8Array(20)), (byte) => byte % 10).join('')}`;
}

/** A locally made RSA key standing in for one of Google's signing keys. */
export interface TestGoogleKey {
	readonly kid: string;
	readonly privateKey: CryptoKey;
	/** The public half, as Google publishes it at its certs address. */
	readonly jwk: JWK;
}

export async function createTestGoogleKey(kid = `test-${crypto.randomUUID()}`): Promise<TestGoogleKey> {
	const { privateKey, publicKey } = await generateKeyPair('RS256', { extractable: true });
	return { kid, privateKey, jwk: { ...(await exportJWK(publicKey)), kid, alg: 'RS256', use: 'sig' } };
}

/** Makes the Worker trust these keys instead of fetching Google's. Returns the undo. */
export function trustGoogleKeys(...keys: readonly TestGoogleKey[]): () => void {
	const keySet = createLocalJWKSet({ keys: keys.map((key) => key.jwk) });
	return replaceAccountOutsideChecksForTests({ googleKeys: () => keySet });
}

export interface TokenOptions {
	readonly sub: string;
	/** The browser's nonce; the token carries its hash, as Google's does. */
	readonly nonce: string;
	/** Claims that replace or add to Google's usual ones; undefined removes one. */
	readonly claims?: Readonly<Record<string, unknown>>;
	/** Signs with this key while naming `key`'s id, to fake a signature. */
	readonly signWith?: TestGoogleKey;
}

/** An ID token shaped like Google's, signed with a test key. */
export async function googleToken(key: TestGoogleKey, options: TokenOptions): Promise<string> {
	const nowS = Math.floor(Date.now() / 1000);
	const claims: Record<string, unknown> = {
		iss: 'https://accounts.google.com',
		azp: GOOGLE_CLIENT_ID,
		aud: GOOGLE_CLIENT_ID,
		sub: options.sub,
		email: 'player@example.com',
		email_verified: true,
		nonce: await googleNonceHash(options.nonce),
		name: 'Real Name',
		iat: nowS,
		exp: nowS + 3600,
		...options.claims,
	};
	for (const [name, value] of Object.entries(claims)) if (value === undefined) delete claims[name];
	return new SignJWT(claims as JWTPayload)
		.setProtectedHeader({ alg: 'RS256', kid: key.kid, typ: 'JWT' })
		.sign((options.signWith ?? key).privateKey);
}

interface GoogleCallOptions {
	readonly body?: unknown;
	readonly rawBody?: string;
	readonly contentType?: string;
	readonly token?: string;
	readonly device?: string;
	/** GOOGLE_CLIENT_ID for this request; the tests' default switches Google on. */
	readonly clientId?: string;
}

/** Calls the Worker with Sign in with Google switched on (or as `clientId` says). */
export async function googleCall(method: string, path: string, options: GoogleCallOptions = {}): Promise<Response> {
	const headers = new Headers();
	if (options.token !== undefined) headers.set('Authorization', `Bearer ${options.token}`);
	if (options.device !== undefined) headers.set('X-Device', options.device);
	const body = options.rawBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body));
	if (body !== undefined) headers.set('Content-Type', options.contentType ?? 'application/json');
	const ctx = createExecutionContext();
	const settings = { ...env, GOOGLE_CLIENT_ID: options.clientId ?? GOOGLE_CLIENT_ID } as Env;
	const response = await worker.fetch(new Request(`https://example.com${path}`, { method, headers, body }), settings, ctx);
	await waitOnExecutionContext(ctx);
	return response;
}

export interface GoogleRequest {
	readonly credential: string;
	readonly nonce: string;
	readonly username?: string;
	readonly link?: boolean;
	readonly turnstileToken?: string;
}

export function postGoogle(request: GoogleRequest, options: Omit<GoogleCallOptions, 'body'> = {}): Promise<Response> {
	return googleCall('POST', '/accounts/google', { ...options, body: request });
}

/** Signs a token for `sub` and sends it, with a username when one is given. */
export async function tryGoogle(key: TestGoogleKey, sub: string, extra: Partial<GoogleRequest> = {}, token?: string): Promise<Response> {
	const nonce = newNonce();
	const credential = await googleToken(key, { sub, nonce });
	return postGoogle({ credential, nonce, ...extra }, token === undefined ? {} : { token });
}

/** Makes an account whose only way in is this Google account. */
export async function signupWithGoogle(key: TestGoogleKey, sub: string, username: string): Promise<SessionBody> {
	const response = await tryGoogle(key, sub, { username });
	expect(response.status).toBe(201);
	return readJson<SessionBody>(response);
}

export async function linkGoogle(key: TestGoogleKey, sub: string, token: string): Promise<AccountSecurityView> {
	const response = await tryGoogle(key, sub, { link: true }, token);
	expect(response.status).toBe(200);
	return (await readJson<{ security: AccountSecurityView }>(response)).security;
}

export function googlePointer(sub: string): Promise<string | null> {
	return signInPointer(env, 'google', sub).lookup();
}
