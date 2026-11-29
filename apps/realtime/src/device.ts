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
