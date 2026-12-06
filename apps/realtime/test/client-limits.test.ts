import type { AccountErrorBody } from '@drawing-games/protocol';
import { exports as workerExports } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CLIENT_RATE_LIMITS, ipv6SiteAllowance, takeClientToken } from '../src/client-limits';
import { PASSWORD, uniqueUsername } from './accounts/helpers';
import { WEB_APP_ORIGIN } from './web-origin';

function request(path: string, address: string | null, init: RequestInit = {}): Promise<Response> {
	const headers = new Headers(init.headers);
	if (address !== null) headers.set('CF-Connecting-IP', address);
	return workerExports.default.fetch(new Request(`https://example.com${path}`, { ...init, headers }));
}

function postJson(path: string, address: string, body: unknown): Promise<Response> {
	return request(path, address, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}

async function statuses(count: number, send: () => Promise<Response>): Promise<number[]> {
	const result: number[] = [];
	for (let index = 0; index < count; index += 1) {
		const response = await send();
		result.push(response.status);
		await response.body?.cancel();
	}
	return result;
}

function lookupFrom(address: string): Request {
	return new Request('https://example.com/rooms/ABCDE', { headers: { 'CF-Connecting-IP': address } });
}

function allowedLookups(address: string, attempts: number, nowMs: number): number {
	let allowed = 0;
	for (let attempt = 0; attempt < attempts; attempt += 1) {
		if (takeClientToken(lookupFrom(address), 'roomLookup', nowMs) === 0) allowed += 1;
	}
	return allowed;
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
});

afterEach(() => {
	vi.useRealTimers();
});

