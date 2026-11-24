import { describe, expect, it } from 'vitest';

import { clientAddressKey } from '../src/client-limits';
import { KeyedRateLimiter, TokenBucket, retryAfterSeconds } from '../src/rate-limit';
import { commandLane } from '../src/room/command-limiter';

describe('TokenBucket', () => {
	it('allows a full burst, then refills at the sustained rate', () => {
		const bucket = new TokenBucket({ capacity: 3, refillPerSecond: 2 }, 1_000);
		expect([bucket.takeOrRetryAfterMs(1_000), bucket.takeOrRetryAfterMs(1_000), bucket.takeOrRetryAfterMs(1_000)]).toEqual([0, 0, 0]);
		expect(bucket.takeOrRetryAfterMs(1_000)).toBe(500);
		expect(bucket.takeOrRetryAfterMs(1_250)).toBe(250);
		expect(bucket.takeOrRetryAfterMs(1_500)).toBe(0);
		const later = 60_000;
		expect([bucket.takeOrRetryAfterMs(later), bucket.takeOrRetryAfterMs(later), bucket.takeOrRetryAfterMs(later)]).toEqual([0, 0, 0]);
		expect(bucket.takeOrRetryAfterMs(later)).toBeGreaterThan(0);
	});

	it('does not refill when the clock moves backwards', () => {
		const bucket = new TokenBucket({ capacity: 1, refillPerSecond: 1 }, 10_000);
		expect(bucket.takeOrRetryAfterMs(10_000)).toBe(0);
		expect(bucket.takeOrRetryAfterMs(5_000)).toBe(1_000);
		expect(bucket.takeOrRetryAfterMs(5_500)).toBe(500);
		expect(bucket.takeOrRetryAfterMs(6_000)).toBe(0);
	});
});

describe('KeyedRateLimiter', () => {
	it('keeps one bucket per key', () => {
		const limiter = new KeyedRateLimiter({ capacity: 1, refillPerSecond: 1 });
		expect(limiter.takeOrRetryAfterMs('a', 0)).toBe(0);
		expect(limiter.takeOrRetryAfterMs('a', 0)).toBe(1_000);
		expect(limiter.takeOrRetryAfterMs('b', 0)).toBe(0);
		limiter.forget('a');
		expect(limiter.takeOrRetryAfterMs('a', 0)).toBe(0);
	});

	it('makes room for a new key by forgetting the least recently used key whose bucket is full again', () => {
		const limiter = new KeyedRateLimiter({ capacity: 1, refillPerSecond: 1 }, 2);
		limiter.takeOrRetryAfterMs('idle', 0);
		limiter.takeOrRetryAfterMs('busy', 900);
		expect(limiter.takeOrRetryAfterMs('newcomer', 1_000)).toBe(0);
		expect(limiter.size).toBe(2);
		expect(limiter.takeOrRetryAfterMs('busy', 1_000)).toBeGreaterThan(0);
		expect(limiter.takeOrRetryAfterMs('newcomer', 1_000)).toBeGreaterThan(0);
	});

	it('never refills an emptied bucket because other keys crowded it out', () => {
		const limiter = new KeyedRateLimiter({ capacity: 1, refillPerSecond: 1 }, 2);
		limiter.takeOrRetryAfterMs('emptied', 0);
		limiter.takeOrRetryAfterMs('other', 0);
		const rotatingKeys = Array.from({ length: 50 }, (_, index) => `rotating-${index}`);
		const allowedWhileRotating = rotatingKeys.filter((key) => limiter.takeOrRetryAfterMs(key, 0) === 0);

		expect(allowedWhileRotating).toEqual(['rotating-0']);
		expect(limiter.size).toBe(2);
		expect(limiter.takeOrRetryAfterMs('emptied', 0)).toBeGreaterThan(0);
		expect(limiter.takeOrRetryAfterMs('emptied', 1_000)).toBe(0);
	});

	it('reports the wait for a key without spending a token or remembering the key', () => {
		const limiter = new KeyedRateLimiter({ capacity: 1, refillPerSecond: 1 });
		expect(limiter.retryAfterMsWithoutTaking('a', 0)).toBe(0);
		expect(limiter.size).toBe(0);
		expect(limiter.takeOrRetryAfterMs('a', 0)).toBe(0);
		expect(limiter.retryAfterMsWithoutTaking('a', 250)).toBe(750);
		expect(limiter.takeOrRetryAfterMs('a', 1_000)).toBe(0);
	});

	it('formats Retry-After as whole seconds, at least one', () => {
		expect(retryAfterSeconds(1)).toBe('1');
		expect(retryAfterSeconds(1_000)).toBe('1');
		expect(retryAfterSeconds(1_001)).toBe('2');
	});
});

describe('clientAddressKey', () => {
	it('keys IPv4 by address and IPv6 by /64', () => {
		expect(clientAddressKey('203.0.113.9')).toBe('v4:203.0.113.9');
		expect(clientAddressKey(' 203.0.113.9 ')).toBe('v4:203.0.113.9');
		expect(clientAddressKey('2001:db8:0:1:aaaa::1')).toBe('v6:2001:db8:0:1');
		expect(clientAddressKey('2001:0DB8:0000:0001:ffff:0:0:2')).toBe('v6:2001:db8:0:1');
		expect(clientAddressKey('2001:db8::')).toBe('v6:2001:db8:0:0');
		expect(clientAddressKey('fe80::1%eth0')).toBe('v6:fe80:0:0:0');
		expect(clientAddressKey('::ffff:198.51.100.7')).toBe('v4:198.51.100.7');
	});

	it('does not limit requests without an address or from loopback', () => {
		expect(clientAddressKey(null)).toBeNull();
		expect(clientAddressKey('')).toBeNull();
		expect(clientAddressKey('127.0.0.1')).toBeNull();
		expect(clientAddressKey('127.8.9.10')).toBeNull();
		expect(clientAddressKey('::1')).toBeNull();
		expect(clientAddressKey('0:0:0:0:0:0:0:1')).toBeNull();
		expect(clientAddressKey('::ffff:127.0.0.1')).toBeNull();
	});

	it('keys anything unparsable by its (bounded) text', () => {
		expect(clientAddressKey('not-an-ip')).toBe('raw:not-an-ip');
		expect(clientAddressKey('1:2:3')).toBe('raw:1:2:3');
		expect(clientAddressKey('x'.repeat(200))).toBe(`raw:${'x'.repeat(64)}`);
	});
});

describe('commandLane', () => {
	it('puts drawing batches in their own lane and everything else in control', () => {
		expect(commandLane({ command: { type: 'drawing.batch', operations: [] } })).toBe('drawing');
		expect(commandLane({ command: { type: 'lobby.ready', ready: true } })).toBe('control');
		expect(commandLane({ command: 'drawing.batch' })).toBe('control');
		expect(commandLane(null)).toBe('control');
		expect(commandLane([1, 2])).toBe('control');
	});
});
