import { allowedHosts, configuredValue, devToolsEnabled, type Env } from './env';

/**
 * Cloudflare Turnstile, the "are you a person" check (ADR 0016).
 *
 * Off until the owner sets the TURNSTILE_SECRET secret: verify() then answers
 * 'not-configured' and callers let the request through.
 *
 * Cloudflare's documented test keys (developers.cloudflare.com/turnstile/troubleshooting/testing/):
 * secret 1x0000000000000000000000000000000AA always passes,
 * 2x0000000000000000000000000000000AA always fails, and
 * 3x0000000000000000000000000000000AA answers "timeout-or-duplicate". They
 * accept only the dummy token XXXX.DUMMY.TOKEN.XXXX, always report the host
 * name example.com and never an action, so with developer tools off they fail
 * the host check here. Use them only with developer tools on.
 */

export const TURNSTILE_SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
/** Cloudflare's documented maximum token length. */
export const MAX_TURNSTILE_TOKEN_LENGTH = 2048;
export const TURNSTILE_TIMEOUT_MS = 5_000;

/**
 * 'unverified' means Cloudflare could not answer (network error, timeout, a
 * 5xx, an answer that is not JSON, or its own internal-error). Callers let the
 * request through, as an outage must never stop people playing, but it is not
 * a pass: the account-wide sign-in lock accepts only 'passed'.
 */
export type TurnstileOutcome = 'passed' | 'failed' | 'unverified' | 'not-configured';

export type TurnstileFetcher = (url: string, init: RequestInit) => Promise<Response>;

export interface TurnstileOptions {
	/** The test seam: replaces the network call to Cloudflare. */
	readonly fetcher?: TurnstileFetcher;
	readonly timeoutMs?: number;
}

export interface Turnstile {
	verify(token: string | null | undefined, remoteIp: string | null | undefined, expectedAction?: string): Promise<TurnstileOutcome>;
}

/** Callers let through a check that is not set up yet, and one Cloudflare could not answer. */
export function turnstileAllows(outcome: TurnstileOutcome): boolean {
	return outcome !== 'failed';
}

/** Error codes that mean the server's secret is wrong, not the player's token. */
const SECRET_ERRORS: ReadonlySet<string> = new Set(['missing-input-secret', 'invalid-input-secret']);
/** Cloudflare's own failure, treated like an outage. */
const CLOUDFLARE_ERROR = 'internal-error';

interface SiteverifyAnswer {
	readonly success?: unknown;
	readonly hostname?: unknown;
	readonly action?: unknown;
	readonly 'error-codes'?: unknown;
}

type Fetched =
	{ readonly kind: 'answer'; readonly status: number; readonly text: string } | { readonly kind: 'unreachable'; readonly why: string };

export function turnstile(env: Pick<Env, 'TURNSTILE_SECRET' | 'ALLOWED_ORIGINS' | 'DEV_TOOLS'>, options: TurnstileOptions = {}): Turnstile {
	const fetcher: TurnstileFetcher = options.fetcher ?? ((url, init) => fetch(url, init));
	const timeoutMs = options.timeoutMs ?? TURNSTILE_TIMEOUT_MS;

	async function ask(form: URLSearchParams): Promise<Fetched> {
		const controller = new AbortController();
		let timer: ReturnType<typeof setTimeout> | undefined;
		const timedOut = new Promise<Fetched>((resolve) => {
			timer = setTimeout(() => {
				controller.abort();
				resolve({ kind: 'unreachable', why: `no answer within ${timeoutMs} ms` });
			}, timeoutMs);
		});
		// The body is read inside the same deadline: an answer whose headers
		// arrive but whose body stalls must not hold the request open.
		const answered = fetcher(TURNSTILE_SITEVERIFY_URL, { method: 'POST', body: form, signal: controller.signal })
			.then(async (response): Promise<Fetched> => ({ kind: 'answer', status: response.status, text: await response.text() }))
			.catch((error: unknown): Fetched => ({ kind: 'unreachable', why: error instanceof Error ? error.message : String(error) }));
		try {
			return await Promise.race([answered, timedOut]);
		} finally {
			if (timer !== undefined) clearTimeout(timer);
		}
	}

	/** A Cloudflare outage must never stop people playing: let the request through, unverified, and leave a note. */
	function failOpen(why: string): TurnstileOutcome {
		console.warn('turnstile: check skipped, letting the request through unverified', { why });
		return 'unverified';
	}

	function hostAllowed(hostname: unknown): boolean {
		if (typeof hostname !== 'string' || hostname.length === 0 || devToolsEnabled(env)) return true;
		return allowedHosts(env).includes(hostname.toLowerCase());
	}

	return {
		async verify(token, remoteIp, expectedAction) {
			const secret = configuredValue(env.TURNSTILE_SECRET);
			if (secret === null) return 'not-configured';
			if (typeof token !== 'string' || token.length === 0 || token.length > MAX_TURNSTILE_TOKEN_LENGTH) return 'failed';

			const form = new URLSearchParams({ secret, response: token });
			const ip = (remoteIp ?? '').trim();
			if (ip.length > 0) form.set('remoteip', ip);

			const fetched = await ask(form);
			if (fetched.kind === 'unreachable') return failOpen(fetched.why);
			if (fetched.status >= 500) return failOpen(`siteverify answered ${fetched.status}`);

			let answer: SiteverifyAnswer;
			try {
				answer = JSON.parse(fetched.text) as SiteverifyAnswer;
			} catch {
				return failOpen(`siteverify answered ${fetched.status} with a body that is not JSON`);
			}
			if (typeof answer !== 'object' || answer === null) return failOpen('siteverify answered something other than an object');

			if (answer.success !== true) {
				const codes = Array.isArray(answer['error-codes']) ? answer['error-codes'].filter((code) => typeof code === 'string') : [];
				if (codes.includes(CLOUDFLARE_ERROR)) return failOpen('siteverify reported an internal error');
				if (codes.some((code) => SECRET_ERRORS.has(code))) {
					console.error('turnstile: Cloudflare refused the secret; check TURNSTILE_SECRET', { codes });
				}
				return 'failed';
			}
			if (!hostAllowed(answer.hostname)) return 'failed';
			if (
				expectedAction !== undefined &&
				typeof answer.action === 'string' &&
				answer.action.length > 0 &&
				answer.action !== expectedAction
			) {
				return 'failed';
			}
			return 'passed';
		},
	};
}
