import {
	passkeyIdSchema,
	passkeyLoginRequestSchema,
	passkeyRegistrationRequestSchema,
	renamePasskeyRequestSchema,
	USERNAME_PATTERN,
} from '@drawing-games/protocol';

import { deviceKey } from '../device';
import { configuredValue, devToolsEnabled, webAuthnOrigins, type Env } from '../env';
import { jsonResponse, methodNotAllowed, readJsonBody } from '../http';
import { signInPointer } from '../sign-in/sign-in-pointer';
import type { UsageTally } from '../usage/tally';
import type { UsableSignInMethods } from './account-actor';
import { accountActor } from './actor-name';
import { describeError } from './log';
import { checkLoginChallenge, issueLoginChallenge } from './login-challenges';
import { authenticationOptions, registrationOptions as passkeyRegistrationOptions, type PasskeyExpectations } from './passkeys';
import { ACCOUNT_MESSAGES, accountFailure, type PasskeyChangeResult } from './results';
import { accountError, clientLimited, invalidInput, refusedByActor, sessionFrom, unauthorized, unreadableBody } from './route-helpers';

/**
 * Passkey routes (ADR 0015), all under /accounts/passkeys:
 *
 * - POST register/options and register/verify add a passkey to the signed-in
 *   account; options needs a fresh sign-in.
 * - POST login/options and login/verify sign in with no username.
 * - GET lists the account's passkeys; PATCH <id> renames one; DELETE <id>
 *   removes one (a sign-in with the master key, never the last way to sign
 *   in).
 * - DELETE removes every passkey at once, for an account whose master key is
 *   Google (decision t), and answers a new token.
 *
 * Routes that take no body never ask for a Content-Type.
 */

const PASSKEYS_PATH = '/accounts/passkeys';

export function isPasskeyPath(path: string): boolean {
	return path === PASSKEYS_PATH || path.startsWith(`${PASSKEYS_PATH}/`);
}

export async function routePasskeys(request: Request, env: Env, path: string, usage: UsageTally): Promise<Response> {
	const method = request.method;
	switch (path) {
		case PASSKEYS_PATH:
			if (method === 'GET') return list(request, env, usage);
			return method === 'DELETE' ? removeEvery(request, env, usage) : methodNotAllowed('GET, DELETE');
		case `${PASSKEYS_PATH}/register/options`:
			return method === 'POST' ? registrationOptions(request, env, usage) : methodNotAllowed('POST');
		case `${PASSKEYS_PATH}/register/verify`:
			return method === 'POST' ? register(request, env, usage) : methodNotAllowed('POST');
		case `${PASSKEYS_PATH}/login/options`:
			return method === 'POST' ? loginOptions(request, env) : methodNotAllowed('POST');
		case `${PASSKEYS_PATH}/login/verify`:
			return method === 'POST' ? login(request, env, usage) : methodNotAllowed('POST');
	}
	const passkeyId = path.slice(PASSKEYS_PATH.length + 1);
	if (!passkeyIdSchema.safeParse(passkeyId).success) return accountError('NOT_FOUND', 'Not found');
	if (method === 'PATCH') return rename(request, env, usage, passkeyId);
	if (method === 'DELETE') return remove(request, env, usage, passkeyId);
	return methodNotAllowed('PATCH, DELETE');
}

/** Where passkey ceremonies happen: the host name to ask for, and what an answer may come from. */
export interface PasskeySite {
	readonly rpId: string;
	readonly expected: PasskeyExpectations;
}

const LOCALHOST_ORIGIN = /^http:\/\/localhost(?::\d{1,5})?$/;

/**
 * WEBAUTHN_RP_ID and WEBAUTHN_ORIGINS, or null when passkeys are not set up.
 * With developer tools on, a page served from http://localhost:<port> may use
 * passkeys made for "localhost" too, because browsers allow passkeys on plain
 * http only there.
 */
