import type { AccountActor } from './accounts/account-actor';
import type { PackLibrary } from './community/pack-library';
import type { IdeaBoard } from './ideas/idea-board';
import type { GameRoom } from './room/game-room';
import type { SignInPointer } from './sign-in/sign-in-pointer';
import type { UsageMeter } from './usage/usage-meter';

export interface Env {
	GAME_ROOM: DurableObjectNamespace<GameRoom>;
	ACCOUNTS: DurableObjectNamespace<AccountActor>;
	USAGE: DurableObjectNamespace<UsageMeter>;
	PACK_LIBRARY: DurableObjectNamespace<PackLibrary>;
	IDEA_BOARD: DurableObjectNamespace<IdeaBoard>;
	SIGN_IN: DurableObjectNamespace<SignInPointer>;
	DEV_TOOLS?: string;
	/** Secret. The developer's key for admin requests; see admin.ts. */
	ADMIN_KEY?: string;
	/** Comma-separated web app addresses a browser may call from, compared exactly (ADR 0016). */
	ALLOWED_ORIGINS?: string;
	/** Secret. Turnstile checks are off while it is empty (ADR 0016). */
	TURNSTILE_SECRET?: string;
	/** Google OAuth client id. Empty means Sign in with Google is off (ADR 0015). */
	GOOGLE_CLIENT_ID?: string;
	/** WebAuthn relying party id: the web app's host name (ADR 0015). */
	WEBAUTHN_RP_ID?: string;
	/** Comma-separated exact addresses a passkey ceremony may come from (ADR 0015). */
	WEBAUTHN_ORIGINS?: string;
	/** Secret. Where usage alerts are posted; empty means no alerts. */
	ALERT_WEBHOOK_URL?: string;
	/** "free" or "paid": which Cloudflare plan's daily caps usage is measured against. */
	CLOUDFLARE_PLAN?: string;
	/** "on" keeps pack lists in each Cloudflare data center's cache for a short while. */
	LIST_EDGE_CACHE?: string;
	/** "on" stops new shares and edits of community packs, for an emergency. */
	COMMUNITY_WRITES_PAUSED?: string;
}

export function devToolsEnabled(env: Pick<Env, 'DEV_TOOLS'>): boolean {
	return env.DEV_TOOLS === 'true';
}

const ON_VALUES: ReadonlySet<string> = new Set(['on', 'true', 'yes', '1']);

/** A switch variable: "on", "true", "yes" or "1" turn it on; anything else, missing included, is off. */
export function flagOn(value: string | undefined): boolean {
	return ON_VALUES.has((value ?? '').trim().toLowerCase());
}

/** A variable's value with spaces trimmed, or null when it is missing or empty. */
export function configuredValue(value: string | undefined): string | null {
	const trimmed = (value ?? '').trim();
	return trimmed.length === 0 ? null : trimmed;
}

/** The entries of a comma-separated variable, trimmed, empty entries dropped. */
export function listOf(value: string | undefined): string[] {
	return (value ?? '')
		.split(',')
		.map((entry) => entry.trim())
		.filter((entry) => entry.length > 0);
}

/**
 * Browsers send an origin as lower-case scheme, host and port with no path.
 * Configured entries are brought to the same shape, so a stray capital letter
 * or trailing slash in the dashboard does not lock the web app out.
 */
function normalizeOrigin(entry: string): string {
	return entry.replace(/\/+$/, '').toLowerCase();
}

export function allowedOrigins(env: Pick<Env, 'ALLOWED_ORIGINS'>): string[] {
	return listOf(env.ALLOWED_ORIGINS).map(normalizeOrigin);
}

/** The host names of ALLOWED_ORIGINS, for checks that only see a host (Turnstile). */
export function allowedHosts(env: Pick<Env, 'ALLOWED_ORIGINS'>): string[] {
	return allowedOrigins(env).flatMap((origin) => {
		try {
			return [new URL(origin).hostname];
		} catch {
			return [];
		}
	});
}

export function webAuthnOrigins(env: Pick<Env, 'WEBAUTHN_ORIGINS'>): string[] {
	return listOf(env.WEBAUTHN_ORIGINS).map(normalizeOrigin);
}

export type CloudflarePlan = 'free' | 'paid';

/** Anything other than "paid" counts as the free plan, the safer guess for usage warnings. */
export function cloudflarePlan(env: Pick<Env, 'CLOUDFLARE_PLAN'>): CloudflarePlan {
	return (env.CLOUDFLARE_PLAN ?? '').trim().toLowerCase() === 'paid' ? 'paid' : 'free';
}
