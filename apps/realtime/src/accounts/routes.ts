import {
	changePasswordRequestSchema,
	loginRequestSchema,
	removePasswordRequestSchema,
	MIN_PASSWORD_LENGTH,
	signupRequestSchema,
	updateProfileRequestSchema,
	type PasswordWarning,
} from '@drawing-games/protocol';

import { clientRetryAfterMs, takeClientToken, widestClientNetworkKey } from '../client-limits';
import { deviceKey } from '../device';
import type { Env } from '../env';
import { jsonResponse, methodNotAllowed, readJsonBody } from '../http';
import { turnstileAllows } from '../turnstile';
import type { UsageTally } from '../usage/tally';
import { countRefusedAccountCall } from './account-actor';
import { accountActor } from './actor-name';
import { describeError } from './log';
import { accountOutsideChecks } from './outside-checks';
import { routeGoogle } from './google-routes';
import { isPasskeyPath, routePasskeys, usableSignInMethods } from './passkey-routes';
import { ACCOUNT_MESSAGES, accountFailure, displayNameRefusedMessage } from './results';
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

export async function handleAccountsRequest(request: Request, env: Env, url: URL, usage: UsageTally): Promise<Response> {
	try {
		return await route(request, env, normalizePath(url.pathname), usage);
	} catch (error) {
		console.error('accounts: request failed', describeError(error));
		countRefusedAccountCall(usage);
		return accountError('INTERNAL', ACCOUNT_MESSAGES.internal);
	}
}

async function route(request: Request, env: Env, path: string, usage: UsageTally): Promise<Response> {
	const method = request.method;
	if (isPasskeyPath(path)) return routePasskeys(request, env, path, usage);
	const google = await routeGoogle(request, env, path, usage);
	if (google !== null) return google;
	switch (path) {
		case '/accounts':
			return method === 'POST' ? signup(request, env, usage) : methodNotAllowed('POST');
		case '/accounts/session':
			if (method === 'POST') return login(request, env, usage);
			if (method === 'DELETE') return logout(request, env, usage);
			return methodNotAllowed('POST, DELETE');
		case '/accounts/me':
			if (method === 'GET') return getMe(request, env, usage);
			if (method === 'PATCH') return updateMe(request, env, usage);
			return methodNotAllowed('GET, PATCH');
		case '/accounts/me/security':
			return method === 'GET' ? getSecurity(request, env, usage) : methodNotAllowed('GET');
		case '/accounts/me/password':
			if (method === 'POST') return changePassword(request, env, usage);
			if (method === 'DELETE') return removePassword(request, env, usage);
			return methodNotAllowed('POST, DELETE');
		case '/accounts/me/sign-out-others':
			return method === 'POST' ? signOutOthers(request, env, usage) : methodNotAllowed('POST');
		default:
			return accountError('NOT_FOUND', 'Not found');
	}
}

async function signup(request: Request, env: Env, usage: UsageTally): Promise<Response> {
	const body = await readJsonBody(request);
	if (!body.ok) return unreadableBody(body);
	const parsed = signupRequestSchema.safeParse(body.value);
	if (!parsed.success) return invalidInput(parsed.error.issues);
	const { turnstileToken, ...input } = parsed.data;
	const name = cleanPublicDisplayName(input.displayName ?? input.username);
	if (!name.ok) return accountError('INVALID_INPUT', displayNameRefusedMessage(name.problem, input.displayName === undefined));
	const limited = clientLimited(request, 'signup');
	if (limited !== null) return limited;

	const checks = accountOutsideChecks();
	const human = await checks.turnstile(env).verify(turnstileToken ?? null, clientAddress(request), 'signup');
	if (!turnstileAllows(human)) return accountError('TURNSTILE_REQUIRED', ACCOUNT_MESSAGES.humanCheckNeeded);
	if ((await checks.leakedPassword(input.password)) === 'leaked') return accountError('PASSWORD_LEAKED', ACCOUNT_MESSAGES.passwordLeaked);

	const result = await accountActor(env, input.username).signup(input, { deviceKey: await deviceKey(request) });
	return result.ok ? jsonResponse({ token: result.token, profile: result.profile }, 201) : refusedByActor(usage, result);
}

async function login(request: Request, env: Env, usage: UsageTally): Promise<Response> {
	const body = await readJsonBody(request);
	if (!body.ok) return unreadableBody(body);
	const parsed = loginRequestSchema.safeParse(body.value);
	if (!parsed.success) return invalidInput(parsed.error.issues);
	const limited = clientLimited(request, 'login');
	if (limited !== null) return limited;
	const { turnstileToken, ...input } = parsed.data;
	// Without a token this makes no outside call: it answers 'failed' when
	// Turnstile is on and 'not-configured' when it is off. The account decides
	// whether this attempt needed the check.
	const humanCheck = await accountOutsideChecks()
		.turnstile(env)
		.verify(turnstileToken ?? null, clientAddress(request), 'login');
	const result = await accountActor(env, input.username).login(input, widestClientNetworkKey(request), {
		deviceKey: await deviceKey(request),
		humanCheck,
		// Failures from this network across every username (password
		// spraying). The account refuses only browsers it does not know, so
		// one sprayer on a shared address cannot shut out everyone there.
		networkSprayingForMs: clientRetryAfterMs(request, 'loginFailure'),
	});
	if (!result.ok && result.code === 'INVALID_CREDENTIALS') takeClientToken(request, 'loginFailure');
	if (!result.ok) return refusedByActor(usage, result);
	const passwordWarning = await warningForPassword(input.password);
	return jsonResponse(
		passwordWarning === null
			? { token: result.token, profile: result.profile }
			: { token: result.token, profile: result.profile, passwordWarning },
		200,
	);
}

