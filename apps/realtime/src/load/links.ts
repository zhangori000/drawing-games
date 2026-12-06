import { allowedOrigins, type Env } from '../env';

/**
 * Full addresses for the owner's alerts, so a tap on the phone opens the page
 * instead of naming a path to type by hand.
 */

/** The scaling runbook on GitHub, readable from a phone. */
export const RUNBOOK_URL = 'https://github.com/zhangori000/drawing-games/blob/main/docs/runbooks/library-scaling.md';

/**
 * The load page on the web app: the first ALLOWED_ORIGINS entry (the
 * player-facing site comes first there) plus /admin/load. Null when no origin
 * is set, as in tests and some local setups.
 */
export function liveNumbersUrl(env: Pick<Env, 'ALLOWED_ORIGINS'>): string | null {
	return adminPageUrl(env, '/admin/load');
}

/** A page of the web app by its full address, or null when no origin is set. */
export function adminPageUrl(env: Pick<Env, 'ALLOWED_ORIGINS'>, path: `/${string}`): string | null {
	const [origin] = allowedOrigins(env);
	if (origin === undefined) return null;
	try {
		return new URL(path, origin).toString();
	} catch {
		return null;
	}
}

/** The last line of every alert: the full link, or the path when no origin is set. */
export function liveNumbersLine(url: string | null): string {
	return url === null ? 'Live numbers: /admin/load on the web app.' : `Live numbers: ${url}`;
}

/**
 * The runbook sections alerts point at, each with its heading word for word,
 * so the link opens at that section on a phone instead of at the top of the
 * page. A test checks every heading is in docs/runbooks/library-scaling.md.
 */
export const RUNBOOK_HEADINGS = Object.freeze({
	'the levels': 'The levels',
	'step 1': 'Step 1: on the free plan, the first real alarm is the daily cap',
	'step 2': 'Step 2: heads-up, put pack lists in the edge cache',
	'step 3': 'Step 3: wake up, take work out of the one object',
	'step 4': 'Step 4: critical, pause writes while migrating',
	'Idea board': 'Idea board',
	'Usage meter': 'Usage meter',
});

export type RunbookSection = keyof typeof RUNBOOK_HEADINGS;

/**
 * GitHub's anchor for a Markdown heading: small letters, punctuation dropped,
 * spaces turned into hyphens ("Step 2: heads-up" is "step-2-heads-up").
 */
export function githubHeadingAnchor(heading: string): string {
	return heading
		.trim()
		.toLowerCase()
		.replace(/[^\p{L}\p{N}\s_-]/gu, '')
		.replace(/\s/g, '-');
}

/** The runbook's full address, opened at the section. */
export function runbookUrl(section: RunbookSection): string {
	return `${RUNBOOK_URL}#${githubHeadingAnchor(RUNBOOK_HEADINGS[section])}`;
}

/** The runbook line alerts carry under their next step. */
export function runbookLine(section: RunbookSection): string {
	return `Runbook (${section}): ${runbookUrl(section)}`;
}
