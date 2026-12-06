import {
	IDEA_LIMITS,
	IDEA_SORTS,
	IDEA_STATUSES,
	IDEA_TOPICS,
	cleanIdeaText,
	cleanIdeaTitle,
	ideaApartRequestSchema,
	ideaCommentDraftSchema,
	ideaDraftSchema,
	ideaHiddenRequestSchema,
	ideaLikeRequestSchema,
	ideaPairRequestSchema,
	ideaSimilarRequestSchema,
	ideaStatusRequestSchema,
	ideaUnmergeRequestSchema,
	type IdeaErrorCode,
	type IdeaSort,
	type IdeaStatus,
	type IdeaTopic,
} from '@drawing-games/protocol';

import { verifyAccountToken } from '../accounts/client';
import { isAdminRequest } from '../admin';
import { takeClientToken, type ClientLimitName } from '../client-limits';
import { humanCheckFailed, passesHumanCheck, writesPaused } from '../community/human-check';
import { deviceKey, networkKey } from '../device';
import type { Env } from '../env';
import { bearerToken, bodyRefusalStatus, jsonResponse, methodNotAllowed, notFound, readJsonBody, tooManyRequests } from '../http';
import { findUnkindWord } from '../moderation';
import { describeError } from '../room/log';
import { IDEA_BOARD_NAME, type IdeaBoard, type IdeaRefusal, type IdeaResult } from './idea-board';

const IDEA_ID = /^[A-Za-z0-9_-]{12,32}$/;
const MAX_OFFSET = 100_000;
/** Reads that are the same for every browser may be kept this long. */
const SHARED_READ_CACHE = 'public, max-age=20';
/** The developer's own actions: plenty for a review session, still slow for guessing the key. */
const DEVELOPER_LIMIT: ClientLimitName = 'ideasLike';

const MESSAGES = Object.freeze({
	limited: 'Too many requests from this network. Try again in a moment.',
	device: 'This browser could not be recognised. Reload the page and try again.',
	invalid: 'That could not be read. Reload the page and try again.',
	missing: 'That idea is not on the board any more.',
	missingComment: 'That comment is not there any more.',
	notYours: 'Only the browser that posted this can delete it.',
	taken: 'That was already posted. Reload the page and try again.',
	tooManyIdeas: 'You have posted a lot of ideas today. Try again tomorrow.',
	tooManyComments: 'You have posted a lot of comments today. Try again tomorrow.',
	networkTooManyIdeas: 'Lots of ideas were posted from this internet connection today. Try again tomorrow.',
	networkTooManyComments: 'Lots of comments were posted from this internet connection today. Try again tomorrow.',
	signIn: 'Sign in to show your username, or post as an anonymous player.',
	unkind: 'Please keep it kind. Change the wording and try again.',
	unkindName: 'Your username can’t be shown here. Change it in your account, or post as an anonymous player.',
	titleShort: `Give your idea a title of at least ${IDEA_LIMITS.minTitleLength} letters.`,
	titleLong: `Keep the title under ${IDEA_LIMITS.maxTitleLength} letters.`,
	detailsLong: `Keep the details under ${IDEA_LIMITS.maxDetailsLength} letters.`,
	commentShort: 'Write a little more before you post.',
	commentLong: `Keep a comment under ${IDEA_LIMITS.maxCommentLength} letters.`,
	noteLong: `Keep the note under ${IDEA_LIMITS.maxNoteLength} letters.`,
	sameIdea: 'Pick two different ideas.',
	notMerged: 'That idea is not merged into another one.',
	unavailable: 'The idea board is not available right now.',
});

function board(env: Env): DurableObjectStub<IdeaBoard> {
	return env.IDEA_BOARD.getByName(IDEA_BOARD_NAME);
}

function refuse(status: number, code: IdeaErrorCode, error: string): Response {
	return jsonResponse({ error, code }, status);
}

function limited(request: Request, name: ClientLimitName): Response | null {
	const retryAfterMs = takeClientToken(request, name);
	return retryAfterMs > 0 ? tooManyRequests({ error: MESSAGES.limited, code: 'RATE_LIMITED', retryAfterMs }, retryAfterMs) : null;
}

