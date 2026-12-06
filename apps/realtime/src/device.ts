import { widestClientNetworkKey } from './client-limits';

export const DEVICE_HEADER = 'X-Device';

const DEVICE_ID = /^[A-Za-z0-9_-]{16,64}$/;

async function sha256Hex(text: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
	return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * A stable, anonymous key for the browser that sent the request, used for one
 * like per browser and for proving who shared something. Only its hash is kept.
 */
export async function deviceKey(request: Request): Promise<string | null> {
	const id = request.headers.get(DEVICE_HEADER) ?? '';
	return DEVICE_ID.test(id) ? sha256Hex(`device:${id}`) : null;
}

export async function secretHash(secret: string): Promise<string> {
	return sha256Hex(`secret:${secret}`);
}

/**
 * A hashed key for the internet connection a request came from: its IPv4
 * address, or its IPv6 site (the first 48 bits), from the same helper the rate
 * limits use. A script can invent browser ids at will but not addresses, so
 * ranking, report and daily-cap rules count networks as well as browsers.
 * Requests without a public address (local development, tests) share one key.
 *
 * Not salted: an IPv4 hash can be reversed by trying every address, so treat
 * the stored value like the address itself.
 */
export async function networkKey(request: Request): Promise<string> {
	return sha256Hex(`network:${widestClientNetworkKey(request)}`);
}
