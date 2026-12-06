import { WRITES_PAUSED_CODE, WRITES_PAUSED_MESSAGE } from '@drawing-games/protocol';

import { flagOn, type Env } from '../env';
import { jsonResponse } from '../http';
import { turnstile, turnstileAllows, type Turnstile } from '../turnstile';

/**
 * Cloudflare Turnstile actions the community routes check (ADR 0016). The web
 * app's widget names the same action, and Cloudflare reports it back.
 */
export type HumanCheckAction = 'share' | 'report' | 'idea';

export const HUMAN_CHECK_MESSAGE = 'We couldn’t check that you’re a person. Try again.';

let makeTurnstile: (env: Env) => Turnstile = (env) => turnstile(env);

/**
 * True when the request may go ahead: Turnstile passed, is not set up yet, or
 * could not be reached (Turnstile fails open on an outage). The token comes
 * from the JSON body's `turnstileToken`; anything that is not a string counts
 * as missing.
 */
export async function passesHumanCheck(request: Request, env: Env, token: unknown, action: HumanCheckAction): Promise<boolean> {
	const outcome = await makeTurnstile(env).verify(
		typeof token === 'string' ? token : null,
		request.headers.get('CF-Connecting-IP'),
		action,
	);
	return turnstileAllows(outcome);
}

/** The answer when the check fails. The web app gets a fresh token and tries again. */
export function humanCheckFailed(): Response {
	return jsonResponse({ error: HUMAN_CHECK_MESSAGE, code: 'TURNSTILE_REQUIRED' }, 403);
}

/**
 * The test seam: workerd tests must never reach Cloudflare. Replaces how the
 * check is made and returns a function that puts the real one back.
 */
export function replaceCommunityTurnstileForTests(replacement: (env: Env) => Turnstile): () => void {
	const previous = makeTurnstile;
	makeTurnstile = replacement;
	return () => {
		makeTurnstile = previous;
	};
}

export const WRITES_PAUSED_RETRY_AFTER_SECONDS = 300;

/**
 * The emergency switch for the scaling runbook: with COMMUNITY_WRITES_PAUSED
 * on, shares, edits, likes, plays, reports and idea posts answer 503 while
 * reads keep working. Null when writes may go ahead.
 */
export function writesPaused(env: Pick<Env, 'COMMUNITY_WRITES_PAUSED'>): Response | null {
	if (!flagOn(env.COMMUNITY_WRITES_PAUSED)) return null;
	return jsonResponse({ error: WRITES_PAUSED_MESSAGE, code: WRITES_PAUSED_CODE }, 503, {
		'Retry-After': String(WRITES_PAUSED_RETRY_AFTER_SECONDS),
	});
}
