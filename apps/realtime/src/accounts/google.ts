import {
	createRemoteJWKSet,
	customFetch,
	errors,
	jwtVerify,
	type JWTPayload,
	type FetchImplementation,
	type JWTVerifyGetKey,
	type RemoteJWKSetOptions,
} from 'jose';

/**
 * Sign in with Google (ADR 0015): checks the ID token Google's button handed
 * the web app. The signature must come from one of Google's published keys,
 * the token must be for our OAuth client, from Google, not expired (60 s of
 * clock tolerance), and carry the nonce this browser made. The account is
 * keyed on `sub`, Google's account number, which never changes; the email in
 * the token is never read, because an account's email can change.
 */

export const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
export const GOOGLE_ISSUERS: readonly string[] = Object.freeze(['accounts.google.com', 'https://accounts.google.com']);
export const GOOGLE_CLOCK_TOLERANCE_SECONDS = 60;

/**
 * Google's keys change every few days and are published in advance, so a
 * Worker instance keeps them for 10 minutes. A token signed by a key the copy
 * does not have fetches again (at most every 30 s, jose's cooldown).
 */
export const GOOGLE_KEYS_CACHE_MS = 10 * 60 * 1000;
export const GOOGLE_KEYS_TIMEOUT_MS = 5_000;

/** Google: `sub` is at most 255 case-sensitive ASCII characters. */
const GOOGLE_SUB_PATTERN = /^[\x21-\x7e]{1,255}$/;

/** Where the verifier finds the key a token was signed with. Tests pass a local set. */
export type GoogleKeySet = JWTVerifyGetKey;

let googleKeys: GoogleKeySet | null = null;

/** Google's published signing keys, fetched when first needed. */
export function googleKeySet(): GoogleKeySet {
	googleKeys ??= remoteGoogleKeySet();
	return googleKeys;
}

/** Exported so a test can run the remote path with a stand-in for fetch. */
export function remoteGoogleKeySet(fetcher?: FetchImplementation): GoogleKeySet {
	const options: RemoteJWKSetOptions = {
		timeoutDuration: GOOGLE_KEYS_TIMEOUT_MS,
		cacheMaxAge: GOOGLE_KEYS_CACHE_MS,
	};
	if (fetcher !== undefined) options[customFetch] = fetcher;
	return createRemoteJWKSet(new URL(GOOGLE_CERTS_URL), options);
}

export function isGoogleSub(value: unknown): value is string {
	return typeof value === 'string' && GOOGLE_SUB_PATTERN.test(value);
}

/** What Google is given as the nonce: the SHA-256 of the browser's nonce, base64url. */
export async function googleNonceHash(nonce: string): Promise<string> {
	const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce)));
	let binary = '';
	for (const byte of digest) binary += String.fromCharCode(byte);
	return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export interface GoogleTokenExpectations {
	readonly clientId: string;
	/** The nonce the browser sent; the token carries its hash. */
	readonly nonce: string;
	readonly keys: GoogleKeySet;
}

/**
 * 'invalid' means the token does not check out; 'unavailable' means Google's
 * keys could not be fetched, so nobody can tell yet.
 */
export type GoogleTokenCheck =
	{ readonly ok: true; readonly sub: string } | { readonly ok: false; readonly problem: 'invalid' | 'unavailable' };

const INVALID: GoogleTokenCheck = Object.freeze({ ok: false, problem: 'invalid' });
const UNAVAILABLE: GoogleTokenCheck = Object.freeze({ ok: false, problem: 'unavailable' });

export async function verifyGoogleIdToken(credential: string, expected: GoogleTokenExpectations): Promise<GoogleTokenCheck> {
	let payload: JWTPayload;
	try {
		({ payload } = await jwtVerify(credential, expected.keys, {
			algorithms: ['RS256'],
			audience: expected.clientId,
			issuer: [...GOOGLE_ISSUERS],
			clockTolerance: GOOGLE_CLOCK_TOLERANCE_SECONDS,
			requiredClaims: ['exp', 'sub', 'nonce'],
		}));
	} catch (error) {
		return isTokenProblem(error) ? INVALID : UNAVAILABLE;
	}
	// One audience, ours: a token shared with other clients is not for us alone.
	if (payload.aud !== expected.clientId || !isGoogleSub(payload.sub)) return INVALID;
	if (typeof payload.nonce !== 'string' || payload.nonce !== (await googleNonceHash(expected.nonce))) return INVALID;
	return { ok: true, sub: payload.sub };
}

/**
 * jose throws a plain JOSEError, a timeout or a bad key set when Google's keys
 * could not be fetched, and a fetch error when the network failed. Every other
 * JOSEError is about the token itself.
 */
function isTokenProblem(error: unknown): boolean {
	if (!(error instanceof errors.JOSEError)) return false;
	if (error instanceof errors.JWKSTimeout || error instanceof errors.JWKSInvalid) return false;
	return error.code !== errors.JOSEError.code;
}
