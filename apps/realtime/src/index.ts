import { handleAccountsRequest } from './accounts/routes';
import { handleCommunityRequest } from './community/routes';
import type { Env } from './env';
import { handleIdeasRequest } from './ideas/routes';
import { handleLoadRequest } from './load/routes';
import {
	checkOrigin,
	jsonResponse,
	methodNotAllowed,
	notFound,
	originNotAllowed,
	preflightResponse,
	refusedOriginMayProceed,
	withCors,
} from './http';
import { handleRoomsRequest, normalizeRoomCode } from './room/routes';
import { reportUsage } from './usage/client';
import { handleUsageRequest } from './usage/routes';
import { UsageTally } from './usage/tally';

export { AccountActor } from './accounts/account-actor';
export { PackLibrary } from './community/pack-library';
export type { Env } from './env';
export { IdeaBoard } from './ideas/idea-board';
export { GameRoom } from './room/game-room';
export { SignInPointer } from './sign-in/sign-in-pointer';
export { UsageMeter } from './usage/usage-meter';
export { normalizeRoomCode };

const FRONT_DOOR_REPORT_EVERY_MS = 30_000;

const frontDoorUsage = new UsageTally(FRONT_DOOR_REPORT_EVERY_MS);

async function route(request: Request, env: Env): Promise<Response> {
	const url = new URL(request.url);

	if (url.pathname === '/health') {
		if (request.method !== 'GET') return methodNotAllowed('GET');
		return jsonResponse({ status: 'ok' }, 200, { 'Cache-Control': 'no-store' });
	}

	if (url.pathname === '/rooms' || url.pathname.startsWith('/rooms/')) {
		return handleRoomsRequest(request, env, url, frontDoorUsage);
	}

	if (url.pathname === '/accounts' || url.pathname.startsWith('/accounts/')) {
		return handleAccountsRequest(request, env, url, frontDoorUsage);
	}

	if (url.pathname === '/community' || url.pathname.startsWith('/community/')) {
		return handleCommunityRequest(request, env, url);
	}

	if (url.pathname === '/ideas' || url.pathname.startsWith('/ideas/')) {
		return handleIdeasRequest(request, env, url);
	}

	if (url.pathname === '/usage') return handleUsageRequest(request, env);

	if (url.pathname === '/admin/load' || url.pathname.startsWith('/admin/load/')) return handleLoadRequest(request, env, url);

	return notFound();
}

const worker = {
	async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		const nowMs = Date.now();
		frontDoorUsage.count('workerRequest', nowMs);
		const report = frontDoorUsage.takeReport(nowMs);
		if (report.length > 0) ctx.waitUntil(reportUsage(env, report));
		const origin = checkOrigin(request, env);
		if (origin.kind === 'refused' && !refusedOriginMayProceed(request)) return withCors(originNotAllowed(), origin);
		if (request.method === 'OPTIONS') return withCors(preflightResponse(), origin);
		return withCors(await route(request, env), origin);
	},
} satisfies ExportedHandler<Env>;

export default worker;
