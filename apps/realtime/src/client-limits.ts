import { KeyedRateLimiter, type TokenBucketPolicy } from './rate-limit';

export const CLIENT_RATE_LIMITS = Object.freeze({
	roomCreate: { capacity: 30, refillPerSecond: 1 / 2 },
	roomLookup: { capacity: 120, refillPerSecond: 2 },
	signup: { capacity: 20, refillPerSecond: 1 / 30 },
	login: { capacity: 30, refillPerSecond: 1 / 5 },
	usageRead: { capacity: 30, refillPerSecond: 1 / 2 },
	accountSession: { capacity: 60, refillPerSecond: 1 },
	communityRead: { capacity: 120, refillPerSecond: 2 },
	communityWrite: { capacity: 20, refillPerSecond: 1 / 10 },
	communityLike: { capacity: 60, refillPerSecond: 1 / 2 },
	ideasRead: { capacity: 120, refillPerSecond: 2 },
	ideasWrite: { capacity: 12, refillPerSecond: 1 / 20 },
	ideasLike: { capacity: 60, refillPerSecond: 1 / 2 },
	passkeyOptions: { capacity: 30, refillPerSecond: 1 / 2 },
	passkeyVerify: { capacity: 30, refillPerSecond: 1 / 5 },
	googleSignIn: { capacity: 30, refillPerSecond: 1 / 5 },
	passwordChange: { capacity: 10, refillPerSecond: 1 / 30 },
	adminRead: { capacity: 60, refillPerSecond: 1 },
	alertTest: { capacity: 5, refillPerSecond: 1 / 60 },
	/**
	 * Failed password sign-ins from one network across every username, so one
	 * common password cannot be tried on account after account (password
	 * spraying). Taken only when a sign-in fails; a successful one costs
	 * nothing. The burst matches `login`; once it is spent, failures come back
	 * one per 30 s instead of one per 5 s. Kept in memory like every limit
	 * here, so it costs no rows.
	 */
	loginFailure: { capacity: 30, refillPerSecond: 1 / 30 },
} satisfies Record<string, TokenBucketPolicy>);

export type ClientLimitName = keyof typeof CLIENT_RATE_LIMITS;

export const BUSY_SUBSCRIBERS_ONE_IPV6_SITE_MAY_HAVE_AT_ONCE = 16;

export function ipv6SiteAllowance(perAddress: TokenBucketPolicy): TokenBucketPolicy {
	return {
		capacity: perAddress.capacity * BUSY_SUBSCRIBERS_ONE_IPV6_SITE_MAY_HAVE_AT_ONCE,
		refillPerSecond: perAddress.refillPerSecond * BUSY_SUBSCRIBERS_ONE_IPV6_SITE_MAY_HAVE_AT_ONCE,
	};
}

interface ClientLimiters {
	readonly perAddress: KeyedRateLimiter;
	readonly perIpv6Site: KeyedRateLimiter;
}

function clientLimiters(perAddress: TokenBucketPolicy): ClientLimiters {
	return { perAddress: new KeyedRateLimiter(perAddress), perIpv6Site: new KeyedRateLimiter(ipv6SiteAllowance(perAddress)) };
}

const limiters: Readonly<Record<ClientLimitName, ClientLimiters>> = {
	roomCreate: clientLimiters(CLIENT_RATE_LIMITS.roomCreate),
	roomLookup: clientLimiters(CLIENT_RATE_LIMITS.roomLookup),
	signup: clientLimiters(CLIENT_RATE_LIMITS.signup),
	login: clientLimiters(CLIENT_RATE_LIMITS.login),
	usageRead: clientLimiters(CLIENT_RATE_LIMITS.usageRead),
	accountSession: clientLimiters(CLIENT_RATE_LIMITS.accountSession),
	communityRead: clientLimiters(CLIENT_RATE_LIMITS.communityRead),
	communityWrite: clientLimiters(CLIENT_RATE_LIMITS.communityWrite),
	communityLike: clientLimiters(CLIENT_RATE_LIMITS.communityLike),
	ideasRead: clientLimiters(CLIENT_RATE_LIMITS.ideasRead),
	ideasWrite: clientLimiters(CLIENT_RATE_LIMITS.ideasWrite),
	ideasLike: clientLimiters(CLIENT_RATE_LIMITS.ideasLike),
	passkeyOptions: clientLimiters(CLIENT_RATE_LIMITS.passkeyOptions),
	passkeyVerify: clientLimiters(CLIENT_RATE_LIMITS.passkeyVerify),
	googleSignIn: clientLimiters(CLIENT_RATE_LIMITS.googleSignIn),
	passwordChange: clientLimiters(CLIENT_RATE_LIMITS.passwordChange),
	adminRead: clientLimiters(CLIENT_RATE_LIMITS.adminRead),
	alertTest: clientLimiters(CLIENT_RATE_LIMITS.alertTest),
	loginFailure: clientLimiters(CLIENT_RATE_LIMITS.loginFailure),
};

