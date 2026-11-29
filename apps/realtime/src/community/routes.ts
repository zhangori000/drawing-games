import {
	COMMUNITY_LIMITS,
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
import { deviceKey, secretHash } from '../device';
import type { Env } from '../env';
import { bearerToken, jsonResponse, methodNotAllowed, notFound, readJsonBody, tooManyRequests } from '../http';
import { describeError } from '../room/log';
import { cleanPackDraft, cleanQuery, type CleanPack } from './clean';
import { PACK_LIBRARY_NAME, type PackLibrary } from './pack-library';

const PACK_ID = /^[A-Za-z0-9_-]{8,32}$/;
const OWNER_KEY = /^[A-Za-z0-9_-]{16,64}$/;
const MAX_PACK_BODY_BYTES = COMMUNITY_LIMITS.maxPackBytes + 32 * 1024;
const LIST_CACHE = 'public, max-age=20';

const MESSAGES = Object.freeze({
	limited: 'Too many requests from this network. Try again in a moment.',
	device: 'This browser could not be recognised. Reload the page and try again.',
	invalid: 'That pack could not be read. Reload the page and try again.',
	missing: 'That word pack is not shared any more.',
	notOwner: 'Only the browser that shared this pack can change it.',
	tooManyToday: 'You have shared a lot of packs today. Try again tomorrow.',
	tooMany: 'You have shared as many packs as one browser can. Stop sharing one to share another.',
	unavailable: 'Community word packs are not available right now.',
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

/** The name shown on a pack: the signed-in account's own name, and only when asked for. */
async function makerName(request: Request, env: Env, pack: CleanPack): Promise<string | null> {
	if (!pack.showName) return null;
	const token = bearerToken(request);
	if (token === null) return null;
	return (await verifyAccountToken(env, token))?.displayName ?? null;
}

async function readDraft(request: Request): Promise<{ pack: CleanPack; ownerKey: string | null } | Response> {
	const body = await readJsonBody(request, MAX_PACK_BODY_BYTES);
	if (!body.ok) return refuse(body.reason === 'too-large' ? 413 : 400, 'INVALID', MESSAGES.invalid);
	const draft = communityPackDraftSchema.safeParse(body.value.draft);
	if (!draft.success) return refuse(400, 'INVALID', MESSAGES.invalid);
	const cleaned = cleanPackDraft(draft.data);
	if (!cleaned.ok) return refuse(422, cleaned.code, cleaned.message);
	const ownerKey = typeof body.value.ownerKey === 'string' && OWNER_KEY.test(body.value.ownerKey) ? body.value.ownerKey : null;
	return { pack: cleaned.pack, ownerKey };
}

function listQuery(url: URL) {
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

async function sharePack(request: Request, env: Env): Promise<Response> {
	const device = await deviceKey(request);
	if (device === null) return refuse(400, 'DEVICE', MESSAGES.device);
	const draft = await readDraft(request);
	if (draft instanceof Response) return draft;
	const ownerKey = newOwnerKey();
	const result = await library(env).share(draft.pack, {
		deviceHash: device,
		ownerHash: await secretHash(ownerKey),
		maker: await makerName(request, env, draft.pack),
	});
	if (!result.ok) {
		return result.code === 'TOO_MANY_TODAY'
			? refuse(429, result.code, MESSAGES.tooManyToday)
			: refuse(409, result.code, result.code === 'TOO_MANY' ? MESSAGES.tooMany : MESSAGES.missing);
	}
	return jsonResponse({ pack: result.pack, ownerKey }, 201);
}

async function changePack(request: Request, env: Env, id: string): Promise<Response> {
	const draft = await readDraft(request);
	if (draft instanceof Response) return draft;
	if (draft.ownerKey === null) return refuse(403, 'NOT_OWNER', MESSAGES.notOwner);
	const result = await library(env).change(
		id,
		await secretHash(draft.ownerKey),
		draft.pack,
		await makerName(request, env, draft.pack),
		await deviceKey(request),
	);
	if (result.ok) return jsonResponse({ pack: result.pack }, 200);
	return result.code === 'NOT_OWNER' ? refuse(403, result.code, MESSAGES.notOwner) : refuse(404, 'NOT_FOUND', MESSAGES.missing);
}

async function stopSharingPack(request: Request, env: Env, id: string): Promise<Response> {
	const body = await readJsonBody(request);
	const ownerKey = body.ok && typeof body.value.ownerKey === 'string' && OWNER_KEY.test(body.value.ownerKey) ? body.value.ownerKey : null;
	if (ownerKey === null) return refuse(403, 'NOT_OWNER', MESSAGES.notOwner);
	const result = await library(env).stopSharing(id, await secretHash(ownerKey));
	if (result === 'removed') return jsonResponse({ removed: true }, 200);
	return result === 'NOT_OWNER' ? refuse(403, result, MESSAGES.notOwner) : refuse(404, result, MESSAGES.missing);
}

async function packRoute(request: Request, env: Env, url: URL, id: string, action: string | null): Promise<Response> {
	if (action === null) {
		if (request.method === 'GET') {
			const ownerKey = url.searchParams.get('owner');
			const pack = await library(env).get(
				id,
				await deviceKey(request),
				ownerKey !== null && OWNER_KEY.test(ownerKey) ? await secretHash(ownerKey) : null,
			);
			return pack === null ? refuse(404, 'NOT_FOUND', MESSAGES.missing) : jsonResponse({ pack }, 200);
		}
		if (request.method === 'PUT') return limited(request, 'communityWrite') ?? changePack(request, env, id);
		if (request.method === 'DELETE') return limited(request, 'communityWrite') ?? stopSharingPack(request, env, id);
		return methodNotAllowed('GET, PUT, DELETE');
	}
	if (request.method !== 'POST') return methodNotAllowed('POST');
	if (action === 'like') {
		const blocked = limited(request, 'communityLike');
		if (blocked) return blocked;
		const device = await deviceKey(request);
		if (device === null) return refuse(400, 'DEVICE', MESSAGES.device);
		const like = await library(env).like(id, device);
		return like === null ? refuse(404, 'NOT_FOUND', MESSAGES.missing) : jsonResponse(like, 200);
	}
	if (action === 'play') {
		const blocked = limited(request, 'communityLike');
		if (blocked) return blocked;
		const counted = await library(env).countPlay(id, await deviceKey(request));
		return counted ? jsonResponse({ counted: true }, 200) : refuse(404, 'NOT_FOUND', MESSAGES.missing);
	}
	if (action === 'report') {
		const blocked = limited(request, 'communityWrite');
		if (blocked) return blocked;
		const device = await deviceKey(request);
		if (device === null) return refuse(400, 'DEVICE', MESSAGES.device);
		const body = await readJsonBody(request);
		const report = body.ok ? communityReportSchema.safeParse(body.value) : null;
		if (!report?.success) return refuse(400, 'INVALID', MESSAGES.invalid);
		const note = Array.from((report.data.note ?? '').replace(/\s+/g, ' ').trim())
			.slice(0, COMMUNITY_LIMITS.maxNoteLength)
			.join('');
		const reported = await library(env).report(id, device, report.data.reason, note);
		return reported ? jsonResponse({ reported: true }, 200) : refuse(404, 'NOT_FOUND', MESSAGES.missing);
	}
	if (action === 'review') {
		if (!isAdminRequest(request, env)) return notFound();
		const body = await readJsonBody(request);
		const decision = body.ok ? body.value.action : null;
		if (decision !== 'hide' && decision !== 'restore' && decision !== 'remove') return refuse(400, 'INVALID', MESSAGES.invalid);
		return (await library(env).review(id, decision)) ? jsonResponse({ done: true }, 200) : refuse(404, 'NOT_FOUND', MESSAGES.missing);
	}
	return notFound();
}

async function route(request: Request, env: Env, url: URL): Promise<Response> {
	const parts = url.pathname.split('/').filter((part) => part.length > 0);
	if (parts[1] === 'reports' && parts.length === 2) {
		if (request.method !== 'GET') return methodNotAllowed('GET');
		if (!isAdminRequest(request, env)) return notFound();
		return jsonResponse({ packs: await library(env).reported() }, 200);
	}
	if (parts[1] !== 'packs' || parts.length > 4) return notFound();
	if (parts.length === 2) {
		if (request.method === 'GET') {
			const blocked = limited(request, 'communityRead');
			if (blocked) return blocked;
			return jsonResponse(await library(env).list(listQuery(url)), 200, { 'Cache-Control': LIST_CACHE });
		}
		if (request.method === 'POST') return limited(request, 'communityWrite') ?? sharePack(request, env);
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
