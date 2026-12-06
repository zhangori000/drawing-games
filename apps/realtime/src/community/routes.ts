import {
	COMMUNITY_LIMITS,
	COMMUNITY_OWNER_KEY_HEADER,
	COMMUNITY_SORTS,
	COMMUNITY_TOPICS,
	communityPackDraftSchema,
	communityReportSchema,
	type CommunitySort,
	type CommunityTopic,
} from '@drawing-games/protocol';

import { verifyAccountToken } from '../accounts/client';
import { isAdminRequest } from '../admin';
import { takeClientToken, type ClientLimitName } from '../client-limits';
import { deviceKey, networkKey, secretHash } from '../device';
import { flagOn, type Env } from '../env';
import { bearerToken, bodyRefusalStatus, jsonResponse, methodNotAllowed, notFound, readJsonBody, tooManyRequests } from '../http';
import { findUnkindWord } from '../moderation';
import { describeError } from '../room/log';
import { cleanPackDraft, cleanQuery, type CleanPack } from './clean';
import { humanCheckFailed, passesHumanCheck, writesPaused } from './human-check';
import { PACK_LIBRARY_NAME, type PackLibrary, type PackQuery, type ShareRefusal } from './pack-library';

const PACK_ID = /^[A-Za-z0-9_-]{8,32}$/;
const OWNER_KEY = /^[A-Za-z0-9_-]{16,64}$/;
const MAX_PACK_BODY_BYTES = COMMUNITY_LIMITS.maxPackBytes + 32 * 1024;
/** How long a browser, and with LIST_EDGE_CACHE on each Cloudflare data center, may keep a pack list. */
export const LIST_CACHE_SECONDS = 20;
const LIST_CACHE = `public, max-age=${LIST_CACHE_SECONDS}`;
/** Bump when the list's shape changes, so data centers stop serving the old one at once. */
const LIST_CACHE_VERSION = '1';

const MESSAGES = Object.freeze({
	limited: 'Too many requests from this network. Try again in a moment.',
	device: 'This browser could not be recognised. Reload the page and try again.',
	invalid: 'That pack could not be read. Reload the page and try again.',
	missing: 'That word pack is not shared any more.',
	notOwner: 'Only the browser that shared this pack can change it.',
	tooManyToday: 'You have shared a lot of packs today. Try again tomorrow.',
	// Also the answer on a busy day, when each connection may share only a few,
	// and the window is the last 24 hours, not the calendar day.
	networkTooManyToday: 'This internet connection has shared all the packs it can for now. Try again later.',
	tooMany: 'You have shared as many packs as one browser can. Stop sharing one to share another.',
	networkTooMany: 'This internet connection has shared as many packs as it can this month. Stop sharing one, or try again in a few days.',
	sharingFull: 'So many packs were shared today that sharing is full until tomorrow. Playing still works.',
	unavailable: 'Community word packs are not available right now.',
	changed: 'The maker changed this pack after you loaded the list. Look at it again before you decide.',
	unkindName: 'Your username can’t go on a shared pack. Change it in your account, or share without your name.',
});

function library(env: Env): DurableObjectStub<PackLibrary> {
	return env.PACK_LIBRARY.getByName(PACK_LIBRARY_NAME);
}

function refuse(status: number, code: string, error: string): Response {
	return jsonResponse({ error, code }, status);
}

function limited(request: Request, name: ClientLimitName): Response | null {
	const retryAfterMs = takeClientToken(request, name);
	return retryAfterMs > 0 ? tooManyRequests({ error: MESSAGES.limited, code: 'RATE_LIMITED', retryAfterMs }, retryAfterMs) : null;
}

function newOwnerKey(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(24));
	return btoa(String.fromCharCode(...bytes))
		.replace(/\+/g, '-')
		.replace(/\//g, '_');
}

/**
 * The pack's owner key: from the X-Owner-Key header, so it never sits in a URL
 * that reaches logs. Older open tabs still send it in the body or as
 * `?owner=`; the header wins when both are there.
 */
function ownerKeyOf(request: Request, fallback: unknown): string | null {
	const header = request.headers.get(COMMUNITY_OWNER_KEY_HEADER);
	const key = header ?? fallback;
	return typeof key === 'string' && OWNER_KEY.test(key) ? key : null;
}

