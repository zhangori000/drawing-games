import { googleSignInRequestSchema, USERNAME_PATTERN } from '@drawing-games/protocol';

import { deviceKey } from '../device';
import { configuredValue, type Env } from '../env';
import { jsonResponse, methodNotAllowed, readJsonBody } from '../http';
import { signInPointer } from '../sign-in/sign-in-pointer';
import { turnstileAllows } from '../turnstile';
import type { UsageTally } from '../usage/tally';
import { accountActor } from './actor-name';
import { verifyGoogleIdToken } from './google';
import { describeError } from './log';
import { accountOutsideChecks } from './outside-checks';
import { usableSignInMethods } from './passkey-routes';
import { ACCOUNT_MESSAGES, displayNameRefusedMessage } from './results';
import {
	accountError,
	clientAddress,
	clientLimited,
	invalidInput,
	refusedByActor,
	sessionFrom,
	unauthorized,
	unreadableBody,
} from './route-helpers';
import { cleanPublicDisplayName } from './validate';

/**
 * Sign in with Google routes (ADR 0015). Both answer 404 while
 * GOOGLE_CLIENT_ID is empty.
 *
 * - POST /accounts/google { credential, nonce, username?, link? } signs in,
 *   makes an account (with a username), or links Google to the signed-in
 *   account (with `link: true` and a fresh sign-in).
 * - DELETE /accounts/me/google unlinks it (fresh sign-in, never the last way
 *   in). Takes no body, so it needs no Content-Type.
 */

const GOOGLE_SIGN_IN_PATH = '/accounts/google';
const GOOGLE_UNLINK_PATH = '/accounts/me/google';

function googleOff(): Response {
	return accountError('NOT_FOUND', ACCOUNT_MESSAGES.googleOff);
}

async function googleSignIn(request: Request, env: Env, usage: UsageTally): Promise<Response> {
	const clientId = configuredValue(env.GOOGLE_CLIENT_ID);
	if (clientId === null) return googleOff();
	const body = await readJsonBody(request);
	if (!body.ok) return unreadableBody(body);
	const parsed = googleSignInRequestSchema.safeParse(body.value);
	if (!parsed.success) return invalidInput(parsed.error.issues);
	const limited = clientLimited(request, 'googleSignIn');
	if (limited !== null) return limited;
	const { credential, nonce, username, link, turnstileToken } = parsed.data;

	const checked = await verifyGoogleIdToken(credential, { clientId, nonce, keys: accountOutsideChecks().googleKeys() });
	if (!checked.ok) {
		return checked.problem === 'invalid'
			? accountError('GOOGLE_FAILED', ACCOUNT_MESSAGES.googleFailed)
			: accountError('INTERNAL', ACCOUNT_MESSAGES.googleUnavailable, undefined, 503);
	}
	const { sub } = checked;
	if (link === true) return linkGoogle(request, env, usage, sub);

	const owner = await signInPointer(env, 'google', sub).lookup();
	if (owner !== null && USERNAME_PATTERN.test(owner)) {
		const result = await accountActor(env, owner).signInWithGoogle(sub);
		if (result.ok) return jsonResponse({ token: result.token, profile: result.profile }, 200);
		if (result.code !== 'NOT_FOUND') return refusedByActor(usage, result);
	}
	// A pointer whose account does not list this Google account counts as no link.
	if (owner !== null) await forgetStalePointer(env, sub, owner);
	if (username === undefined) return jsonResponse({ needsUsername: true }, 200);

	// The username is the display name, under sign-up's rules, and like any
	// sign-up it needs the quick human check (ADR 0016).
	const name = cleanPublicDisplayName(username);
	if (!name.ok) return accountError('INVALID_INPUT', displayNameRefusedMessage(name.problem, true));
	const signupLimited = clientLimited(request, 'signup');
	if (signupLimited !== null) return signupLimited;
	const human = await accountOutsideChecks()
		.turnstile(env)
		.verify(turnstileToken ?? null, clientAddress(request), 'signup');
	if (!turnstileAllows(human)) return accountError('TURNSTILE_REQUIRED', ACCOUNT_MESSAGES.humanCheckNeeded);
	const created = await accountActor(env, username).signupWithGoogle({ username, sub });
	return created.ok ? jsonResponse({ token: created.token, profile: created.profile }, 201) : refusedByActor(usage, created);
}

/**
 * Links Google to the account of the bearer token. A Google account already
 * linked to another account is refused rather than signed in to, so this
 * button never switches the player to a different account.
 */
async function linkGoogle(request: Request, env: Env, usage: UsageTally, sub: string): Promise<Response> {
	const session = sessionFrom(request);
	if (session === null) return unauthorized();
	const owner = await liveGoogleOwner(env, sub);
	if (owner !== null && owner !== session.accountId) return accountError('GOOGLE_IN_USE', ACCOUNT_MESSAGES.googleInUse);
	const result = await accountActor(env, session.accountId).linkGoogle(session.token, sub);
	return result.ok ? jsonResponse({ security: result.security }, 200) : refusedByActor(usage, result);
}

async function unlinkGoogle(request: Request, env: Env, usage: UsageTally): Promise<Response> {
	if (configuredValue(env.GOOGLE_CLIENT_ID) === null) return googleOff();
	const session = sessionFrom(request);
	if (session === null) return unauthorized();
	const limited = clientLimited(request, 'accountSession');
	if (limited !== null) return limited;
	const result = await accountActor(env, session.accountId).unlinkGoogle(session.token, usableSignInMethods(env, request), {
		deviceKey: await deviceKey(request),
	});
	return result.ok ? jsonResponse(result.security, 200) : refusedByActor(usage, result);
}

/**
 * The account a Google account is linked to, or null. The account is the
 * source of truth: a pointer whose account no longer lists this Google
 * account is removed and counts as no link.
 */
async function liveGoogleOwner(env: Env, sub: string): Promise<string | null> {
	const accountId = await signInPointer(env, 'google', sub).lookup();
	if (accountId === null) return null;
	if (USERNAME_PATTERN.test(accountId) && (await accountActor(env, accountId).listsGoogle(sub))) return accountId;
	await forgetStalePointer(env, sub, accountId);
	return null;
}

async function forgetStalePointer(env: Env, sub: string, accountId: string): Promise<void> {
	await signInPointer(env, 'google', sub)
		.unlink(accountId)
		.catch((error: unknown) => console.warn('google: removing a stale pointer failed', describeError(error)));
}

/** The answer for a Google path, or null when the path is not one. */
export async function routeGoogle(request: Request, env: Env, path: string, usage: UsageTally): Promise<Response | null> {
	if (path === GOOGLE_SIGN_IN_PATH) return request.method === 'POST' ? googleSignIn(request, env, usage) : methodNotAllowed('POST');
	if (path === GOOGLE_UNLINK_PATH) return request.method === 'DELETE' ? unlinkGoogle(request, env, usage) : methodNotAllowed('DELETE');
	return null;
}