function refusal(reason: IdeaRefusal, what: 'idea' | 'comment'): Response {
	switch (reason) {
		case 'not-found':
			return refuse(404, 'NOT_FOUND', what === 'idea' ? MESSAGES.missing : MESSAGES.missingComment);
		case 'not-yours':
			return refuse(403, 'FORBIDDEN', MESSAGES.notYours);
		case 'taken':
			return refuse(409, 'CONFLICT', MESSAGES.taken);
		case 'too-many':
			return refuse(429, 'TOO_MANY', what === 'idea' ? MESSAGES.tooManyIdeas : MESSAGES.tooManyComments);
		case 'network-too-many':
			return refuse(429, 'TOO_MANY', what === 'idea' ? MESSAGES.networkTooManyIdeas : MESSAGES.networkTooManyComments);
		case 'same-idea':
			return refuse(422, 'INVALID_INPUT', MESSAGES.sameIdea);
		case 'not-merged':
			return refuse(409, 'CONFLICT', MESSAGES.notMerged);
	}
}

function answer<T>(result: IdeaResult<T>, what: 'idea' | 'comment', status = 200): Response {
	if (!result.ok) return refusal(result.reason, what);
	return result.value === null ? jsonResponse({ ok: true }, status) : jsonResponse(result.value, status);
}

interface BodySchema<T> {
	safeParse(value: unknown): { readonly success: true; readonly data: T } | { readonly success: false };
}

async function readBody<T>(request: Request, schema: BodySchema<T>): Promise<T | Response> {
	const body = await readJsonBody(request);
	if (!body.ok) return refuse(bodyRefusalStatus(body.reason), 'INVALID_INPUT', MESSAGES.invalid);
	const parsed = schema.safeParse(body.value);
	return parsed.success ? parsed.data : refuse(400, 'INVALID_INPUT', MESSAGES.invalid);
}

/** The name shown on a post: the signed-in account's own name, and only when asked for. */
async function shownName(request: Request, env: Env, showName: boolean): Promise<string | null | Response> {
	if (!showName) return null;
	const token = bearerToken(request);
	const account = token === null ? null : await verifyAccountToken(env, token);
	if (account === null) return refuse(401, 'SIGN_IN_NEEDED', MESSAGES.signIn);
	// A name saved before display names went through the word filter is checked again before it goes public.
	return findUnkindWord([account.displayName]) === null ? account.displayName : refuse(422, 'UNKIND', MESSAGES.unkindName);
}

function pickedFrom<T extends string>(allowed: readonly T[], asked: string | null): T[] {
	const wanted = new Set((asked ?? '').split(','));
	return allowed.filter((value) => wanted.has(value));
}

function offsetOf(url: URL): number {
	const offset = Number(url.searchParams.get('offset') ?? '0');
	return Number.isSafeInteger(offset) && offset >= 0 ? Math.min(offset, MAX_OFFSET) : 0;
}

/** `?view=all` is the developer's view, hidden things included. Null when someone else asks for it. */
function includeHidden(request: Request, env: Env, url: URL): boolean | null {
	if (url.searchParams.get('view') !== 'all') return false;
	return isAdminRequest(request, env) ? true : null;
}

function readHeaders(device: string | null, everything: boolean): HeadersInit {
	return device === null && !everything ? { 'Cache-Control': SHARED_READ_CACHE } : {};
}

async function listIdeas(request: Request, env: Env, url: URL): Promise<Response> {
	const everything = includeHidden(request, env, url);
	if (everything === null) return notFound();
	const device = await deviceKey(request);
	const sort = url.searchParams.get('sort');
	const list = await board(env).list({
		sort: IDEA_SORTS.includes(sort as IdeaSort) ? (sort as IdeaSort) : 'liked',
		statuses: pickedFrom<IdeaStatus>(IDEA_STATUSES, url.searchParams.get('status')),
		topics: pickedFrom<IdeaTopic>(IDEA_TOPICS, url.searchParams.get('topic')),
		offset: offsetOf(url),
		device,
		includeHidden: everything,
	});
	return jsonResponse(list, 200, readHeaders(device, everything));
}

async function postIdea(request: Request, env: Env): Promise<Response> {
	const owner = await deviceKey(request);
	if (owner === null) return refuse(400, 'DEVICE_NEEDED', MESSAGES.device);
	const draft = await readBody(request, ideaDraftSchema);
	if (draft instanceof Response) return draft;
	const title = cleanIdeaTitle(draft.title);
	const details = cleanIdeaText(draft.details);
	if (title.length < IDEA_LIMITS.minTitleLength) return refuse(422, 'INVALID_INPUT', MESSAGES.titleShort);
	if (title.length > IDEA_LIMITS.maxTitleLength) return refuse(422, 'INVALID_INPUT', MESSAGES.titleLong);
	if (details.length > IDEA_LIMITS.maxDetailsLength) return refuse(422, 'INVALID_INPUT', MESSAGES.detailsLong);
	if (findUnkindWord([title, details]) !== null) return refuse(422, 'UNKIND', MESSAGES.unkind);
	const author = await shownName(request, env, draft.showName);
	if (author instanceof Response) return author;
	if (!(await passesHumanCheck(request, env, draft.turnstileToken, 'idea'))) return humanCheckFailed();
	const network = await networkKey(request);
	return answer(await board(env).post({ id: draft.id, title, details, topic: draft.topic, author, owner, network }), 'idea', 201);
}

