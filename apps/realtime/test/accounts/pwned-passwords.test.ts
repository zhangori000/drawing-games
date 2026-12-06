import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	PWNED_PASSWORDS_RANGE_URL,
	PWNED_PASSWORDS_TIMEOUT_MS,
	pwnedPasswordsCheck,
	rangeListsSuffix,
	sha1Hex,
	type PwnedPasswordsFetcher,
} from '../../src/accounts/pwned-passwords';

/** SHA-1 of "password", split the way the range API splits it. */
const PREFIX = '5BAA6';
const SUFFIX = '1E4C9B93F3F0682250B6CF8331B7EE68FD8';

function answering(body: string, status = 200): { readonly fetcher: PwnedPasswordsFetcher; readonly calls: [string, RequestInit][] } {
	const calls: [string, RequestInit][] = [];
	return {
		calls,
		fetcher: async (url, init) => {
			calls.push([url, init]);
			return new Response(body, { status });
		},
	};
}

describe('Have I Been Pwned range check', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('hashes with SHA-1 in upper-case hex', async () => {
		expect(await sha1Hex('password')).toBe(PREFIX + SUFFIX);
	});

	it('sends only the first 5 characters of the hash, with padding asked for', async () => {
		const { fetcher, calls } = answering(`${SUFFIX}:3861493\r\n0018A45C4D1DEF81644B54AB7F969B88D65:0`);

		expect(await pwnedPasswordsCheck({ fetcher })('password')).toBe('leaked');

		expect(calls).toHaveLength(1);
		const [url, init] = calls[0] ?? ['', {}];
		expect(url).toBe(`${PWNED_PASSWORDS_RANGE_URL}${PREFIX}`);
		expect(url).not.toContain(SUFFIX);
		expect(init.method).toBe('GET');
		expect(new Headers(init.headers).get('Add-Padding')).toBe('true');
		expect(JSON.stringify(init)).not.toContain('password');
	});

	it('ignores padding entries with a count of 0 and hashes that differ', async () => {
		const padded = [`${SUFFIX}:0`, '0018A45C4D1DEF81644B54AB7F969B88D65:12'].join('\r\n');
		expect(await pwnedPasswordsCheck(answering(padded))('password')).toBe('not-found');
		expect(rangeListsSuffix(`${SUFFIX.toLowerCase()}:2`, SUFFIX)).toBe(true);
		expect(rangeListsSuffix(`${SUFFIX}:not-a-number`, SUFFIX)).toBe(false);
		expect(rangeListsSuffix('', SUFFIX)).toBe(false);
	});

	it('lets the password through, with a warning, when the service fails or answers oddly', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		const broken: PwnedPasswordsFetcher = async () => {
			throw new Error('network down');
		};

		expect(await pwnedPasswordsCheck({ fetcher: broken })('password')).toBe('unchecked');
		expect(await pwnedPasswordsCheck(answering('oops', 503))('password')).toBe('unchecked');
		expect(await pwnedPasswordsCheck(answering(`${SUFFIX}:5`, 429))('password')).toBe('unchecked');
		expect(warn).toHaveBeenCalledTimes(3);
		expect(JSON.stringify(warn.mock.calls)).not.toContain(SUFFIX);
	});

	it('gives up after its deadline, even when only the body is slow', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		const silent: PwnedPasswordsFetcher = (_url, init) =>
			new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
		const slowBody: PwnedPasswordsFetcher = async () => new Response(new ReadableStream({ start: () => undefined }), { status: 200 });

		const startedAtMs = Date.now();
		expect(await pwnedPasswordsCheck({ fetcher: silent, timeoutMs: 30 })('password')).toBe('unchecked');
		expect(await pwnedPasswordsCheck({ fetcher: slowBody, timeoutMs: 30 })('password')).toBe('unchecked');
		expect(Date.now() - startedAtMs).toBeLessThan(2_000);
		expect(PWNED_PASSWORDS_TIMEOUT_MS).toBe(3_000);
	});
});