/**
 * The name shown on a pack: the signed-in account's own name, and only when
 * asked for. A name saved before display names went through the word filter
 * is checked again here, so it cannot go public on a pack.
 */
async function makerName(request: Request, env: Env, pack: CleanPack): Promise<string | null | Response> {
	if (!pack.showName) return null;
	const token = bearerToken(request);
	if (token === null) return null;
	const name = (await verifyAccountToken(env, token))?.displayName ?? null;
	return name !== null && findUnkindWord([name]) !== null ? refuse(422, 'UNKIND', MESSAGES.unkindName) : name;
}

interface Draft {
	readonly pack: CleanPack;
	readonly ownerKey: unknown;
	readonly turnstileToken: unknown;
}

async function readDraft(request: Request): Promise<Draft | Response> {
	const body = await readJsonBody(request, MAX_PACK_BODY_BYTES);
	if (!body.ok) return refuse(bodyRefusalStatus(body.reason), 'INVALID', MESSAGES.invalid);
	const draft = communityPackDraftSchema.safeParse(body.value.draft);
	if (!draft.success) return refuse(400, 'INVALID', MESSAGES.invalid);
	const cleaned = cleanPackDraft(draft.data);
	if (!cleaned.ok) return refuse(422, cleaned.code, cleaned.message);
	return { pack: cleaned.pack, ownerKey: body.value.ownerKey, turnstileToken: body.value.turnstileToken };
}

export function listQuery(url: URL): PackQuery {
	const sort = url.searchParams.get('sort') ?? '';
	const asked = new Set((url.searchParams.get('topics') ?? '').split(','));
	const offset = Number(url.searchParams.get('offset') ?? '0');
	return {
		query: cleanQuery(url.searchParams.get('q')),
		topics: COMMUNITY_TOPICS.filter((topic: CommunityTopic) => asked.has(topic)),
		sort: (COMMUNITY_SORTS as readonly string[]).includes(sort) ? (sort as CommunitySort) : 'played',
		withDefinitions: url.searchParams.get('defs') === '1',
		kidFriendly: url.searchParams.get('kid') === '1',
		offset: Number.isSafeInteger(offset) && offset >= 0 && offset <= 10_000 ? offset : 0,
	};
}

/**
 * The edge cache key: the list as the library understands it, not as typed,
 * so `?q=Zebra&sort=bogus` and `?q=zebra` share one entry and junk
 * parameters cannot fill the cache.
 */
export function listCacheKey(url: URL, query: PackQuery): string {
	const params = new URLSearchParams({
		v: LIST_CACHE_VERSION,
		q: query.query,
		topics: query.topics.join(','),
		sort: query.sort,
		defs: query.withDefinitions ? '1' : '0',
		kid: query.kidFriendly ? '1' : '0',
		offset: String(query.offset),
	});
	return `${url.origin}/community/packs?${params.toString()}`;
}

/**
 * The pack list. The answer is the same for every browser (no likes or "mine"
 * in it), so with LIST_EDGE_CACHE on it is kept in each Cloudflare data
 * center's cache for 20 seconds and most visitors never reach the library.
 * The Cache API only works when the Worker runs on a custom domain; on
 * workers.dev it does nothing.
 */
async function listPacks(request: Request, env: Env, url: URL): Promise<Response> {
	const query = listQuery(url);
	const edge = flagOn(env.LIST_EDGE_CACHE) && request.headers.get('Authorization') === null ? caches.default : null;
	const key = edge === null ? null : listCacheKey(url, query);
	if (edge !== null && key !== null) {
		const cached = await edge.match(key).catch(() => undefined);
		if (cached !== undefined) return cached;
	}
	const response = jsonResponse(await library(env).list(query), 200, { 'Cache-Control': LIST_CACHE });
	if (edge !== null && key !== null) {
		await edge.put(key, response.clone()).catch((error: unknown) => console.warn('community: list not cached', describeError(error)));
	}
	return response;
}

