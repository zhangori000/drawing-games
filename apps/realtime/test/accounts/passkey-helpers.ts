import type {
	AccountSecurityView,
	PasskeyChangeResponse,
	PasskeyListResponse,
	PasskeyLoginOptionsResponse,
	PasskeyRegistrationOptionsResponse,
} from '@drawing-games/protocol';
import { createExecutionContext, env, runInDurableObject, waitOnExecutionContext } from 'cloudflare:test';
import { expect } from 'vitest';

import { hashSessionToken } from '../../src/accounts/crypto';
import type { Env } from '../../src/env';
import worker from '../../src/index';
import { signInPointer } from '../../src/sign-in/sign-in-pointer';
import { WEB_APP_ORIGIN } from '../web-origin';
import { actorStub, call, readJson, type SessionBody } from './helpers';
import type { CeremonySite, TestAuthenticator } from './test-authenticator';

/** The site wrangler.jsonc names: WEBAUTHN_RP_ID and WEBAUTHN_ORIGINS. */
export const SITE: CeremonySite = Object.freeze({ origin: WEB_APP_ORIGIN, rpId: 'drawing-games.vercel.app' });

export const MINUTE_MS = 60_000;

export async function registrationOptions(token: string): Promise<PasskeyRegistrationOptionsResponse['options']> {
	const response = await call('POST', '/accounts/passkeys/register/options', { token });
	expect(response.status).toBe(200);
	return (await readJson<PasskeyRegistrationOptionsResponse>(response)).options;
}

export interface AddOptions {
	readonly nickname?: string;
	readonly site?: CeremonySite;
	readonly counter?: number;
	readonly device?: string;
}

/** Runs both registration steps and returns the second answer, whatever it is. */
export async function tryAddPasskey(token: string, authenticator: TestAuthenticator, options: AddOptions = {}): Promise<Response> {
	const { challenge } = await registrationOptions(token);
	const credential = await authenticator.register({ ...(options.site ?? SITE), challenge, counter: options.counter });
	return call('POST', '/accounts/passkeys/register/verify', {
		token,
		body: options.nickname === undefined ? { credential } : { credential, nickname: options.nickname },
		...(options.device === undefined ? {} : { device: options.device }),
	});
}

export async function addPasskey(
	token: string,
	authenticator: TestAuthenticator,
	options: AddOptions = {},
): Promise<PasskeyChangeResponse> {
	const response = await tryAddPasskey(token, authenticator, options);
	expect(response.status).toBe(201);
	return readJson<PasskeyChangeResponse>(response);
}

export async function loginOptions(): Promise<PasskeyLoginOptionsResponse> {
	const response = await call('POST', '/accounts/passkeys/login/options');
	expect(response.status).toBe(200);
	return readJson<PasskeyLoginOptionsResponse>(response);
}

export interface SignInWithPasskeyOptions {
	readonly counter: number;
	/** The account's WebAuthn user id; null leaves it out of the answer. */
	readonly userHandle: string | null;
	readonly site?: CeremonySite;
	readonly device?: string;
	readonly claimCredentialId?: string;
}

/** Asks for a challenge, signs it, and sends the answer. */
export async function trySignInWithPasskey(authenticator: TestAuthenticator, options: SignInWithPasskeyOptions): Promise<Response> {
	const { challengeId, options: request } = await loginOptions();
	return sendSignIn(authenticator, challengeId, request.challenge, options);
}

export async function sendSignIn(
	authenticator: TestAuthenticator,
	challengeId: string,
	challenge: string,
	options: SignInWithPasskeyOptions,
): Promise<Response> {
	const credential = await authenticator.signIn({
		...(options.site ?? SITE),
		challenge,
		counter: options.counter,
		userHandle: options.userHandle,
		...(options.claimCredentialId === undefined ? {} : { claimCredentialId: options.claimCredentialId }),
	});
	return call('POST', '/accounts/passkeys/login/verify', {
		body: { challengeId, credential },
		...(options.device === undefined ? {} : { device: options.device }),
	});
}

export async function signInWithPasskey(authenticator: TestAuthenticator, options: SignInWithPasskeyOptions): Promise<SessionBody> {
	const response = await trySignInWithPasskey(authenticator, options);
	expect(response.status).toBe(200);
	return readJson<SessionBody>(response);
}

export async function listPasskeys(token: string): Promise<PasskeyListResponse['passkeys']> {
	const response = await call('GET', '/accounts/passkeys', { token });
	expect(response.status).toBe(200);
	return (await readJson<PasskeyListResponse>(response)).passkeys;
}

export async function security(token: string): Promise<AccountSecurityView> {
	const response = await call('GET', '/accounts/me/security', { token });
	expect(response.status).toBe(200);
	return readJson<AccountSecurityView>(response);
}

export function accountSql<T>(username: string, work: (sql: SqlStorage) => T): Promise<T> {
	return runInDurableObject(actorStub(username), (_instance, state) => work(state.storage.sql));
}

/** The account's WebAuthn user id, which passkeys carry as their user handle. */
export function webAuthnUserId(username: string): Promise<string | null> {
	return accountSql(username, (sql) => sql.exec<{ id: string | null }>(`SELECT webauthn_user_id AS id FROM account`).one().id);
}

export function passkeyPointer(credentialId: string): Promise<string | null> {
	return signInPointer(env, 'passkey', credentialId).lookup();
}

/** Moves this session's sign-in back in time, so it is no longer fresh. */
export async function makeSessionStale(username: string, token: string, ageMs = 11 * MINUTE_MS): Promise<void> {
	const tokenHash = await hashSessionToken(token);
	await accountSql(username, (sql) => {
		sql.exec(`UPDATE sessions SET authenticated_at_ms = ? WHERE token_hash = ?`, Date.now() - ageMs, tokenHash);
	});
}

/** Sends a request through the Worker's front door with other settings, such as DEV_TOOLS. */
export async function fetchWith(overrides: Partial<Env>, method: string, path: string, init: RequestInit = {}): Promise<Response> {
	const ctx = createExecutionContext();
	const response = await worker.fetch(new Request(`https://example.com${path}`, { ...init, method }), { ...env, ...overrides } as Env, ctx);
	await waitOnExecutionContext(ctx);
	return response;
}
