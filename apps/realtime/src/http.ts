import { allowedOrigins, devToolsEnabled, type Env } from './env';
import { retryAfterSeconds } from './rate-limit';

/**
 * Sent on a preflight only. Which origin may call is decided per request at
 * the front door (see checkOrigin and withCors), never by a fixed header.
 */
const PREFLIGHT_HEADERS: Readonly<Record<string, string>> = Object.freeze({
	'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
	'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Device, X-Owner-Key',
	'Access-Control-Max-Age': '600',
});

const EXPOSED_HEADERS = 'Retry-After';

export function jsonResponse(body: unknown, status: number, headers?: HeadersInit): Response {
	const responseHeaders = new Headers(headers);
	responseHeaders.set('Content-Type', 'application/json; charset=utf-8');
	if (!responseHeaders.has('Cache-Control')) responseHeaders.set('Cache-Control', 'no-store');
	return new Response(JSON.stringify(body), { status, headers: responseHeaders });
}

export function preflightResponse(): Response {
	return new Response(null, { status: 204, headers: PREFLIGHT_HEADERS });
}

/**
 * Where a browser request comes from. No Origin header means a script, a
 * server or a test, which a hostile page cannot borrow, so it passes.
 */
export type OriginCheck =
	{ readonly kind: 'none' } | { readonly kind: 'allowed'; readonly origin: string } | { readonly kind: 'refused'; readonly origin: string };

/**
 * Exact matches only: anyone can create drawing-games-evil.vercel.app, so a
 * pattern would let them in. Developer tools allow any origin, because phones
 * test over the local network from addresses like http://192.168.1.20:3000.
 */
export function checkOrigin(request: Request, env: Pick<Env, 'DEV_TOOLS' | 'ALLOWED_ORIGINS'>): OriginCheck {
	const origin = request.headers.get('Origin');
	if (origin === null) return { kind: 'none' };
	if (devToolsEnabled(env) || allowedOrigins(env).includes(origin)) return { kind: 'allowed', origin };
	return { kind: 'refused', origin };
}

/**
 * A page on another site may still load public reads (the browser hides the
 * answer from it without Access-Control-Allow-Origin). It may not write,
 * preflight or open a room socket.
 */
export function refusedOriginMayProceed(request: Request): boolean {
	return (request.method === 'GET' || request.method === 'HEAD') && !isWebSocketUpgrade(request);
}

export function originNotAllowed(): Response {
	return jsonResponse({ error: 'Requests from this website are not allowed.', code: 'ORIGIN_NOT_ALLOWED' }, 403);
}

/**
 * Adds the CORS answer once, at the front door. A WebSocket handshake (101)
 * is returned untouched: its headers cannot be changed and browsers do not
 * apply CORS to it.
 */
export function withCors(response: Response, origin: OriginCheck): Response {
	if (response.status === 101 || response.webSocket !== null) return response;
	const headers = new Headers(response.headers);
	const vary = headers.get('Vary');
	if (vary === null) headers.set('Vary', 'Origin');
	else if (!/(?:^|,)\s*origin\s*(?:,|$)/i.test(vary)) headers.set('Vary', `${vary}, Origin`);
	if (origin.kind === 'allowed') {
		headers.set('Access-Control-Allow-Origin', origin.origin);
		headers.set('Access-Control-Expose-Headers', EXPOSED_HEADERS);
	}
	return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export function methodNotAllowed(allowedMethods: string): Response {
	return jsonResponse({ error: 'Method not allowed' }, 405, { Allow: allowedMethods });
}

export function notFound(): Response {
	return jsonResponse({ error: 'Not found' }, 404);
}

export function tooManyRequests(body: unknown, retryAfterMs: number): Response {
	return jsonResponse(body, 429, { 'Retry-After': retryAfterSeconds(retryAfterMs) });
}

export function upgradeRequired(): Response {
	return jsonResponse({ error: 'WebSocket upgrade required' }, 426, { Upgrade: 'websocket' });
}

export function isWebSocketUpgrade(request: Request): boolean {
	return request.headers.get('Upgrade')?.toLowerCase() === 'websocket';
}

export const MAX_JSON_BODY_BYTES = 16 * 1024;

export type JsonBodyRefusal = 'too-large' | 'invalid' | 'unsupported-type';

export type JsonBodyResult =
	{ readonly ok: true; readonly value: Readonly<Record<string, unknown>> } | { readonly ok: false; readonly reason: JsonBodyRefusal };

const JSON_MEDIA_TYPE = /^application\/json\s*(?:;|$)/i;

/** application/json, with or without parameters such as charset. */
export function isJsonContentType(value: string | null): boolean {
	return value !== null && JSON_MEDIA_TYPE.test(value.trim());
}

/** The HTTP status for a body that could not be read. */
export function bodyRefusalStatus(reason: JsonBodyRefusal): 400 | 413 | 415 {
	if (reason === 'too-large') return 413;
	return reason === 'unsupported-type' ? 415 : 400;
}

/**
 * Only JSON bodies are read. A page on another site can send text/plain,
 * form or untyped bodies without a CORS preflight; insisting on
 * application/json forces the preflight, which the origin check refuses.
 */
export async function readJsonBody(request: Request, maxBytes = MAX_JSON_BODY_BYTES): Promise<JsonBodyResult> {
	if (!isJsonContentType(request.headers.get('Content-Type'))) return { ok: false, reason: 'unsupported-type' };
	const declared = Number(request.headers.get('Content-Length') ?? Number.NaN);
	if (Number.isFinite(declared) && declared > maxBytes) return { ok: false, reason: 'too-large' };
	const bytes = request.body === null ? new Uint8Array() : await readAtMost(request.body, maxBytes);
	if (bytes === null) return { ok: false, reason: 'too-large' };
	let value: unknown;
	try {
		value = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes));
	} catch {
		return { ok: false, reason: 'invalid' };
	}
	return typeof value === 'object' && value !== null && !Array.isArray(value)
		? { ok: true, value: value as Readonly<Record<string, unknown>> }
		: { ok: false, reason: 'invalid' };
}

async function readAtMost(stream: ReadableStream<Uint8Array>, maxBytes: number): Promise<Uint8Array | null> {
	const reader = stream.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > maxBytes) {
			await reader.cancel().catch(() => undefined);
			return null;
		}
		chunks.push(value);
	}
	const bytes = new Uint8Array(size);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return bytes;
}

export function bearerToken(request: Request): string | null {
	const header = request.headers.get('Authorization') ?? '';
	const match = /^Bearer\s+(\S+)$/i.exec(header);
	return match?.[1] ?? null;
}