function shareRefusal(result: ShareRefusal): Response {
	switch (result.code) {
		case 'TOO_MANY_TODAY':
			return refuse(429, result.code, result.by === 'device' ? MESSAGES.tooManyToday : MESSAGES.networkTooManyToday);
		case 'TOO_MANY':
			return refuse(409, result.code, result.by === 'device' ? MESSAGES.tooMany : MESSAGES.networkTooMany);
		case 'SHARING_FULL':
			return refuse(429, result.code, MESSAGES.sharingFull);
		case 'NOT_OWNER':
			return refuse(403, result.code, MESSAGES.notOwner);
		case 'NOT_FOUND':
			return refuse(404, result.code, MESSAGES.missing);
	}
}

async function sharePack(request: Request, env: Env): Promise<Response> {
	const device = await deviceKey(request);
	if (device === null) return refuse(400, 'DEVICE', MESSAGES.device);
	const draft = await readDraft(request);
	if (draft instanceof Response) return draft;
	if (!(await passesHumanCheck(request, env, draft.turnstileToken, 'share'))) return humanCheckFailed();
	const maker = await makerName(request, env, draft.pack);
	if (maker instanceof Response) return maker;
	const ownerKey = newOwnerKey();
	const result = await library(env).share(draft.pack, {
		deviceHash: device,
		networkHash: await networkKey(request),
		ownerHash: await secretHash(ownerKey),
		maker,
	});
	return result.ok ? jsonResponse({ pack: result.pack, ownerKey }, 201) : shareRefusal(result);
}

async function changePack(request: Request, env: Env, id: string): Promise<Response> {
	const draft = await readDraft(request);
	if (draft instanceof Response) return draft;
	const ownerKey = ownerKeyOf(request, draft.ownerKey);
	if (ownerKey === null) return refuse(403, 'NOT_OWNER', MESSAGES.notOwner);
	const maker = await makerName(request, env, draft.pack);
	if (maker instanceof Response) return maker;
	const result = await library(env).change(id, await secretHash(ownerKey), draft.pack, maker, await deviceKey(request));
	return result.ok ? jsonResponse({ pack: result.pack }, 200) : shareRefusal(result);
}

async function stopSharingPack(request: Request, env: Env, id: string): Promise<Response> {
	let fallback: unknown = null;
	if (!request.headers.has(COMMUNITY_OWNER_KEY_HEADER)) {
		const body = await readJsonBody(request);
		if (!body.ok && body.reason === 'unsupported-type') return refuse(415, 'INVALID', MESSAGES.invalid);
		fallback = body.ok ? body.value.ownerKey : null;
	}
	const ownerKey = ownerKeyOf(request, fallback);
	if (ownerKey === null) return refuse(403, 'NOT_OWNER', MESSAGES.notOwner);
	const result = await library(env).stopSharing(id, await secretHash(ownerKey));
	if (result === 'removed') return jsonResponse({ removed: true }, 200);
	return result === 'NOT_OWNER' ? refuse(403, result, MESSAGES.notOwner) : refuse(404, result, MESSAGES.missing);
}

async function reportPack(request: Request, env: Env, id: string): Promise<Response> {
	const device = await deviceKey(request);
	if (device === null) return refuse(400, 'DEVICE', MESSAGES.device);
	const body = await readJsonBody(request);
	if (!body.ok) return refuse(bodyRefusalStatus(body.reason), 'INVALID', MESSAGES.invalid);
	const report = communityReportSchema.safeParse(body.value);
	if (!report.success) return refuse(400, 'INVALID', MESSAGES.invalid);
	if (!(await passesHumanCheck(request, env, report.data.turnstileToken, 'report'))) return humanCheckFailed();
	const note = Array.from((report.data.note ?? '').replace(/\s+/g, ' ').trim())
		.slice(0, COMMUNITY_LIMITS.maxNoteLength)
		.join('');
	const reported = await library(env).report(id, device, await networkKey(request), report.data.reason, note);
	return reported ? jsonResponse({ reported: true }, 200) : refuse(404, 'NOT_FOUND', MESSAGES.missing);
}

