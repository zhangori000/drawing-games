import { MIN_ADMIN_KEY_LENGTH } from '@drawing-games/protocol';
import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

import { fromThisComputer, isAdminRequest } from '../src/admin';
import { CLIENT_RATE_LIMITS } from '../src/client-limits';
import type { Env } from '../src/env';
import worker from '../src/index';

const KEY = 'a-long-enough-admin-key-for-tests';
const DEV = { DEV_TOOLS: 'true' } as const;

function from(address: string | null, headers: Record<string, string> = {}): Request {
	return new Request('https://example.com/community/reports', {
		headers: { ...headers, ...(address === null ? {} : { 'CF-Connecting-IP': address }) },
	});
}

describe('admin access', () => {
	it('with developer tools on, trusts this computer only', () => {
		for (const address of [null, '127.0.0.1', '::1', '::ffff:127.0.0.1', ' ::1 ', '::FFFF:127.0.0.1']) {
			expect(isAdminRequest(from(address), DEV)).toBe(true);
		}
		for (const address of ['192.168.1.20', '10.0.0.5', '172.16.4.2', '2001:db8::1', 'fe80::1', '127.0.0.1.example', '']) {
			expect(isAdminRequest(from(address), DEV)).toBe(false);
		}
	});

	it('still lets a phone on the network in with the admin key', () => {
		const withKey = from('192.168.1.20', { Authorization: `Bearer ${KEY}` });
		expect(isAdminRequest(withKey, { ...DEV, ADMIN_KEY: KEY })).toBe(true);
		expect(isAdminRequest(from('192.168.1.20', { Authorization: 'Bearer wrong-key-wrong-key-wrong' }), { ...DEV, ADMIN_KEY: KEY })).toBe(
			false,
		);
	});

	it('without developer tools, needs the key even from this computer', () => {
		expect(isAdminRequest(from(null), {})).toBe(false);
		expect(isAdminRequest(from('127.0.0.1'), { DEV_TOOLS: 'false' })).toBe(false);
		expect(isAdminRequest(from(null, { Authorization: `Bearer ${KEY}` }), { ADMIN_KEY: KEY })).toBe(true);
		expect(isAdminRequest(from(null, { Authorization: 'Bearer short' }), { ADMIN_KEY: 'short' })).toBe(false);
	});

	it('accepts a key of exactly the minimum length and refuses one a character shorter (review finding F9)', () => {
		expect(MIN_ADMIN_KEY_LENGTH).toBe(32);
		const justLongEnough = 'k'.repeat(MIN_ADMIN_KEY_LENGTH);
		const oneShort = 'k'.repeat(MIN_ADMIN_KEY_LENGTH - 1);
		expect(isAdminRequest(from(null, { Authorization: `Bearer ${justLongEnough}` }), { ADMIN_KEY: justLongEnough })).toBe(true);
		// Even sent correctly, a secret one character too short never grants access.
		expect(isAdminRequest(from(null, { Authorization: `Bearer ${oneShort}` }), { ADMIN_KEY: oneShort })).toBe(false);
	});

	it('names loopback and missing addresses as this computer', () => {
		expect(fromThisComputer(from(null))).toBe(true);
		expect(fromThisComputer(from('::1'))).toBe(true);
		expect(fromThisComputer(from('192.168.0.2'))).toBe(false);
	});

	it('keeps admin pages hidden from a phone on the same Wi-Fi during local development', async () => {
		const ask = async (address: string) => {
			const ctx = createExecutionContext();
			const response = await worker.fetch(from(address), { ...env, DEV_TOOLS: 'true', ADMIN_KEY: undefined } as Env, ctx);
			await waitOnExecutionContext(ctx);
			return response.status;
		};
		expect(await ask('192.168.1.20')).toBe(404);
		expect(await ask('127.0.0.1')).toBe(200);
	});
});

/** The key vitest.config.ts gives the test Worker. */
const TEST_WORKER_KEY = 'admin-key-used-only-by-the-realtime-tests';
let nextAddress = 0;

async function frontDoor(path: string, method: string, key: string, address: string): Promise<number> {
	const ctx = createExecutionContext();
	const request = new Request(`https://example.com${path}`, {
		method,
		headers: {
			Authorization: `Bearer ${key}`,
			'CF-Connecting-IP': address,
			...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
		},
		...(method === 'POST' ? { body: JSON.stringify({ action: 'hide' }) } : {}),
	});
	const response = await worker.fetch(request, env, ctx);
	await waitOnExecutionContext(ctx);
	return response.status;
}

describe('every developer route', () => {
	it('takes its rate limit before it checks the key, so guesses at the key run out (review finding F9)', async () => {
		const guess = 'a-guess-at-the-admin-key-that-is-long-enough';
		for (const [path, method, limit] of [
			['/admin/load', 'GET', CLIENT_RATE_LIMITS.adminRead.capacity],
			['/community/reports', 'GET', CLIENT_RATE_LIMITS.adminRead.capacity],
			['/community/packs/abcdefgh12/review', 'POST', CLIENT_RATE_LIMITS.adminRead.capacity],
			['/ideas/admin/suggestions?offset=0', 'GET', CLIENT_RATE_LIMITS.ideasLike.capacity],
		] as const) {
			nextAddress += 1;
			const address = `203.0.113.${nextAddress}`;
			const statuses: number[] = [];
			for (let index = 0; index <= limit; index += 1) statuses.push(await frontDoor(path, method, guess, address));
			expect(statuses, path).toEqual([...Array<number>(limit).fill(404), 429]);
			expect(await frontDoor(path, method, TEST_WORKER_KEY, address), path).toBe(429);
		}
	});
});