async function similarIdeas(request: Request, env: Env): Promise<Response> {
	const draft = await readBody(request, ideaSimilarRequestSchema);
	if (draft instanceof Response) return draft;
	const title = cleanIdeaTitle(draft.title).slice(0, IDEA_LIMITS.maxTitleLength);
	const details = cleanIdeaText(draft.details ?? '').slice(0, IDEA_LIMITS.maxDetailsLength);
	if (title.length < IDEA_LIMITS.minDraftLengthForSimilar) return jsonResponse({ ideas: [] }, 200);
	return jsonResponse({ ideas: await board(env).similar(title, details, await deviceKey(request)) }, 200);
}

async function lookupIdea(request: Request, env: Env, url: URL, id: string): Promise<Response> {
	const everything = includeHidden(request, env, url);
	if (everything === null) return notFound();
	const device = await deviceKey(request);
	const found = await board(env).lookup(id, device, everything);
	return found === null ? refuse(404, 'NOT_FOUND', MESSAGES.missing) : jsonResponse(found, 200, readHeaders(device, everything));
}

async function deleteIdea(request: Request, env: Env, id: string): Promise<Response> {
	const device = await deviceKey(request);
	if (device === null) return refuse(400, 'DEVICE_NEEDED', MESSAGES.device);
	return answer(await board(env).remove(id, device), 'idea');
}

async function likeIdea(request: Request, env: Env, id: string): Promise<Response> {
	const device = await deviceKey(request);
	if (device === null) return refuse(400, 'DEVICE_NEEDED', MESSAGES.device);
	const body = await readBody(request, ideaLikeRequestSchema);
	if (body instanceof Response) return body;
	return answer(await board(env).setLike(id, device, await networkKey(request), body.liked), 'idea');
}

async function listComments(request: Request, env: Env, url: URL, id: string): Promise<Response> {
	const everything = includeHidden(request, env, url);
	if (everything === null) return notFound();
	const device = await deviceKey(request);
	const comments = await board(env).comments(id, offsetOf(url), device, everything);
	return comments === null ? refuse(404, 'NOT_FOUND', MESSAGES.missing) : jsonResponse(comments, 200, readHeaders(device, everything));
}

async function postComment(request: Request, env: Env, ideaId: string): Promise<Response> {
	const draft = await readBody(request, ideaCommentDraftSchema);
	if (draft instanceof Response) return draft;
	const developer = draft.asDeveloper === true;
	if (developer && !isAdminRequest(request, env)) return notFound();
	const owner = await deviceKey(request);
	if (owner === null && !developer) return refuse(400, 'DEVICE_NEEDED', MESSAGES.device);
	const text = cleanIdeaText(draft.text);
	if (text.length < IDEA_LIMITS.minCommentLength) return refuse(422, 'INVALID_INPUT', MESSAGES.commentShort);
	if (text.length > IDEA_LIMITS.maxCommentLength) return refuse(422, 'INVALID_INPUT', MESSAGES.commentLong);
	if (findUnkindWord([text]) !== null) return refuse(422, 'UNKIND', MESSAGES.unkind);
	const author = developer ? null : await shownName(request, env, draft.showName);
	if (author instanceof Response) return author;
	const network = await networkKey(request);
	return answer(await board(env).addComment({ id: draft.id, ideaId, text, author, owner, network, developer }), 'comment', 201);
}

async function deleteComment(request: Request, env: Env, ideaId: string, commentId: string): Promise<Response> {
	const device = await deviceKey(request);
	if (device === null) return refuse(400, 'DEVICE_NEEDED', MESSAGES.device);
	return answer(await board(env).removeComment(ideaId, commentId, device), 'comment');
}

async function changeStatus(request: Request, env: Env, id: string): Promise<Response> {
	const body = await readBody(request, ideaStatusRequestSchema);
	if (body instanceof Response) return body;
	const note = cleanIdeaText(body.note);
	if (note.length > IDEA_LIMITS.maxNoteLength) return refuse(422, 'INVALID_INPUT', MESSAGES.noteLong);
	return answer(await board(env).setStatus(id, body.status, note), 'idea');
}