async function packRoute(request: Request, env: Env, url: URL, id: string, action: string | null): Promise<Response> {
	if (action === null) {
		if (request.method === 'GET') {
			const ownerKey = ownerKeyOf(request, url.searchParams.get('owner'));
			const pack = await library(env).get(
				id,
				await deviceKey(request),
				ownerKey === null ? null : await secretHash(ownerKey),
				isAdminRequest(request, env),
			);
			return pack === null ? refuse(404, 'NOT_FOUND', MESSAGES.missing) : jsonResponse({ pack }, 200);
		}
		if (request.method === 'PUT') return writesPaused(env) ?? limited(request, 'communityWrite') ?? changePack(request, env, id);
		if (request.method === 'DELETE') return limited(request, 'communityWrite') ?? stopSharingPack(request, env, id);
		return methodNotAllowed('GET, PUT, DELETE');
	}
	if (request.method !== 'POST') return methodNotAllowed('POST');
	if (action === 'like') {
		const blocked = writesPaused(env) ?? limited(request, 'communityLike');
		if (blocked) return blocked;
		const device = await deviceKey(request);
		if (device === null) return refuse(400, 'DEVICE', MESSAGES.device);
		const like = await library(env).like(id, device, await networkKey(request));
		return like === null ? refuse(404, 'NOT_FOUND', MESSAGES.missing) : jsonResponse(like, 200);
	}
	if (action === 'play') {
		const blocked = writesPaused(env) ?? limited(request, 'communityLike');
		if (blocked) return blocked;
		const device = await deviceKey(request);
		if (device === null) return refuse(400, 'DEVICE_REQUIRED', MESSAGES.device);
		const counted = await library(env).countPlay(id, device, await networkKey(request));
		return counted ? jsonResponse({ counted: true }, 200) : refuse(404, 'NOT_FOUND', MESSAGES.missing);
	}
	if (action === 'report') return writesPaused(env) ?? limited(request, 'communityWrite') ?? reportPack(request, env, id);
	if (action === 'review') {
		// The limit comes before the key check, so the key cannot be guessed at speed (review finding F9).
		const blocked = limited(request, 'adminRead');
		if (blocked) return blocked;
		if (!isAdminRequest(request, env)) return notFound();
		const body = await readJsonBody(request);
		if (!body.ok && body.reason === 'unsupported-type') return refuse(415, 'INVALID', MESSAGES.invalid);
		const decision = body.ok ? body.value.action : null;
		if (decision !== 'hide' && decision !== 'restore' && decision !== 'remove') return refuse(400, 'INVALID', MESSAGES.invalid);
		// The version the developer looked at; a restore of a pack edited since is refused.
		const seen = body.ok ? body.value.updatedAt : undefined;
		if (seen !== undefined && (typeof seen !== 'number' || !Number.isSafeInteger(seen))) return refuse(400, 'INVALID', MESSAGES.invalid);
		const reviewed = await library(env).review(id, decision, seen ?? null);
		if (reviewed === 'CHANGED') return refuse(409, reviewed, MESSAGES.changed);
		return reviewed === 'done' ? jsonResponse({ done: true }, 200) : refuse(404, reviewed, MESSAGES.missing);
	}
	return notFound();
}

async function route(request: Request, env: Env, url: URL): Promise<Response> {
	const parts = url.pathname.split('/').filter((part) => part.length > 0);
	if (parts[1] === 'reports' && parts.length === 2) {
		if (request.method !== 'GET') return methodNotAllowed('GET');
		const blocked = limited(request, 'adminRead');
		if (blocked) return blocked;
		if (!isAdminRequest(request, env)) return notFound();
		return jsonResponse({ packs: await library(env).reported() }, 200);
	}
	if (parts[1] !== 'packs' || parts.length > 4) return notFound();
	if (parts.length === 2) {
		if (request.method === 'GET') return limited(request, 'communityRead') ?? listPacks(request, env, url);
		if (request.method === 'POST') return writesPaused(env) ?? limited(request, 'communityWrite') ?? sharePack(request, env);
		return methodNotAllowed('GET, POST');
	}
	const id = parts[2] ?? '';
	if (!PACK_ID.test(id)) return refuse(404, 'NOT_FOUND', MESSAGES.missing);
	if (request.method === 'GET') {
		const blocked = limited(request, 'communityRead');
		if (blocked) return blocked;
	}
	return packRoute(request, env, url, id, parts[3] ?? null);
}

export async function handleCommunityRequest(request: Request, env: Env, url: URL): Promise<Response> {
	try {
		return await route(request, env, url);
	} catch (error) {
		console.error('community: request failed', describeError(error));
		return jsonResponse({ error: MESSAGES.unavailable, code: 'UNAVAILABLE' }, 503);
	}
}
