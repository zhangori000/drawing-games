import type { RunbookSection } from './links';
import type { AlertingLoadLevel } from './load-gauge';

/**
 * The single, site-wide Durable Objects the load gauge watches. Each name is
 * one object handling every player's requests, so it is the one that can hit
 * Cloudflare's per-object limit. Rooms and accounts are one object each per
 * room or player and are not gauged.
 */
export const GAUGED_OBJECT_NAMES = ['library', 'idea-board', 'usage-meter'] as const;

export type GaugedObjectName = (typeof GAUGED_OBJECT_NAMES)[number];

export interface GaugedObjectInfo {
	/** How the object is named on /admin/load and in alerts. */
	readonly label: string;
	/** The next step an alert names, from docs/runbooks/library-scaling.md. */
	readonly nextSteps: Readonly<Record<AlertingLoadLevel, string>>;
	/** The runbook section for each level; the alert links straight to it. */
	readonly runbookSections: Readonly<Record<AlertingLoadLevel, RunbookSection>>;
}

export const GAUGED_OBJECTS_INFO: Readonly<Record<GaugedObjectName, GaugedObjectInfo>> = Object.freeze({
	library: {
		label: 'Community library',
		nextSteps: {
			watch: `Nothing to do yet. Look at the live numbers once today.`,
			'heads-up': `Turn on LIST_EDGE_CACHE: set it to "on" in apps/realtime/wrangler.jsonc and deploy. It only works with the Worker on a custom domain.`,
			'wake-up': `Open Claude Code and start moving likes and plays out of the library.`,
			critical: `Turn on COMMUNITY_WRITES_PAUSED and deploy, so reads keep working while you migrate.`,
		},
		runbookSections: { watch: 'the levels', 'heads-up': 'step 2', 'wake-up': 'step 3', critical: 'step 4' },
	},
	'idea-board': {
		label: 'Idea board',
		nextSteps: {
			watch: `Nothing to do yet. Look at the live numbers once today.`,
			'heads-up': `Idea lists are cached by browsers only. Ask Claude Code to put them behind the edge cache like pack lists.`,
			'wake-up': `Open Claude Code and plan moving likes and comments out of the idea board.`,
			critical: `Turn on COMMUNITY_WRITES_PAUSED and deploy: it pauses idea posts, likes and comments too, and reading keeps working.`,
		},
		runbookSections: { watch: 'Idea board', 'heads-up': 'Idea board', 'wake-up': 'Idea board', critical: 'Idea board' },
	},
	'usage-meter': {
		label: 'Usage meter',
		nextSteps: {
			watch: `Nothing to do yet. Look at the live numbers once today.`,
			'heads-up': `Report usage less often: raise FRONT_DOOR_REPORT_EVERY_MS and the objects' usage flush delays.`,
			'wake-up': `Open Claude Code and batch usage reports harder, or split the meter. Games keep working if it fails.`,
			critical: `Raise the report intervals now. Usage reports may fail; games keep working, but the home page estimate will run low.`,
		},
		runbookSections: { watch: 'Usage meter', 'heads-up': 'Usage meter', 'wake-up': 'Usage meter', critical: 'Usage meter' },
	},
});