async function developerRequest(request: Request, env: Env, action: string): Promise<Response> {
	if (action === 'suggestions') {
		if (request.method !== 'GET') return methodNotAllowed('GET');
		return jsonResponse(await board(env).suggestions(offsetOf(new URL(request.url))), 200);
	}
	if (action === 'merge') {
		if (request.method !== 'POST') return methodNotAllowed('POST');
		const pair = await readBody(request, ideaPairRequestSchema);
		return pair instanceof Response ? pair : answer(await board(env).merge(pair.a, pair.b), 'idea');
	}
	if (action === 'unmerge') {
		if (request.method !== 'POST') return methodNotAllowed('POST');
		const body = await readBody(request, ideaUnmergeRequestSchema);
		return body instanceof Response ? body : answer(await board(env).unmerge(body.id), 'idea');
	}
	if (action === 'apart') {
		if (request.method !== 'PUT') return methodNotAllowed('PUT');
		const body = await readBody(request, ideaApartRequestSchema);
		return body instanceof Response ? body : answer(await board(env).setApart(body.a, body.b, body.apart), 'idea');
	}
	return notFound();
}

async function route(request: Request, env: Env, url: URL): Promise<Response> {
	const [, , first, second, third, fourth, ...rest] = url.pathname.split('/');
	const { method } = request;
	if (rest.length > 0) return notFound();

	if (first === undefined) {
		if (method === 'GET') return limited(request, 'ideasRead') ?? listIdeas(request, env, url);
		if (method === 'POST') return writesPaused(env) ?? limited(request, 'ideasWrite') ?? postIdea(request, env);
		return methodNotAllowed('GET, POST');
	}

	if (first === 'similar' && second === undefined) {
		if (method !== 'POST') return methodNotAllowed('POST');
		return limited(request, 'ideasRead') ?? similarIdeas(request, env);
	}

	if (first === 'admin') {
		if (second === undefined || third !== undefined) return notFound();
		const tooMany = limited(request, DEVELOPER_LIMIT);
		if (tooMany !== null) return tooMany;
		return isAdminRequest(request, env) ? developerRequest(request, env, second) : notFound();
	}

	if (!IDEA_ID.test(first)) return notFound();

	if (second === undefined) {
		if (method === 'GET') return limited(request, 'ideasRead') ?? lookupIdea(request, env, url, first);
		if (method === 'DELETE') return limited(request, 'ideasWrite') ?? deleteIdea(request, env, first);
		return methodNotAllowed('GET, DELETE');
	}

	if (second === 'like' && third === undefined) {
		if (method !== 'PUT') return methodNotAllowed('PUT');
		return writesPaused(env) ?? limited(request, 'ideasLike') ?? likeIdea(request, env, first);
	}

	if ((second === 'status' || second === 'hidden') && third === undefined) {
		const tooMany = limited(request, DEVELOPER_LIMIT);
		if (tooMany !== null) return tooMany;
		if (!isAdminRequest(request, env)) return notFound();
		if (method !== 'PUT') return methodNotAllowed('PUT');
		if (second === 'status') return changeStatus(request, env, first);
		const body = await readBody(request, ideaHiddenRequestSchema);
		return body instanceof Response ? body : answer(await board(env).setHidden(first, body.hidden), 'idea');
	}

	if (second !== 'comments') return notFound();

	if (third === undefined) {
		if (method === 'GET') return limited(request, 'ideasRead') ?? listComments(request, env, url, first);
		if (method === 'POST') return writesPaused(env) ?? limited(request, 'ideasWrite') ?? postComment(request, env, first);
		return methodNotAllowed('GET, POST');
	}

	if (!IDEA_ID.test(third)) return notFound();

	if (fourth === undefined) {
		if (method !== 'DELETE') return methodNotAllowed('DELETE');
		return limited(request, 'ideasWrite') ?? deleteComment(request, env, first, third);
	}

	if (fourth === 'hidden') {
		const tooMany = limited(request, DEVELOPER_LIMIT);
		if (tooMany !== null) return tooMany;
		if (!isAdminRequest(request, env)) return notFound();
		if (method !== 'PUT') return methodNotAllowed('PUT');
		const body = await readBody(request, ideaHiddenRequestSchema);
		return body instanceof Response ? body : answer(await board(env).setCommentHidden(first, third, body.hidden), 'comment');
	}

	return notFound();
}

/**
 * The idea board over HTTP. Every request takes a rate-limit token, every body
 * is read with a size cap and checked against the shared schema, and anything
 * only the developer may do answers "not found" to everyone else.
 */
export async function handleIdeasRequest(request: Request, env: Env, url: URL): Promise<Response> {
	try {
		return await route(request, env, url);
	} catch (error) {
		console.error('ideas: request failed', describeError(error));
		return refuse(503, 'UNAVAILABLE', MESSAGES.unavailable);
	}
}
