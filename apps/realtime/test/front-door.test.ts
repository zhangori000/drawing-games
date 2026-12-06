import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

import type { Env } from '../src/env';
import { checkOrigin, withCors } from '../src/http';
import worker from '../src/index';
import { createRoom, fetchWorker, randomSessionId } from './room/harness';
import { FROM_WEB_APP_AS_JSON, WEB_APP_ORIGIN } from './web-origin';

const LOOKALIKE_ORIGINS = [
	'https://drawing-games-evil.vercel.app',
	'https://drawing-games.vercel.app.evil.example',
	'https://preview-abc123.drawing-games.vercel.app',
	'http://drawing-games.vercel.app',
	'https://drawing-games.vercel.app:8443',
	'null',
];
const EVIL = LOOKALIKE_ORIGINS[0] ?? '';

async function expectOriginRefused(response: Response): Promise<void> {
	expect(response.status).toBe(403);
	expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
	expect(response.headers.get('Vary')).toBe('Origin');
	expect(await response.json()).toMatchObject({ code: 'ORIGIN_NOT_ALLOWED', error: expect.any(String) });
}

function socketRequest(origin: string | null): RequestInit {
	return { headers: { Upgrade: 'websocket', ...(origin === null ? {} : { Origin: origin }) } };
}

async function withDevTools(path: string, init: RequestInit): Promise<Response> {
	const ctx = createExecutionContext();
	const response = await worker.fetch(new Request(`https://example.com${path}`, init), { ...env, DEV_TOOLS: 'true' } as Env, ctx);
	await waitOnExecutionContext(ctx);
	return response;
}

describe('origin lock at the front door', () => {
	it('refuses writes and preflights from any other website, look-alike addresses included', async () => {
		for (const origin of LOOKALIKE_ORIGINS) {
			await expectOriginRefused(await fetchWorker('/rooms', { method: 'POST', headers: { Origin: origin } }));
			await expectOriginRefused(
				await fetchWorker('/accounts/session', {
					method: 'POST',
					headers: { Origin: origin, 'Content-Type': 'application/json' },
					body: JSON.stringify({ username: 'someone', password: 'not their password' }),
				}),
			);
			await expectOriginRefused(await fetchWorker('/accounts', { method: 'OPTIONS', headers: { Origin: origin } }));
		}
		for (const method of ['PUT', 'PATCH', 'DELETE']) {
			await expectOriginRefused(await fetchWorker('/accounts/me', { method, headers: { Origin: EVIL } }));
		}
	});

	it('still serves public reads to another website, without letting its page see them', async () => {
		const response = await fetchWorker('/health', { headers: { Origin: EVIL } });
		expect(response.status).toBe(200);
		expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
		expect(response.headers.get('Vary')).toBe('Origin');
	});

	it("echoes the web app's own address and answers its preflight", async () => {
		const health = await fetchWorker('/health', { headers: { Origin: WEB_APP_ORIGIN } });
		expect(health.status).toBe(200);
		expect(health.headers.get('Access-Control-Allow-Origin')).toBe(WEB_APP_ORIGIN);
		expect(health.headers.get('Access-Control-Expose-Headers')).toContain('Retry-After');
		expect(health.headers.get('Vary')).toBe('Origin');

		const created = await fetchWorker('/rooms', { method: 'POST', headers: { Origin: WEB_APP_ORIGIN } });
		expect(created.status).toBe(201);
		expect(created.headers.get('Access-Control-Allow-Origin')).toBe(WEB_APP_ORIGIN);

		const preflight = await fetchWorker('/community/packs', { method: 'OPTIONS', headers: { Origin: WEB_APP_ORIGIN } });
		expect(preflight.status).toBe(204);
		expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe(WEB_APP_ORIGIN);
		expect(preflight.headers.get('Vary')).toBe('Origin');
		const allowedHeaders = (preflight.headers.get('Access-Control-Allow-Headers') ?? '').split(/\s*,\s*/);
		expect(allowedHeaders).toEqual(expect.arrayContaining(['Authorization', 'Content-Type', 'X-Device', 'X-Owner-Key']));
		expect(preflight.headers.get('Access-Control-Allow-Methods')).toContain('PUT');
	});

	it('never answers with a wildcard origin', async () => {
		for (const origin of [null, WEB_APP_ORIGIN, EVIL]) {
			const response = await fetchWorker('/health', origin === null ? {} : { headers: { Origin: origin } });
			expect(response.headers.get('Access-Control-Allow-Origin')).not.toBe('*');
		}
	});

	it('lets requests without an Origin header through: scripts, servers and tests', async () => {
		const created = await fetchWorker('/rooms', { method: 'POST' });
		expect(created.status).toBe(201);
		expect(created.headers.get('Access-Control-Allow-Origin')).toBeNull();
		expect(created.headers.get('Vary')).toBe('Origin');
		expect((await fetchWorker('/accounts', { method: 'OPTIONS' })).status).toBe(204);
	});

	it('refuses a room socket opened from another website and opens one from the web app', async () => {
		const roomCode = await createRoom();
		const path = `/rooms/${roomCode}/socket?sessionId=${randomSessionId()}`;
		await expectOriginRefused(await fetchWorker(path, socketRequest(EVIL)));

		const opened = await fetchWorker(`/rooms/${roomCode}/socket?sessionId=${randomSessionId()}`, socketRequest(WEB_APP_ORIGIN));
		expect(opened.status).toBe(101);
		const socket = opened.webSocket;
		expect(socket).not.toBeNull();
		socket?.accept();
		socket?.close(1000, 'done');
	});

	it('allows any origin with developer tools on, so phones can test over the local network', async () => {
		const lanOrigin = 'http://192.168.1.20:3000';
		const created = await withDevTools('/rooms', { method: 'POST', headers: { Origin: lanOrigin } });
		expect(created.status).toBe(201);
		expect(created.headers.get('Access-Control-Allow-Origin')).toBe(lanOrigin);
		const preflight = await withDevTools('/accounts', { method: 'OPTIONS', headers: { Origin: lanOrigin } });
		expect(preflight.status).toBe(204);
		expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe(lanOrigin);
	});
});

