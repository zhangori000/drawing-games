import type { CommunityPackDraft } from '@drawing-games/protocol';
import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';

import type { Env } from '../../src/env';
import worker from '../../src/index';
import type { Turnstile, TurnstileOutcome } from '../../src/turnstile';

/**
 * Addresses from the range set aside for tests (198.18.0.0/15). Each call
 * gets a new one, starting at a random place so test files that share the
 * library do not reuse each other's networks.
 */
let nextAddress = Math.floor(Math.random() * 60_000);

export function uniqueAddress(): string {
	nextAddress = (nextAddress + 1) % 131_072;
	return `198.${18 + (nextAddress >> 16)}.${(nextAddress >> 8) & 255}.${nextAddress & 255}`;
}

let deviceCounter = 0;

export function newDevice(): string {
	deviceCounter += 1;
	return `device_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}_${deviceCounter}`;
}

export function packDraft(overrides: Partial<CommunityPackDraft> = {}): CommunityPackDraft {
	return {
		title: 'Kitchen things',
		description: 'Things you find in a kitchen.',
		topics: ['fun'],
		kidFriendly: true,
		showName: false,
		words: ['kettle', 'toaster', 'frying pan', 'whisk', 'colander', 'ladle'].map((term) => ({ term, definition: null })),
		...overrides,
	};
}

export const ADMIN = Object.freeze({ Authorization: 'Bearer admin-key-used-only-by-the-realtime-tests' });

export interface CommunityCall {
	readonly method?: string;
	readonly device?: string | null;
	readonly body?: unknown;
	/** CF-Connecting-IP. Defaults to a new address for every call. */
	readonly address?: string;
	readonly headers?: Record<string, string>;
	/** Settings on top of the test Worker's own, such as COMMUNITY_WRITES_PAUSED. */
	readonly env?: Partial<Env>;
}

/** A request to the Worker's front door, as a browser on the web app would send it. */
export async function callWorker(path: string, options: CommunityCall = {}): Promise<Response> {
	const headers: Record<string, string> = {
		'CF-Connecting-IP': options.address ?? uniqueAddress(),
		...(options.device === undefined || options.device === null ? {} : { 'X-Device': options.device }),
		...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
		...options.headers,
	};
	const request = new Request(`https://example.com${path}`, {
		method: options.method ?? 'GET',
		headers,
		...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
	});
	const context = createExecutionContext();
	const response = await worker.fetch(request, { ...env, ...options.env } as Env, context);
	await waitOnExecutionContext(context);
	return response;
}

export interface TurnstileCall {
	readonly token: string | null | undefined;
	readonly remoteIp: string | null | undefined;
	readonly action: string | undefined;
}

/** A stand-in for Cloudflare Turnstile that answers `outcome` and remembers what it was asked. */
export function fakeTurnstile(outcome: TurnstileOutcome): { readonly calls: TurnstileCall[]; readonly make: () => Turnstile } {
	const calls: TurnstileCall[] = [];
	return {
		calls,
		make: () => ({
			async verify(token, remoteIp, action) {
				calls.push({ token, remoteIp, action });
				return outcome;
			},
		}),
	};
}
