import { devToolsEnabled, type Env } from './env';
import { bearerToken } from './http';

const MIN_ADMIN_KEY_LENGTH = 16;

function sameText(left: string, right: string): boolean {
	const a = new TextEncoder().encode(left);
	const b = new TextEncoder().encode(right);
	let difference = a.length ^ b.length;
	for (let index = 0; index < Math.max(a.length, b.length); index += 1) difference |= (a[index] ?? 0) ^ (b[index] ?? 0);
	return difference === 0;
}

/**
 * The developer's own requests: local development, or a request carrying the
 * ADMIN_KEY secret. A short or missing secret never grants access.
 */
export function isAdminRequest(request: Request, env: Pick<Env, 'DEV_TOOLS' | 'ADMIN_KEY'>): boolean {
	if (devToolsEnabled(env)) return true;
	const key = env.ADMIN_KEY ?? '';
	if (key.length < MIN_ADMIN_KEY_LENGTH) return false;
	const sent = bearerToken(request);
	return sent !== null && sameText(sent, key);
}