export function takeClientToken(request: Request, name: ClientLimitName, nowMs = Date.now()): number {
	const client = clientNetwork(request.headers.get('CF-Connecting-IP'));
	if (client === null) return 0;
	const { perAddress, perIpv6Site } = limiters[name];
	const { addressKey, ipv6SiteKey } = client;
	if (ipv6SiteKey === null) return perAddress.takeOrRetryAfterMs(addressKey, nowMs);

	const siteRetryAfterMs = perIpv6Site.retryAfterMsWithoutTaking(ipv6SiteKey, nowMs);
	if (siteRetryAfterMs > 0) return siteRetryAfterMs;
	const addressRetryAfterMs = perAddress.takeOrRetryAfterMs(addressKey, nowMs);
	if (addressRetryAfterMs > 0) return addressRetryAfterMs;
	return perIpv6Site.takeOrRetryAfterMs(ipv6SiteKey, nowMs);
}

/**
 * How long this network must wait before the named limit lets it through, or
 * 0, without taking a token: for limits that are taken only after the fact,
 * such as a failed sign-in.
 */
export function clientRetryAfterMs(request: Request, name: ClientLimitName, nowMs = Date.now()): number {
	const client = clientNetwork(request.headers.get('CF-Connecting-IP'));
	if (client === null) return 0;
	const { perAddress, perIpv6Site } = limiters[name];
	const siteRetryAfterMs = client.ipv6SiteKey === null ? 0 : perIpv6Site.retryAfterMsWithoutTaking(client.ipv6SiteKey, nowMs);
	return Math.max(siteRetryAfterMs, perAddress.retryAfterMsWithoutTaking(client.addressKey, nowMs));
}

export interface ClientNetwork {
	readonly addressKey: string;
	readonly ipv6SiteKey: string | null;
}

const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const IPV4_MAPPED = /^(?:::ffff:|(?:0{1,4}:){5}ffff:)(\d{1,3}(?:\.\d{1,3}){3})$/;
const MAX_RAW_KEY_LENGTH = 64;
const IPV6_SUBSCRIBER_PREFIX_GROUPS = 4;
const IPV6_SITE_PREFIX_GROUPS = 3;

export function clientNetwork(header: string | null): ClientNetwork | null {
	const address = (header ?? '').trim().toLowerCase();
	if (address.length === 0) return null;
	const v4 = IPV4_MAPPED.exec(address)?.[1] ?? (IPV4.test(address) ? address : null);
	if (v4 !== null) return v4.startsWith('127.') ? null : { addressKey: `v4:${v4}`, ipv6SiteKey: null };
	const groups = expandIpv6(address);
	if (groups === null) return { addressKey: `raw:${address.slice(0, MAX_RAW_KEY_LENGTH)}`, ipv6SiteKey: null };
	if (groups.every((group, index) => group === (index === 7 ? '1' : '0'))) return null;
	return {
		addressKey: `v6:${groups.slice(0, IPV6_SUBSCRIBER_PREFIX_GROUPS).join(':')}`,
		ipv6SiteKey: `v6site:${groups.slice(0, IPV6_SITE_PREFIX_GROUPS).join(':')}`,
	};
}

export function clientAddressKey(header: string | null): string | null {
	return clientNetwork(header)?.addressKey ?? null;
}

const KEY_FOR_CLIENTS_WITHOUT_A_PUBLIC_ADDRESS = 'local';

export function widestClientNetworkKey(request: Request): string {
	const client = clientNetwork(request.headers.get('CF-Connecting-IP'));
	if (client === null) return KEY_FOR_CLIENTS_WITHOUT_A_PUBLIC_ADDRESS;
	return client.ipv6SiteKey ?? client.addressKey;
}

function expandIpv6(address: string): string[] | null {
	const bare = address.split('%')[0] ?? '';
	if (!/^[0-9a-f:]+$/.test(bare)) return null;
	const halves = bare.split('::');
	if (halves.length > 2) return null;
	const head = halves[0] ? halves[0].split(':') : [];
	const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
	const missing = 8 - head.length - tail.length;
	if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
	const groups = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill('0'), ...tail];
	if (!groups.every((group) => /^[0-9a-f]{1,4}$/.test(group))) return null;
	return groups.map((group) => group.replace(/^0+(?=.)/, ''));
}
