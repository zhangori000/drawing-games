import { describe, expect, it } from 'vitest';

import { keepFirstLoaded } from '../src/accounts/login-challenges';

describe('the cached passkey sign-in key (third review, LD-R3-1)', () => {
	it('loads again after a failed load, then keeps the first key that loaded', async () => {
		let loads = 0;
		const key = keepFirstLoaded(async (name: string) => {
			loads += 1;
			if (loads === 1) throw new Error('the object did not answer');
			return `${name}-${loads}`;
		});

		await expect(key('signing')).rejects.toThrow('the object did not answer');
		expect(await key('signing')).toBe('signing-2');
		expect(await key('signing')).toBe('signing-2');
		expect(loads).toBe(2);
	});

	it('does not make later calls wait on a load that never finishes', async () => {
		let loads = 0;
		const key = keepFirstLoaded((_name: string) => {
			loads += 1;
			// The first load stands for a request Cloudflare cancelled: it never settles.
			return loads === 1 ? new Promise<string>(() => {}) : Promise.resolve('the key');
		});

		const stuck = key('signing');
		expect(await key('signing')).toBe('the key');
		expect(await key('signing')).toBe('the key');
		expect(loads).toBe(2);
		void stuck;
	});
});