export function passkeySite(env: Pick<Env, 'DEV_TOOLS' | 'WEBAUTHN_RP_ID' | 'WEBAUTHN_ORIGINS'>, request: Request): PasskeySite | null {
	const rpId = configuredValue(env.WEBAUTHN_RP_ID);
	const origins = webAuthnOrigins(env);
	const origin = request.headers.get('Origin');
	if (devToolsEnabled(env) && origin !== null && LOCALHOST_ORIGIN.test(origin)) {
		return {
			rpId: 'localhost',
			expected: { rpIds: [...(rpId === null ? [] : [rpId]), 'localhost'], origins: [...origins, origin] },
		};
	}
	if (rpId === null || origins.length === 0) return null;
	return { rpId, expected: { rpIds: [rpId], origins } };
}

/**
 * The ways in besides the password that this server can use for this
 * request, so a removal never leaves only a way in that is switched off.
 */
export function usableSignInMethods(env: Env, request: Request): UsableSignInMethods {
	return { google: configuredValue(env.GOOGLE_CLIENT_ID) !== null, passkeys: passkeySite(env, request) !== null };
}

function passkeysOff(): Response {
	return accountError('NOT_FOUND', ACCOUNT_MESSAGES.passkeysOff);
}

async function registrationOptions(request: Request, env: Env, usage: UsageTally): Promise<Response> {
	const session = sessionFrom(request);
	if (session === null) return unauthorized();
	const site = passkeySite(env, request);
	if (site === null) return passkeysOff();
	const limited = clientLimited(request, 'passkeyOptions');
	if (limited !== null) return limited;
	const result = await accountActor(env, session.accountId).startPasskeyRegistration(session.token);
	if (!result.ok) return refusedByActor(usage, result);
	return jsonResponse({ options: await passkeyRegistrationOptions({ rpId: site.rpId, ...result.registration }) }, 200);
}

async function register(request: Request, env: Env, usage: UsageTally): Promise<Response> {
	const session = sessionFrom(request);
	if (session === null) return unauthorized();
	const site = passkeySite(env, request);
	if (site === null) return passkeysOff();
	const body = await readJsonBody(request);
	if (!body.ok) return unreadableBody(body);
	const parsed = passkeyRegistrationRequestSchema.safeParse(body.value);
	if (!parsed.success) return invalidInput(parsed.error.issues);
	const limited = clientLimited(request, 'passkeyVerify');
	if (limited !== null) return limited;
	const result = await accountActor(env, session.accountId).registerPasskey(session.token, parsed.data, site.expected);
	return result.ok ? jsonResponse({ passkeys: result.passkeys, security: result.security }, 201) : refusedByActor(usage, result);
}

/**
 * Takes no body and needs no account, so it stores nothing: the challenge is
 * signed with the Worker's key and checked when the answer comes back
 * (login-challenges.ts, security finding F6).
 */
async function loginOptions(request: Request, env: Env): Promise<Response> {
	const site = passkeySite(env, request);
	if (site === null) return passkeysOff();
	const limited = clientLimited(request, 'passkeyOptions');
	if (limited !== null) return limited;
	const { challengeId, challenge } = await issueLoginChallenge(env);
	return jsonResponse({ challengeId, options: await authenticationOptions(site.rpId, challenge) }, 200);
}

/**
 * Checks the signed challenge and its expiry first, finds the account by the
 * passkey's pointer, and lets the account check the signature; the account
 * accepts each challenge once. A pointer whose account no longer lists the
 * passkey is removed.
 */
