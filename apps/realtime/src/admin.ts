import { MIN_ADMIN_KEY_LENGTH } from '@drawing-games/protocol';

import { devToolsEnabled, type Env } from './env';
import { bearerToken } from './http';

function sameText(left: string, right: string): boolean {
	const a = new TextEncoder().encode(left);
	const b = new TextEncoder().encode(right);
	let difference = a.length ^ b.length;
	for (let index = 0; index < Math.max(a.length, b.length); index += 1) difference |= (a[index] ?? 0) ^ (b[index] ?? 0);
	return difference === 0;
}

const LOOPBACK_ADDRESSES: ReadonlySet<string> = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/**
 * A request from this computer: a loopback address, or no CF-Connecting-IP at
 * all (tests and in-Worker calls). Local development listens on the whole
 * Wi-Fi network so phones can play, and their requests arrive with their own
 * network address.
 *
 * Wrangler keeps a CF-Connecting-IP header the client sent itself, so a script
 * on the same network can still claim to be 127.0.0.1. A browser page cannot,
 * because CORS does not allow that header. On a network you do not trust,
 * keep the dev server on this computer (drop `--ip 0.0.0.0`) or leave
 * developer tools off and put an ADMIN_KEY in .dev.vars.
 */
export function fromThisComputer(request: Request): boolean {
	const address = request.headers.get('CF-Connecting-IP');
	return address === null || LOOPBACK_ADDRESSES.has(address.trim().toLowerCase());
}

/**
 * The developer's own requests: local development from this computer, or a
 * request carrying the ADMIN_KEY secret. A short or missing secret never
 * grants access.
 */
export function isAdminRequest(request: Request, env: Pick<Env, 'DEV_TOOLS' | 'ADMIN_KEY'>): boolean {
	if (devToolsEnabled(env) && fromThisComputer(request)) return true;
	const key = env.ADMIN_KEY ?? '';
	if (key.length < MIN_ADMIN_KEY_LENGTH) return false;
	const sent = bearerToken(request);
	return sent !== null && sameText(sent, key);
}
