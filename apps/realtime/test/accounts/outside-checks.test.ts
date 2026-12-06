import { afterEach, describe, expect, it, vi } from 'vitest';

import { replaceAccountOutsideChecksForTests } from '../../src/accounts/outside-checks';
import { pwnedPasswordsCheck } from '../../src/accounts/pwned-passwords';
import { call, PASSWORD, uniqueUsername } from './helpers';

describe('account outside checks in tests', () => {
	const restores: (() => void)[] = [];

	afterEach(() => {
		for (const restore of restores.splice(0).reverse()) restore();
		vi.restoreAllMocks();
	});

	function refuseOutsideCalls() {
		return vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
			throw new Error('tests must not call outside services');
		});
	}

	it('never reach Have I Been Pwned or Cloudflare from a test', async () => {
		const outbound = refuseOutsideCalls();

		const response = await call('POST', '/accounts', { body: { username: uniqueUsername('offline'), password: PASSWORD } });

		expect(response.status).toBe(201);
		expect(outbound).not.toHaveBeenCalled();
	});

	it('would be caught by that guard if the real check ran, and the sign-up would still go through', async () => {
		const outbound = refuseOutsideCalls();
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		restores.push(replaceAccountOutsideChecksForTests({ leakedPassword: pwnedPasswordsCheck() }));

		const response = await call('POST', '/accounts', { body: { username: uniqueUsername('failopen'), password: PASSWORD } });

		expect(response.status).toBe(201);
		expect(outbound).toHaveBeenCalledTimes(1);
		expect(String(outbound.mock.calls[0]?.[0])).toMatch(/^https:\/\/api\.pwnedpasswords\.com\/range\/[0-9A-F]{5}$/);
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('leaked-password check skipped'), expect.anything());
	});
});
