import type { Env } from '../env';
import { turnstile, type Turnstile } from '../turnstile';
import { googleKeySet, type GoogleKeySet } from './google';
import { pwnedPasswordsCheck, type LeakCheck } from './pwned-passwords';

/**
 * The services outside this project that account routes ask (ADR 0015 and
 * 0016): Cloudflare Turnstile, Have I Been Pwned, and Google's published
 * sign-in keys. All run in the Worker, before the account's Durable Object is
 * called, so an outside call never holds an account object open.
 */
export interface AccountOutsideChecks {
	readonly turnstile: (env: Env) => Turnstile;
	readonly leakedPassword: LeakCheck;
	/** The keys Google signs ID tokens with. */
	readonly googleKeys: () => GoogleKeySet;
}

const REAL_CHECKS: AccountOutsideChecks = Object.freeze({
	turnstile: (env: Env) => turnstile(env),
	leakedPassword: pwnedPasswordsCheck(),
	googleKeys: googleKeySet,
});

let current: AccountOutsideChecks = REAL_CHECKS;

export function accountOutsideChecks(): AccountOutsideChecks {
	return current;
}

/**
 * The test seam: workerd tests must never reach Cloudflare, Have I Been
 * Pwned or Google. Replaces some checks and returns a function that puts the previous
 * ones back.
 */
export function replaceAccountOutsideChecksForTests(replacement: Partial<AccountOutsideChecks>): () => void {
	const previous = current;
	current = { ...current, ...replacement };
	return () => {
		current = previous;
	};
}
