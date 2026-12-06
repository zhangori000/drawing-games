/**
 * Checks a new password against Have I Been Pwned's Pwned Passwords range API
 * (ADR 0016). Only the first 5 hex characters of the password's SHA-1 leave
 * the server; the answer lists every leaked hash that starts with them, and
 * the rest is compared here. The password, its full hash and the username
 * never leave the server.
 *
 * A service that is down or slow must never stop a sign-up, so any trouble
 * skips the check (fail open) and leaves a warning in the logs.
 */

export const PWNED_PASSWORDS_RANGE_URL = 'https://api.pwnedpasswords.com/range/';
export const PWNED_PASSWORDS_TIMEOUT_MS = 3_000;
const PREFIX_LENGTH = 5;

/** 'unchecked' means the service could not answer and the password was allowed. */
export type LeakCheckResult = 'leaked' | 'not-found' | 'unchecked';

export type LeakCheck = (password: string) => Promise<LeakCheckResult>;

export type PwnedPasswordsFetcher = (url: string, init: RequestInit) => Promise<Response>;

export interface PwnedPasswordsOptions {
	/** The test seam: replaces the network call. */
	readonly fetcher?: PwnedPasswordsFetcher;
	readonly timeoutMs?: number;
}

export async function sha1Hex(text: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
	return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0'))
		.join('')
		.toUpperCase();
}

type Fetched =
	{ readonly kind: 'answer'; readonly status: number; readonly text: string } | { readonly kind: 'unreachable'; readonly why: string };

/**
 * True when the range answer lists this suffix with a count above 0. Padded
 * answers (Add-Padding: true) hold made-up entries with a count of 0.
 */
export function rangeListsSuffix(rangeAnswer: string, suffix: string): boolean {
	const wanted = suffix.toUpperCase();
	for (const line of rangeAnswer.split('\n')) {
		const separator = line.indexOf(':');
		if (separator === -1) continue;
		if (line.slice(0, separator).trim().toUpperCase() !== wanted) continue;
		const count = Number.parseInt(line.slice(separator + 1).trim(), 10);
		if (Number.isFinite(count) && count > 0) return true;
	}
	return false;
}

export function pwnedPasswordsCheck(options: PwnedPasswordsOptions = {}): LeakCheck {
	const fetcher: PwnedPasswordsFetcher = options.fetcher ?? ((url, init) => fetch(url, init));
	const timeoutMs = options.timeoutMs ?? PWNED_PASSWORDS_TIMEOUT_MS;

	async function ask(prefix: string): Promise<Fetched> {
		const controller = new AbortController();
		let timer: ReturnType<typeof setTimeout> | undefined;
		const timedOut = new Promise<Fetched>((resolve) => {
			timer = setTimeout(() => {
				controller.abort();
				resolve({ kind: 'unreachable', why: `no answer within ${timeoutMs} ms` });
			}, timeoutMs);
		});
		// The body is read inside the same deadline, as in turnstile.ts.
		const answered = fetcher(`${PWNED_PASSWORDS_RANGE_URL}${prefix}`, {
			method: 'GET',
			headers: { 'Add-Padding': 'true' },
			signal: controller.signal,
		})
			.then(async (response): Promise<Fetched> => ({ kind: 'answer', status: response.status, text: await response.text() }))
			.catch((error: unknown): Fetched => ({ kind: 'unreachable', why: error instanceof Error ? error.message : String(error) }));
		try {
			return await Promise.race([answered, timedOut]);
		} finally {
			if (timer !== undefined) clearTimeout(timer);
		}
	}

	function skipped(why: string): LeakCheckResult {
		console.warn('accounts: leaked-password check skipped, allowing the password', { why });
		return 'unchecked';
	}

	return async (password) => {
		const hash = await sha1Hex(password);
		const fetched = await ask(hash.slice(0, PREFIX_LENGTH));
		if (fetched.kind === 'unreachable') return skipped(fetched.why);
		if (fetched.status !== 200) return skipped(`range API answered ${fetched.status}`);
		return rangeListsSuffix(fetched.text, hash.slice(PREFIX_LENGTH)) ? 'leaked' : 'not-found';
	};
}