async function login(request: Request, env: Env, usage: UsageTally): Promise<Response> {
	const site = passkeySite(env, request);
	if (site === null) return passkeysOff();
	const body = await readJsonBody(request);
	if (!body.ok) return unreadableBody(body);
	const parsed = passkeyLoginRequestSchema.safeParse(body.value);
	if (!parsed.success) return invalidInput(parsed.error.issues);
	const limited = clientLimited(request, 'passkeyVerify');
	if (limited !== null) return limited;
	const { challengeId, credential } = parsed.data;

	const issued = await checkLoginChallenge(env, challengeId);
	if (issued === null) return refusedByActor(usage, accountFailure('PASSKEY_FAILED', ACCOUNT_MESSAGES.passkeyExpired));
	const pointer = signInPointer(env, 'passkey', credential.id);
	const accountId = await pointer.lookup();
	if (accountId === null || !USERNAME_PATTERN.test(accountId)) {
		return refusedByActor(usage, accountFailure('INVALID_CREDENTIALS', ACCOUNT_MESSAGES.passkeyUnknown));
	}
	const result = await accountActor(env, accountId).signInWithPasskey(
		credential,
		issued.challenge,
		site.expected,
		// A passkey sign-in remembers no browser (R3-ATK-2).
		undefined,
		{ challengeId: issued.challengeId, expiresAtMs: issued.expiresAtMs },
	);
	if (result.ok) return jsonResponse({ token: result.token, profile: result.profile }, 200);
	if (result.code === 'NOT_FOUND') {
		await pointer
			.unlink(accountId)
			.catch((error: unknown) => console.warn('passkeys: removing a stale pointer failed', describeError(error)));
		return refusedByActor(usage, accountFailure('INVALID_CREDENTIALS', ACCOUNT_MESSAGES.passkeyUnknown));
	}
	return refusedByActor(usage, result);
}

async function list(request: Request, env: Env, usage: UsageTally): Promise<Response> {
	const session = sessionFrom(request);
	if (session === null) return unauthorized();
	const limited = clientLimited(request, 'accountSession');
	if (limited !== null) return limited;
	const result = await accountActor(env, session.accountId).listPasskeys(session.token);
	return result.ok ? jsonResponse({ passkeys: result.passkeys }, 200) : refusedByActor(usage, result);
}

async function rename(request: Request, env: Env, usage: UsageTally, passkeyId: string): Promise<Response> {
	const session = sessionFrom(request);
	if (session === null) return unauthorized();
	const body = await readJsonBody(request);
	if (!body.ok) return unreadableBody(body);
	const parsed = renamePasskeyRequestSchema.safeParse(body.value);
	if (!parsed.success) return invalidInput(parsed.error.issues);
	const limited = clientLimited(request, 'accountSession');
	if (limited !== null) return limited;
	return changed(usage, await accountActor(env, session.accountId).renamePasskey(session.token, passkeyId, parsed.data.nickname));
}

/** Takes no body. Needs a sign-in with the master key, and signs out every other session. */
async function remove(request: Request, env: Env, usage: UsageTally, passkeyId: string): Promise<Response> {
	const session = sessionFrom(request);
	if (session === null) return unauthorized();
	const limited = clientLimited(request, 'accountSession');
	if (limited !== null) return limited;
	const result = await accountActor(env, session.accountId).removePasskey(session.token, passkeyId, usableSignInMethods(env, request), {
		deviceKey: await deviceKey(request),
	});
	return changed(usage, result);
}

/**
 * Takes no body. Needs a sign-in with the master key; signs out every other
 * session and answers this caller's new token beside the list.
 */
async function removeEvery(request: Request, env: Env, usage: UsageTally): Promise<Response> {
	const session = sessionFrom(request);
	if (session === null) return unauthorized();
	const limited = clientLimited(request, 'accountSession');
	if (limited !== null) return limited;
	const result = await accountActor(env, session.accountId).removeEveryPasskey(session.token, usableSignInMethods(env, request), {
		deviceKey: await deviceKey(request),
	});
	if (!result.ok) return refusedByActor(usage, result);
	return jsonResponse({ token: result.token, passkeys: result.passkeys, security: result.security }, 200);
}

function changed(usage: UsageTally, result: PasskeyChangeResult): Response {
	return result.ok ? jsonResponse({ passkeys: result.passkeys, security: result.security }, 200) : refusedByActor(usage, result);
}