describe('checkOrigin', () => {
	const request = (origin?: string) => new Request('https://example.com/x', origin === undefined ? {} : { headers: { Origin: origin } });

	it('compares exactly, after tidying the configured list', () => {
		const configured = { ALLOWED_ORIGINS: ' https://Drawing-Games.vercel.app/ ,, https://other.example ' };
		expect(checkOrigin(request(WEB_APP_ORIGIN), configured)).toEqual({ kind: 'allowed', origin: WEB_APP_ORIGIN });
		expect(checkOrigin(request('https://other.example'), configured)).toEqual({ kind: 'allowed', origin: 'https://other.example' });
		expect(checkOrigin(request('https://other.example/'), configured).kind).toBe('refused');
		expect(checkOrigin(request('https://sub.other.example'), configured).kind).toBe('refused');
	});

	it('treats a pattern as plain text, not a wildcard', () => {
		expect(checkOrigin(request(EVIL), { ALLOWED_ORIGINS: 'https://*.vercel.app' }).kind).toBe('refused');
		expect(checkOrigin(request(EVIL), { ALLOWED_ORIGINS: '*' }).kind).toBe('refused');
	});

	it('refuses every browser when nothing is configured, and passes requests with no origin', () => {
		expect(checkOrigin(request(WEB_APP_ORIGIN), {}).kind).toBe('refused');
		expect(checkOrigin(request(''), { ALLOWED_ORIGINS: WEB_APP_ORIGIN }).kind).toBe('refused');
		expect(checkOrigin(request(), {})).toEqual({ kind: 'none' });
		expect(checkOrigin(request('http://10.0.0.7:3000'), { DEV_TOOLS: 'true' }).kind).toBe('allowed');
		expect(checkOrigin(request('http://10.0.0.7:3000'), { DEV_TOOLS: 'false', ALLOWED_ORIGINS: WEB_APP_ORIGIN }).kind).toBe('refused');
	});
});

describe('withCors', () => {
	it('adds Origin to an existing Vary once', () => {
		const once = withCors(new Response('x', { headers: { Vary: 'Accept-Encoding' } }), { kind: 'none' });
		expect(once.headers.get('Vary')).toBe('Accept-Encoding, Origin');
		expect(withCors(once, { kind: 'none' }).headers.get('Vary')).toBe('Accept-Encoding, Origin');
	});

	it('returns a WebSocket handshake untouched', () => {
		const [client, server] = Object.values(new WebSocketPair());
		const handshake = new Response(null, { status: 101, webSocket: client ?? null });
		expect(withCors(handshake, { kind: 'allowed', origin: WEB_APP_ORIGIN })).toBe(handshake);
		server?.accept();
		server?.close(1000, 'done');
	});

	it('keeps the status, body and other headers', async () => {
		const original = new Response('{"a":1}', { status: 429, statusText: 'Too Many', headers: { 'Retry-After': '3' } });
		const answered = withCors(original, { kind: 'allowed', origin: WEB_APP_ORIGIN });
		expect(answered.status).toBe(429);
		expect(answered.statusText).toBe('Too Many');
		expect(answered.headers.get('Retry-After')).toBe('3');
		expect(await answered.text()).toBe('{"a":1}');
	});
});

describe('JSON-only request bodies', () => {
	const plainText = (body: unknown, headers: Record<string, string> = {}): RequestInit => ({
		method: 'POST',
		headers: { 'X-Device': `device_front_door_${crypto.randomUUID().replace(/-/g, '')}`, ...headers },
		body: JSON.stringify(body),
	});

	it('refuses a text/plain or untyped body with 415 on every route that reads one', async () => {
		const login = await fetchWorker('/accounts/session', plainText({ username: 'someone', password: 'whatever' }));
		expect(login.status).toBe(415);
		expect(await login.json()).toMatchObject({ code: 'INVALID_INPUT' });

		const idea = await fetchWorker('/ideas', plainText({ title: 'More colours' }, { 'Content-Type': 'text/plain;charset=UTF-8' }));
		expect(idea.status).toBe(415);

		const pack = await fetchWorker('/community/packs', plainText({ draft: {} }, { 'Content-Type': 'application/x-www-form-urlencoded' }));
		expect(pack.status).toBe(415);

		const untyped = await fetchWorker('/community/packs/abcdefgh12/report', {
			method: 'POST',
			headers: { 'X-Device': 'device_front_door_untyped_report' },
			body: new Blob([JSON.stringify({ reason: 'spam' })]),
		});
		expect(untyped.status).toBe(415);

		const stopSharing = await fetchWorker('/community/packs/abcdefgh12', {
			method: 'DELETE',
			headers: { 'Content-Type': 'text/plain' },
			body: JSON.stringify({ ownerKey: 'k'.repeat(32) }),
		});
		expect(stopSharing.status).toBe(415);
	});

	it('accepts application/json with a charset', async () => {
		const similar = await fetchWorker('/ideas/similar', {
			method: 'POST',
			headers: { ...FROM_WEB_APP_AS_JSON, 'Content-Type': 'application/json; charset=utf-8' },
			body: JSON.stringify({ title: 'ab' }),
		});
		expect(similar.status).toBe(200);
		expect(similar.headers.get('Access-Control-Allow-Origin')).toBe(WEB_APP_ORIGIN);
	});
});