describe('per-client HTTP limits', { timeout: 30_000 }, () => {
	it('limits room creation per address, with Retry-After, and refills over time', async () => {
		const { capacity } = CLIENT_RATE_LIMITS.roomCreate;
		const create = (address: string) => request('/rooms', address, { method: 'POST', headers: { Origin: WEB_APP_ORIGIN } });

		expect(new Set(await statuses(capacity, () => create('203.0.113.10')))).toEqual(new Set([201]));
		const limited = await create('203.0.113.10');
		expect(limited.status).toBe(429);
		expect(limited.headers.get('Retry-After')).toBe('2');
		expect(limited.headers.get('Access-Control-Allow-Origin')).toBe(WEB_APP_ORIGIN);
		expect(limited.headers.get('Access-Control-Expose-Headers')).toContain('Retry-After');
		expect(await limited.json()).toMatchObject({ code: 'RATE_LIMITED', retryAfterMs: 2_000 });

		expect((await create('203.0.113.11')).status).toBe(201);
		vi.setSystemTime(Date.now() + 2_000);
		expect((await create('203.0.113.10')).status).toBe(201);
		expect((await create('203.0.113.10')).status).toBe(429);
	});

	const PROBE = '/rooms/not-a-code!';

	it('counts info lookups and socket upgrades together, per IPv6 /64', async () => {
		const { capacity } = CLIENT_RATE_LIMITS.roomLookup;
		const lookup = (address: string) => request(PROBE, address);
		const firstHalf = await statuses(capacity / 2, () => lookup('2001:db8:aa:1::1'));
		const secondHalf = await statuses(capacity / 2, () => lookup('2001:db8:aa:1:ffff::2'));
		expect(new Set([...firstHalf, ...secondHalf])).toEqual(new Set([400]));
		expect((await lookup('2001:db8:aa:1::3')).status).toBe(429);
		const upgrade = await request('/rooms/ZZZZ8/socket?sessionId=s_limits', '2001:db8:aa:1::4', { headers: { Upgrade: 'websocket' } });
		expect(upgrade.status).toBe(429);
		expect(upgrade.webSocket).toBeNull();
		expect(await (await request('/rooms/ZZZZ8', '2001:db8:aa:2::1')).json()).toEqual({
			exists: false,
			phase: null,
			memberCount: 0,
			teams: { A: [], B: [] },
		});
	});

	it('throttles a client that rotates through the /64 networks of one IPv6 /48', () => {
		const nowMs = Date.now();
		const perAddress = CLIENT_RATE_LIMITS.roomLookup.capacity;
		const perSite = ipv6SiteAllowance(CLIENT_RATE_LIMITS.roomLookup);
		const networksThatUseUpTheSite = perSite.capacity / perAddress;
		expect(networksThatUseUpTheSite).toBeGreaterThan(1);

		for (let network = 0; network < networksThatUseUpTheSite; network += 1) {
			expect(allowedLookups(`2001:db8:48a:${network.toString(16)}::1`, perAddress, nowMs)).toBe(perAddress);
		}
		const nextNetworkInTheSameSite = '2001:db8:48a:ffff::1';
		expect(takeClientToken(lookupFrom(nextNetworkInTheSameSite), 'roomLookup', nowMs)).toBeGreaterThan(0);
		expect(allowedLookups('2001:db8:48a:fffe::1', perAddress, nowMs)).toBe(0);

		expect(allowedLookups('2001:db8:48b::1', perAddress, nowMs)).toBe(perAddress);

		const oneSecondLater = nowMs + 1_000;
		expect(allowedLookups(nextNetworkInTheSameSite, perAddress, oneSecondLater)).toBe(perSite.refillPerSecond);
	});

	it('does not let one flooding /64 use up the allowance of its /48 neighbours', () => {
		const nowMs = Date.now();
		const perAddress = CLIENT_RATE_LIMITS.roomLookup.capacity;
		expect(allowedLookups('2001:db8:48c:1::1', perAddress * 40, nowMs)).toBe(perAddress);
		expect(allowedLookups('2001:db8:48c:2::1', perAddress, nowMs)).toBe(perAddress);
	});

	it('keeps giving every IPv4 address its own allowance and nothing shared', () => {
		const nowMs = Date.now();
		const perAddress = CLIENT_RATE_LIMITS.roomLookup.capacity;
		const addresses = Array.from({ length: 24 }, (_, host) => `192.0.2.${host + 1}`);
		expect(addresses.length * perAddress).toBeGreaterThan(ipv6SiteAllowance(CLIENT_RATE_LIMITS.roomLookup).capacity);

		for (const address of addresses) expect(allowedLookups(address, perAddress + 1, nowMs)).toBe(perAddress);
		for (const address of addresses) expect(allowedLookups(`::ffff:${address}`, 1, nowMs)).toBe(0);
	});

	it('never limits loopback or requests without an address (local dev, tests)', async () => {
		const count = CLIENT_RATE_LIMITS.roomLookup.capacity + 5;
		for (const address of ['127.0.0.1', null]) {
			expect(new Set(await statuses(count, () => request(PROBE, address)))).toEqual(new Set([400]));
		}
	});

	it('limits valid sign-ups per address; invalid forms cost nothing', async () => {
		const address = '198.51.100.20';
		const username = uniqueUsername('lim');
		expect(new Set(await statuses(25, () => postJson('/accounts', address, { username, password: 'short' })))).toEqual(new Set([400]));

		const { capacity } = CLIENT_RATE_LIMITS.signup;
		expect((await postJson('/accounts', address, { username, password: PASSWORD })).status).toBe(201);
		expect(new Set(await statuses(capacity - 1, () => postJson('/accounts', address, { username, password: PASSWORD })))).toEqual(
			new Set([409]),
		);
		const limited = await postJson('/accounts', address, { username: uniqueUsername('lim'), password: PASSWORD });
		expect(limited.status).toBe(429);
		expect(Number(limited.headers.get('Retry-After'))).toBeGreaterThan(0);
		const body = (await limited.json()) as AccountErrorBody;
		expect(body).toEqual({ code: 'RATE_LIMITED', error: 'Too many new accounts from this network. Try again in 1 minute.' });

		expect((await postJson('/accounts/session', address, { username, password: PASSWORD })).status).toBe(200);
	});

	it('limits bearer-token account requests per address; malformed tokens cost nothing; loopback is exempt', async () => {
		const address = '198.51.100.22';
		const { capacity } = CLIENT_RATE_LIMITS.accountSession;
		const token = `${uniqueUsername('nobody')}.${'a'.repeat(43)}`;
		const bearer = (value: string) => ({ Authorization: `Bearer ${value}`, Origin: WEB_APP_ORIGIN });
		const getMe = (from: string | null) => request('/accounts/me', from, { headers: bearer(token) });
		const patchMe = (from: string) =>
			request('/accounts/me', from, {
				method: 'PATCH',
				headers: { ...bearer(token), 'Content-Type': 'application/json' },
				body: JSON.stringify({ displayName: 'Nope' }),
			});
		const logout = (from: string) => request('/accounts/session', from, { method: 'DELETE', headers: bearer(token) });

		expect(new Set(await statuses(capacity + 5, () => request('/accounts/me', address, { headers: bearer('not-a-token') })))).toEqual(
			new Set([401]),
		);
		expect(new Set(await statuses(capacity, () => getMe(address)))).toEqual(new Set([401]));
		for (const send of [getMe, patchMe, logout]) {
			const limited = await send(address);
			expect(limited.status).toBe(429);
			expect(limited.headers.get('Retry-After')).toBe('1');
			expect(limited.headers.get('Access-Control-Allow-Origin')).toBe(WEB_APP_ORIGIN);
			expect((await limited.json()) as AccountErrorBody).toEqual({
				code: 'RATE_LIMITED',
				error: 'Too many account requests from this network. Try again in a moment.',
			});
		}
		expect((await getMe('198.51.100.23')).status).toBe(401);

		vi.setSystemTime(Date.now() + 1_000);
		expect((await getMe(address)).status).toBe(401);
		expect((await getMe(address)).status).toBe(429);

		for (const loopback of ['127.0.0.1', null]) {
			expect(new Set(await statuses(capacity + 5, () => getMe(loopback)))).toEqual(new Set([401]));
		}
	});

	it('limits sign-in attempts per address across usernames', async () => {
		const address = '198.51.100.21';
		const { capacity } = CLIENT_RATE_LIMITS.login;
		const username = uniqueUsername('nobody');
		const attempt = () => postJson('/accounts/session', address, { username, password: PASSWORD });
		expect(new Set(await statuses(capacity, attempt))).toEqual(new Set([401]));
		const limited = await attempt();
		expect(limited.status).toBe(429);
		expect(((await limited.json()) as AccountErrorBody).code).toBe('RATE_LIMITED');
	});

	it('has limits ready for passkeys, Google sign-in, password changes and developer pages', () => {
		const expected = {
			passkeyOptions: { capacity: 30, refillPerSecond: 1 / 2 },
			passkeyVerify: { capacity: 30, refillPerSecond: 1 / 5 },
			googleSignIn: { capacity: 30, refillPerSecond: 1 / 5 },
			passwordChange: { capacity: 10, refillPerSecond: 1 / 30 },
			adminRead: { capacity: 60, refillPerSecond: 1 },
			alertTest: { capacity: 5, refillPerSecond: 1 / 60 },
		} as const;
		expect(CLIENT_RATE_LIMITS).toMatchObject(expected);
		const nowMs = Date.now();
		Object.entries(expected).forEach(([name, { capacity }], index) => {
			const from = new Request('https://example.com/x', { headers: { 'CF-Connecting-IP': `198.51.100.${150 + index}` } });
			const limitName = name as keyof typeof expected;
			for (let taken = 0; taken < capacity; taken += 1) expect(takeClientToken(from, limitName, nowMs)).toBe(0);
			expect(takeClientToken(from, limitName, nowMs)).toBeGreaterThan(0);
		});
	});
});
