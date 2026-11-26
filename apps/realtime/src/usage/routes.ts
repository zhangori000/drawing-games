import { takeClientToken } from '../client-limits';
import type { Env } from '../env';
import { jsonResponse, methodNotAllowed, tooManyRequests } from '../http';
import { describeError } from '../room/log';
import { usageMeter } from './client';

const USAGE_LIMITED = 'Too many usage checks from this network. Try again in a moment.';

export async function handleUsageRequest(request: Request, env: Env): Promise<Response> {
	if (request.method !== 'GET') return methodNotAllowed('GET');
	const retryAfterMs = takeClientToken(request, 'usageRead');
	if (retryAfterMs > 0) return tooManyRequests({ error: USAGE_LIMITED, code: 'RATE_LIMITED', retryAfterMs }, retryAfterMs);
	try {
		return jsonResponse(await usageMeter(env).today(), 200, { 'Cache-Control': 'public, max-age=60' });
	} catch (error) {
		console.error('usage: request failed', describeError(error));
		return jsonResponse({ error: 'Usage is not available right now.' }, 503);
	}
}
