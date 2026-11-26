import {
	accountIdFromToken,
	loginRequestSchema,
	signupRequestSchema,
	updateProfileRequestSchema,
	type AccountErrorBody,
} from '@drawing-games/protocol';

import { takeClientToken, widestClientNetworkKey, type ClientLimitName } from '../client-limits';
import type { Env } from '../env';
import { bearerToken, CORS_HEADERS, jsonResponse, methodNotAllowed, preflightResponse, readJsonBody, type JsonBodyResult } from '../http';
import { retryAfterSeconds } from '../rate-limit';
import type { UsageTally } from '../usage/tally';
import { countRefusedAccountCall } from './account-actor';
import { accountActor } from './actor-name';
import { describeError } from './log';
import {
	ACCOUNT_MESSAGES,
	accountFailure,
	rateLimitedMessage,
	tooManySignupsMessage,
	type AccountErrorCode,
	type AccountFailure,
} from './results';

const STATUS_BY_CODE: Readonly<Record<AccountErrorCode, number>> = Object.freeze({
	INVALID_INPUT: 400,
	USERNAME_TAKEN: 409,
	INVALID_CREDENTIALS: 401,
	RATE_LIMITED: 429,
	UNAUTHORIZED: 401,
	NOT_FOUND: 404,
	INTERNAL: 500,
});

const ACCOUNT_REQUESTS_LIMITED = 'Too many account requests from this network. Try again in a moment.';

type AccountRouteLimit = Extract<ClientLimitName, 'signup' | 'login' | 'accountSession'>;

const LIMITED_MESSAGE: Readonly<Record<AccountRouteLimit, (retryAfterMs: number) => string>> = Object.freeze({
	signup: tooManySignupsMessage,
	login: rateLimitedMessage,
	accountSession: () => ACCOUNT_REQUESTS_LIMITED,
});

export async function handleAccountsRequest(request: Request, env: Env, url: URL, usage: UsageTally): Promise<Response> {
	if (request.method === 'OPTIONS') return preflightResponse();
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
		default:
			return accountError('NOT_FOUND', 'Not found');
	}
}

async function signup(request: Request, env: Env, usage: UsageTally): Promise<Response> {
	const body = await readJsonBody(request);
	if (!body.ok) return unreadableBody(body);
	const parsed = signupRequestSchema.safeParse(body.value);
	if (!parsed.success) return invalidInput(parsed.error.issues);
	const limited = clientLimited(request, 'signup');
	if (limited !== null) return limited;
	const result = await accountActor(env, parsed.data.username).signup(parsed.data);
	return result.ok ? jsonResponse({ token: result.token, profile: result.profile }, 201) : refusedByActor(usage, result);
}

async function login(request: Request, env: Env, usage: UsageTally): Promise<Response> {
	const body = await readJsonBody(request);
	if (!body.ok) return unreadableBody(body);
	const parsed = loginRequestSchema.safeParse(body.value);
	if (!parsed.success) return invalidInput(parsed.error.issues);
	const limited = clientLimited(request, 'login');
	if (limited !== null) return limited;
	const result = await accountActor(env, parsed.data.username).login(parsed.data, widestClientNetworkKey(request));
	return result.ok ? jsonResponse({ token: result.token, profile: result.profile }, 200) : refusedByActor(usage, result);
}

async function logout(request: Request, env: Env, usage: UsageTally): Promise<Response> {
	const session = sessionFrom(request);
	if (session === null) return unauthorized();
	const limited = clientLimited(request, 'accountSession');
	if (limited !== null) return limited;
	const signedOut = await accountActor(env, session.accountId).logout(session.token);
	if (!signedOut) countRefusedAccountCall(usage);
	return new Response(null, { status: 204, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } });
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

interface BearerSession {
	readonly token: string;
	readonly accountId: string;
}

function sessionFrom(request: Request): BearerSession | null {
	const token = bearerToken(request);
	const accountId = token === null ? null : accountIdFromToken(token);
	return token === null || accountId === null ? null : { token, accountId };
}

function normalizePath(pathname: string): string {
	let end = pathname.length;
	while (end > 1 && pathname[end - 1] === '/') end -= 1;
	return pathname.slice(0, end);
}

function accountError(code: AccountErrorCode, error: string, headers?: HeadersInit, status = STATUS_BY_CODE[code]): Response {
	const body: AccountErrorBody = { error, code };
	return jsonResponse(body, status, headers);
}

function failureResponse(failure: AccountFailure): Response {
	const headers: Record<string, string> = {};
	if (failure.retryAfterMs !== undefined) headers['Retry-After'] = retryAfterSeconds(failure.retryAfterMs);
	return accountError(failure.code, failure.error, headers);
}

function refusedByActor(usage: UsageTally, failure: AccountFailure): Response {
	countRefusedAccountCall(usage);
	return failureResponse(failure);
}

function clientLimited(request: Request, name: AccountRouteLimit): Response | null {
	const retryAfterMs = takeClientToken(request, name);
	if (retryAfterMs === 0) return null;
	return failureResponse({ ok: false, code: 'RATE_LIMITED', error: LIMITED_MESSAGE[name](retryAfterMs), retryAfterMs });
}

function unauthorized(): Response {
	return accountError('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
}

interface ValidationIssue {
	readonly path: readonly PropertyKey[];
	readonly message: string;
}

function unreadableBody(body: Extract<JsonBodyResult, { ok: false }>): Response {
	return body.reason === 'too-large'
		? accountError('INVALID_INPUT', ACCOUNT_MESSAGES.bodyTooLarge, undefined, 413)
		: accountError('INVALID_INPUT', ACCOUNT_MESSAGES.bodyNotObject);
}

function invalidInput(issues: readonly ValidationIssue[]): Response {
	const [issue] = issues;
	if (issue === undefined) return accountError('INVALID_INPUT', 'Check the form and try again.');
	const field = issue.path.map(String).join('.');
	return accountError('INVALID_INPUT', field.length > 0 ? `${field}: ${issue.message}` : issue.message);
}
