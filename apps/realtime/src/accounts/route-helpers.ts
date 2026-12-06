import { accountIdFromToken, type AccountErrorBody } from '@drawing-games/protocol';

import { takeClientToken, type ClientLimitName } from '../client-limits';
import { bearerToken, jsonResponse, type JsonBodyResult } from '../http';
import { retryAfterSeconds } from '../rate-limit';
import type { UsageTally } from '../usage/tally';
import { countRefusedAccountCall } from './account-actor';
import { ACCOUNT_MESSAGES, rateLimitedMessage, tooManySignupsMessage, type AccountErrorCode, type AccountFailure } from './results';

/** Shared by the account, passkey and Google routes. */

const STATUS_BY_CODE: Readonly<Record<AccountErrorCode, number>> = Object.freeze({
	INVALID_INPUT: 400,
	USERNAME_TAKEN: 409,
	INVALID_CREDENTIALS: 401,
	RATE_LIMITED: 429,
	UNAUTHORIZED: 401,
	NOT_FOUND: 404,
	INTERNAL: 500,
	TURNSTILE_REQUIRED: 403,
	// Never 401: the web app treats 401 as "this session has ended".
	REAUTH_REQUIRED: 403,
	PASSWORD_LEAKED: 400,
	WRONG_PASSWORD: 403,
	PASSKEY_FAILED: 400,
	PASSKEY_IN_USE: 409,
	LAST_SIGN_IN_METHOD: 409,
	GOOGLE_FAILED: 400,
	GOOGLE_IN_USE: 409,
	// Never 401, like REAUTH_REQUIRED: the session is still good.
	MASTER_KEY_REQUIRED: 403,
});

const ACCOUNT_REQUESTS_LIMITED = 'Too many account requests from this network. Try again in a moment.';
const BODY_NOT_JSON = 'Reload the page and try again.';

export type AccountRouteLimit = Extract<
	ClientLimitName,
	'signup' | 'login' | 'accountSession' | 'passwordChange' | 'passkeyOptions' | 'passkeyVerify' | 'googleSignIn'
>;

const LIMITED_MESSAGE: Readonly<Record<AccountRouteLimit, (retryAfterMs: number) => string>> = Object.freeze({
	signup: tooManySignupsMessage,
	login: rateLimitedMessage,
	accountSession: () => ACCOUNT_REQUESTS_LIMITED,
	passwordChange: () => ACCOUNT_REQUESTS_LIMITED,
	passkeyOptions: () => ACCOUNT_REQUESTS_LIMITED,
	passkeyVerify: rateLimitedMessage,
	googleSignIn: rateLimitedMessage,
});

export interface BearerSession {
	readonly token: string;
	readonly accountId: string;
}

export function sessionFrom(request: Request): BearerSession | null {
	const token = bearerToken(request);
	const accountId = token === null ? null : accountIdFromToken(token);
	return token === null || accountId === null ? null : { token, accountId };
}

export function clientAddress(request: Request): string | null {
	return request.headers.get('CF-Connecting-IP');
}

export function accountError(code: AccountErrorCode, error: string, headers?: HeadersInit, status = STATUS_BY_CODE[code]): Response {
	const body: AccountErrorBody = { error, code };
	return jsonResponse(body, status, headers);
}

export function failureResponse(failure: AccountFailure): Response {
	const headers: Record<string, string> = {};
	if (failure.retryAfterMs !== undefined) headers['Retry-After'] = retryAfterSeconds(failure.retryAfterMs);
	return accountError(failure.code, failure.error, headers);
}

export function refusedByActor(usage: UsageTally, failure: AccountFailure): Response {
	countRefusedAccountCall(usage);
	return failureResponse(failure);
}

export function clientLimited(request: Request, name: AccountRouteLimit): Response | null {
	const retryAfterMs = takeClientToken(request, name);
	if (retryAfterMs === 0) return null;
	return failureResponse({ ok: false, code: 'RATE_LIMITED', error: LIMITED_MESSAGE[name](retryAfterMs), retryAfterMs });
}

export function unauthorized(): Response {
	return accountError('UNAUTHORIZED', ACCOUNT_MESSAGES.unauthorized);
}

interface ValidationIssue {
	readonly path: readonly PropertyKey[];
	readonly message: string;
}

export function unreadableBody(body: Extract<JsonBodyResult, { ok: false }>): Response {
	if (body.reason === 'unsupported-type') return accountError('INVALID_INPUT', BODY_NOT_JSON, undefined, 415);
	return body.reason === 'too-large'
		? accountError('INVALID_INPUT', ACCOUNT_MESSAGES.bodyTooLarge, undefined, 413)
		: accountError('INVALID_INPUT', ACCOUNT_MESSAGES.bodyNotObject);
}

/**
 * The first problem, in the schema's own words. Field names such as
 * "newPassword" never reach the player.
 */
export function invalidInput(issues: readonly ValidationIssue[]): Response {
	const [issue] = issues;
	const message = issue?.message.trim() ?? '';
	return accountError('INVALID_INPUT', message.length > 0 ? message : 'Check the form and try again.');
}