/**
 * After a successful password sign-in: whether the password falls short of
 * the rules for new ones, so the web app asks the player to change it.
 * Passwords of 6 or 7 characters from before the minimum rose still sign in,
 * and passwords set before the leak check never met it. The leak check sends
 * only the first five characters of the password's SHA-1 and lets the
 * sign-in through unwarned when it cannot answer.
 */
async function warningForPassword(password: string): Promise<PasswordWarning | null> {
	if (password.length < MIN_PASSWORD_LENGTH) return 'too-short';
	return (await accountOutsideChecks().leakedPassword(password)) === 'leaked' ? 'leaked' : null;
}

async function logout(request: Request, env: Env, usage: UsageTally): Promise<Response> {
	const session = sessionFrom(request);
	if (session === null) return unauthorized();
	const limited = clientLimited(request, 'accountSession');
	if (limited !== null) return limited;
	const signedOut = await accountActor(env, session.accountId).logout(session.token);
	if (!signedOut) countRefusedAccountCall(usage);
	return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}

async function getMe(request: Request, env: Env, usage: UsageTally): Promise<Response> {
	const session = sessionFrom(request);
	if (session === null) return unauthorized();
	const limited = clientLimited(request, 'accountSession');
	if (limited !== null) return limited;
	const profile = await accountActor(env, session.accountId).getProfile(session.token);
	return profile === null
		? refusedByActor(usage, accountFailure('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized))
		: jsonResponse(profile, 200);
}

async function updateMe(request: Request, env: Env, usage: UsageTally): Promise<Response> {
	const session = sessionFrom(request);
	if (session === null) return unauthorized();
	const body = await readJsonBody(request);
	if (!body.ok) return unreadableBody(body);
	const parsed = updateProfileRequestSchema.safeParse(body.value);
	if (!parsed.success) return invalidInput(parsed.error.issues);
	const limited = clientLimited(request, 'accountSession');
	if (limited !== null) return limited;
	const result = await accountActor(env, session.accountId).updateDisplayName(session.token, parsed.data.displayName);
	return result.ok ? jsonResponse(result.profile, 200) : refusedByActor(usage, result);
}

async function getSecurity(request: Request, env: Env, usage: UsageTally): Promise<Response> {
	const session = sessionFrom(request);
	if (session === null) return unauthorized();
	const limited = clientLimited(request, 'accountSession');
	if (limited !== null) return limited;
	const result = await accountActor(env, session.accountId).security(session.token);
	return result.ok ? jsonResponse(result.security, 200) : refusedByActor(usage, result);
}

async function changePassword(request: Request, env: Env, usage: UsageTally): Promise<Response> {
	const session = sessionFrom(request);
	if (session === null) return unauthorized();
	const body = await readJsonBody(request);
	if (!body.ok) return unreadableBody(body);
	const parsed = changePasswordRequestSchema.safeParse(body.value);
	if (!parsed.success) return invalidInput(parsed.error.issues);
	const limited = clientLimited(request, 'passwordChange');
	if (limited !== null) return limited;
	if ((await accountOutsideChecks().leakedPassword(parsed.data.newPassword)) === 'leaked') {
		return accountError('PASSWORD_LEAKED', ACCOUNT_MESSAGES.passwordLeaked);
	}
	const result = await accountActor(env, session.accountId).changePassword(session.token, parsed.data, widestClientNetworkKey(request), {
		deviceKey: await deviceKey(request),
	});
	if (!result.ok) return refusedByActor(usage, result);
	// The new token sits beside the security view, so an older page that reads only the view still works.
	return jsonResponse(result.token === undefined ? result.security : { ...result.security, token: result.token }, 200);
}

/**
 * Removes the password once a passkey or Google can sign in instead. Only
 * the current password, typed in this request, can remove it (ADR 0015,
 * decision t), so it takes a JSON body and the same limit as changing the
 * password. Signs out every other session.
 */
async function removePassword(request: Request, env: Env, usage: UsageTally): Promise<Response> {
	const session = sessionFrom(request);
	if (session === null) return unauthorized();
	const body = await readJsonBody(request);
	if (!body.ok) return unreadableBody(body);
	const parsed = removePasswordRequestSchema.safeParse(body.value);
	if (!parsed.success) return invalidInput(parsed.error.issues);
	const limited = clientLimited(request, 'passwordChange');
	if (limited !== null) return limited;
	const result = await accountActor(env, session.accountId).removePassword(
		session.token,
		parsed.data,
		usableSignInMethods(env, request),
		widestClientNetworkKey(request),
		{ deviceKey: await deviceKey(request) },
	);
	return result.ok ? jsonResponse(result.security, 200) : refusedByActor(usage, result);
}

/** Takes no body, so it needs no Content-Type. */
async function signOutOthers(request: Request, env: Env, usage: UsageTally): Promise<Response> {
	const session = sessionFrom(request);
	if (session === null) return unauthorized();
	const limited = clientLimited(request, 'accountSession');
	if (limited !== null) return limited;
	const result = await accountActor(env, session.accountId).signOutOthers(session.token, { deviceKey: await deviceKey(request) });
	return result.ok ? jsonResponse(result.security, 200) : refusedByActor(usage, result);
}

function normalizePath(pathname: string): string {
	let end = pathname.length;
	while (end > 1 && pathname[end - 1] === '/') end -= 1;
	return pathname.slice(0, end);
}
