import { afterEach, describe, expect, it, vi } from 'vitest';

import { MAX_TURNSTILE_TOKEN_LENGTH, TURNSTILE_SITEVERIFY_URL, turnstile, turnstileAllows, type TurnstileFetcher } from '../src/turnstile';
import { WEB_APP_ORIGIN } from './web-origin';

const SECRET = 'turnstile-secret-for-tests';
const CONFIGURED = { TURNSTILE_SECRET: SECRET, ALLOWED_ORIGINS: WEB_APP_ORIGIN };
const TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';

interface Sent {
	readonly url: string;
	readonly init: RequestInit;
}

function answering(body: unknown, status = 200): { fetcher: TurnstileFetcher; sent: Sent[] } {
	const sent: Sent[] = [];
	const fetcher: TurnstileFetcher = async (url, init) => {
		sent.push({ url, init });
		return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
	};
	return { fetcher, sent };
}

function passedFor(hostname?: string, action?: string) {
	return {
		success: true,
		challenge_ts: '2026-12-05T10:00:00.000Z',
		...(hostname === undefined ? {} : { hostname }),
		...(action === undefined ? {} : { action }),
		'error-codes': [],
	};
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('Turnstile check', () => {
	it('is not configured until the secret is set, and then asks nobody', async () => {
		const { fetcher, sent } = answering(passedFor());
		for (const secret of [undefined, '', '   ']) {
			expect(await turnstile({ TURNSTILE_SECRET: secret, ALLOWED_ORIGINS: WEB_APP_ORIGIN }, { fetcher }).verify(TOKEN, '203.0.113.5')).toBe(
				'not-configured',
			);
		}
		expect(sent).toHaveLength(0);
		expect(turnstileAllows('not-configured')).toBe(true);
		expect(turnstileAllows('passed')).toBe(true);
		expect(turnstileAllows('unverified')).toBe(true);
		expect(turnstileAllows('failed')).toBe(false);
	});

	it('fails a missing, empty or oversized token without asking Cloudflare', async () => {
		const { fetcher, sent } = answering(passedFor());
		const check = turnstile(CONFIGURED, { fetcher });
		for (const token of [null, undefined, '', 'x'.repeat(MAX_TURNSTILE_TOKEN_LENGTH + 1)]) {
			expect(await check.verify(token, '203.0.113.5')).toBe('failed');
		}
		expect(sent).toHaveLength(0);
		expect(await check.verify('x'.repeat(MAX_TURNSTILE_TOKEN_LENGTH), '203.0.113.5')).toBe('passed');
		expect(sent).toHaveLength(1);
	});

	it('posts the secret, token and address as a form to siteverify', async () => {
		const { fetcher, sent } = answering(passedFor('drawing-games.vercel.app'));
		expect(await turnstile(CONFIGURED, { fetcher }).verify(TOKEN, ' 203.0.113.5 ')).toBe('passed');
		const [first] = sent;
		expect(first?.url).toBe(TURNSTILE_SITEVERIFY_URL);
		expect(first?.init.method).toBe('POST');
		const form = first?.init.body;
		expect(form).toBeInstanceOf(URLSearchParams);
		expect(Object.fromEntries(form as URLSearchParams)).toEqual({ secret: SECRET, response: TOKEN, remoteip: '203.0.113.5' });

		await turnstile(CONFIGURED, { fetcher }).verify(TOKEN, null);
		expect((sent[1]?.init.body as URLSearchParams).has('remoteip')).toBe(false);
	});

	it("fails when Cloudflare says no, and says so loudly when it is the server's secret", async () => {
		const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const refused = answering({ success: false, 'error-codes': ['invalid-input-response'] });
		expect(await turnstile(CONFIGURED, refused).verify(TOKEN, null)).toBe('failed');
		const spent = answering({ success: false, 'error-codes': ['timeout-or-duplicate'] });
		expect(await turnstile(CONFIGURED, spent).verify(TOKEN, null)).toBe('failed');
		expect(error).not.toHaveBeenCalled();

		const badSecret = answering({ success: false, 'error-codes': ['invalid-input-secret'] }, 400);
		expect(await turnstile(CONFIGURED, badSecret).verify(TOKEN, null)).toBe('failed');
		expect(error).toHaveBeenCalledOnce();
		expect(await turnstile(CONFIGURED, answering({ success: 'true' })).verify(TOKEN, null)).toBe('failed');
	});

	it('checks the host name against the allowed web app addresses', async () => {
		expect(await turnstile(CONFIGURED, answering(passedFor('drawing-games.vercel.app'))).verify(TOKEN, null)).toBe('passed');
		expect(await turnstile(CONFIGURED, answering(passedFor('Drawing-Games.vercel.app'))).verify(TOKEN, null)).toBe('passed');
		expect(await turnstile(CONFIGURED, answering(passedFor())).verify(TOKEN, null)).toBe('passed');
		expect(await turnstile(CONFIGURED, answering(passedFor('drawing-games-evil.vercel.app'))).verify(TOKEN, null)).toBe('failed');
		expect(await turnstile(CONFIGURED, answering(passedFor('example.com'))).verify(TOKEN, null)).toBe('failed');
		expect(await turnstile({ TURNSTILE_SECRET: SECRET }, answering(passedFor('drawing-games.vercel.app'))).verify(TOKEN, null)).toBe(
			'failed',
		);
	});

	it("accepts any host with developer tools on, such as the test keys' example.com", async () => {
		const devTools = { ...CONFIGURED, DEV_TOOLS: 'true' };
		expect(await turnstile(devTools, answering(passedFor('example.com'))).verify(TOKEN, null)).toBe('passed');
	});

	it('checks the action when both sides name one', async () => {
		const check = (answer: unknown, expected?: string) => turnstile(CONFIGURED, answering(answer)).verify(TOKEN, null, expected);
		expect(await check(passedFor('drawing-games.vercel.app', 'share'), 'share')).toBe('passed');
		expect(await check(passedFor('drawing-games.vercel.app', 'login'), 'share')).toBe('failed');
		expect(await check(passedFor('drawing-games.vercel.app'), 'share')).toBe('passed');
		expect(await check(passedFor('drawing-games.vercel.app', 'login'))).toBe('passed');
	});

	it('lets the request through unverified when Cloudflare is down, slow or confused, and leaves a warning', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		const unreachable: TurnstileFetcher = async () => {
			throw new TypeError('Network connection lost.');
		};
		expect(await turnstile(CONFIGURED, { fetcher: unreachable }).verify(TOKEN, null)).toBe('unverified');
		expect(await turnstile(CONFIGURED, answering('upstream error', 502)).verify(TOKEN, null)).toBe('unverified');
		expect(await turnstile(CONFIGURED, answering('<html>oops</html>', 200)).verify(TOKEN, null)).toBe('unverified');
		expect(await turnstile(CONFIGURED, answering('null', 200)).verify(TOKEN, null)).toBe('unverified');
		expect(await turnstile(CONFIGURED, answering({ success: false, 'error-codes': ['internal-error'] })).verify(TOKEN, null)).toBe(
			'unverified',
		);
		expect(warn).toHaveBeenCalledTimes(5);
	});

	it('gives up waiting after the timeout and cancels the request', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		let signal: AbortSignal | null | undefined;
		const hanging: TurnstileFetcher = (_url, init) => {
			signal = init.signal;
			return new Promise<Response>(() => undefined);
		};
		const startedAt = Date.now();
		expect(await turnstile(CONFIGURED, { fetcher: hanging, timeoutMs: 20 }).verify(TOKEN, null)).toBe('unverified');
		expect(Date.now() - startedAt).toBeLessThan(2_000);
		expect(signal?.aborted).toBe(true);
		expect(warn).toHaveBeenCalledOnce();
	});

	it('also gives up when the answer starts but its body never finishes', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		let signal: AbortSignal | null | undefined;
		const stalling: TurnstileFetcher = async (_url, init) => {
			signal = init.signal;
			const body = new ReadableStream<Uint8Array>({
				start(controller) {
					controller.enqueue(new TextEncoder().encode('{"success":'));
					// Like a real fetch, cancelling the request ends its body with an error.
					init.signal?.addEventListener('abort', () => controller.error(new Error('aborted')));
				},
			});
			return new Response(body, { status: 200 });
		};
		const startedAt = Date.now();
		expect(await turnstile(CONFIGURED, { fetcher: stalling, timeoutMs: 20 }).verify(TOKEN, null)).toBe('unverified');
		expect(Date.now() - startedAt).toBeLessThan(2_000);
		expect(signal?.aborted).toBe(true);
		expect(warn).toHaveBeenCalledOnce();
	});
});
