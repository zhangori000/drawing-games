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
import { accountActor } from './actor-name';
import { describeError } from './log';
import { ACCOUNT_MESSAGES, rateLimitedMessage, tooManySignupsMessage, type AccountErrorCode, type AccountFailure } from './results';

const STATUS_BY_CODE: Readonly<Record<AccountErrorCode, number>> = Object.freeze({
	INVALID_INPUT: 400,
	USERNAME_TAKEN: 409,
	INVALID_CREDENTIALS: 401,
	RATE_LIMITED: 429,
	UNAUTHORIZED: 401,
	NOT_FOUND: 404,
	INTERNAL: 500,
});

export async function handleAccountsRequest(request: Request, env: Env, url: URL): Promise<Response> {
	if (request.method === 'OPTIONS') return preflightResponse();
	try {
		return await route(request, env, normalizePath(url.pathname));
	} catch (error) {
		console.error('accounts: request failed', describeError(error));
		return accountError('INTERNAL', ACCOUNT_MESSAGES.internal);
	}
}

async function route(request: Request, env: Env, path: string): Promise<Response> {
	const method = request.method;
	switch (path) {
		case '/accounts':
			return method === 'POST' ? signup(request, env) : methodNotAllowed('POST');
		case '/accounts/session':
			if (method === 'POST') return login(request, env);
			if (method === 'DELETE') return logout(request, env);
			return methodNotAllowed('POST, DELETE');
		case '/accounts/me':
			if (method === 'GET') return getMe(request, env);
			if (method === 'PATCH') return updateMe(request, env);
			return methodNotAllowed('GET, PATCH');
		default:
			return accountError('NOT_FOUND', 'Not found');
	}
}

async function signup(request: Request, env: Env): Promise<Response> {
	const body = await readJsonBody(request);
	if (!body.ok) return unreadableBody(body);
	const parsed = signupRequestSchema.safeParse(body.value);
	if (!parsed.success) return invalidInput(parsed.error.issues);
	const limited = clientLimited(request, 'signup');
	if (limited !== null) return limited;
	const result = await accountActor(env, parsed.data.username).signup(parsed.data);
	return result.ok ? jsonResponse({ token: result.token, profile: result.profile }, 201) : failureResponse(result);
}

async function login(request: Request, env: Env): Promise<Response> {
	const body = await readJsonBody(request);
	if (!body.ok) return unreadableBody(body);
	const parsed = loginRequestSchema.safeParse(body.value);
	if (!parsed.success) return invalidInput(parsed.error.issues);
	const limited = clientLimited(request, 'login');
	if (limited !== null) return limited;
	const result = await accountActor(env, parsed.data.username).login(parsed.data, widestClientNetworkKey(request));
	return result.ok ? jsonResponse({ token: result.token, profile: result.profile }, 200) : failureResponse(result);
}

async function logout(request: Request, env: Env): Promise<Response> {
	const session = sessionFrom(request);
	if (session === null) return unauthorized();
	await accountActor(env, session.accountId).logout(session.token);
	return new Response(null, { status: 204, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } });
}

async function getMe(request: Request, env: Env): Promise<Response> {
	const session = sessionFrom(request);
	if (session === null) return unauthorized();
	const profile = await accountActor(env, session.accountId).getProfile(session.token);
	return profile === null ? unauthorized() : jsonResponse(profile, 200);
}

async function updateMe(request: Request, env: Env): Promise<Response> {
	const session = sessionFrom(request);
	if (session === null) return unauthorized();
	const body = await readJsonBody(request);
	if (!body.ok) return unreadableBody(body);
	const parsed = updateProfileRequestSchema.safeParse(body.value);
	if (!parsed.success) return invalidInput(parsed.error.issues);
	const result = await accountActor(env, session.accountId).updateDisplayName(session.token, parsed.data.displayName);
	return result.ok ? jsonResponse(result.profile, 200) : failureResponse(result);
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

function clientLimited(request: Request, name: Extract<ClientLimitName, 'signup' | 'login'>): Response | null {
	const retryAfterMs = takeClientToken(request, name);
	if (retryAfterMs === 0) return null;
	const message = name === 'signup' ? tooManySignupsMessage(retryAfterMs) : rateLimitedMessage(retryAfterMs);
	return failureResponse({ ok: false, code: 'RATE_LIMITED', error: message, retryAfterMs });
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
