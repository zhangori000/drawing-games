import { isAdminRequest } from '../admin';
import { takeClientToken, type ClientLimitName } from '../client-limits';
import { cloudflarePlan, type CloudflarePlan, type Env } from '../env';
import { jsonResponse, methodNotAllowed, notFound, tooManyRequests } from '../http';
import { describeError } from '../room/log';
import { usageMeter } from '../usage/client';
import { FREE_CAP_LEVEL_STARTS, freePlanItems, type FreeCapLevel, type FreePlanItem } from '../usage/free-plan-alerts';
import { alertWebhook, sendAlert, type Alert, type AlertOptions, type AlertService } from './alerts';
import { liveNumbersLine, liveNumbersUrl } from './links';
import {
	ALERTING_LOAD_LEVELS,
	DURABLE_OBJECT_SOFT_LIMIT_PER_SECOND,
	LOAD_AVERAGE_SECONDS,
	LOAD_LEVEL_STARTS,
	loadLevelOf,
	percentOfSoftLimit,
	type AlertingLoadLevel,
	type LoadLevel,
	type LoadSnapshot,
} from './load-gauge';
import { GAUGED_OBJECTS_INFO, type GaugedObjectName } from './objects';
import { GAUGED_OBJECTS, type GaugedObject } from './registry';
import { LOAD_ALERT_COOLDOWN_MS } from './watch';

/**
 * The owner's private load page (ADR 0017): GET /admin/load and
 * POST /admin/load/test-alert. Without the admin key both answer 404, like
 * every developer endpoint, so players never learn what they hold.
 */

export interface LoadObjectReport extends LoadSnapshot {
	readonly name: GaugedObjectName;
	readonly label: string;
	/** False when the object did not answer, which can itself mean it is overloaded. */
	readonly available: boolean;
	readonly level: LoadLevel;
	readonly percentOfSoftLimit: number;
}

export interface FreePlanReport {
	readonly day: string;
	readonly plan: CloudflarePlan;
	readonly resetsAtMs: number;
	readonly items: readonly FreePlanItem[];
}

export interface LoadReport {
	readonly generatedAtMs: number;
	readonly objects: readonly LoadObjectReport[];
	/** Null when the usage meter did not answer. */
	readonly freePlan: FreePlanReport | null;
	readonly alerts: { readonly configured: boolean; readonly service: AlertService | null };
	readonly thresholds: LoadThresholds;
}

export interface LoadThresholds {
	readonly softLimitPerSecond: number;
	readonly averageSeconds: number;
	readonly levels: readonly { readonly level: AlertingLoadLevel; readonly fromPercent: number; readonly fromPerSecond: number }[];
	readonly freePlan: readonly { readonly level: Exclude<FreeCapLevel, 'calm'>; readonly fromPercent: number }[];
	readonly alertCooldownMinutes: number;
}

export interface TestAlertResult {
	readonly configured: boolean;
	readonly service: AlertService | null;
	/** True when the webhook answered with success. */
	readonly delivered: boolean;
}

export interface LoadRouteOptions {
	/** Test seams. */
	readonly objects?: readonly GaugedObject[];
	readonly alertOptions?: AlertOptions;
}

export const LOAD_THRESHOLDS: LoadThresholds = Object.freeze({
	softLimitPerSecond: DURABLE_OBJECT_SOFT_LIMIT_PER_SECOND,
	averageSeconds: LOAD_AVERAGE_SECONDS,
	levels: ALERTING_LOAD_LEVELS.map((level) => ({
		level,
		fromPercent: Math.round(LOAD_LEVEL_STARTS[level] * 100),
		fromPerSecond: Math.round(LOAD_LEVEL_STARTS[level] * DURABLE_OBJECT_SOFT_LIMIT_PER_SECOND),
	})),
	freePlan: (['half', 'nearly-out'] as const).map((level) => ({ level, fromPercent: Math.round(FREE_CAP_LEVEL_STARTS[level] * 100) })),
	alertCooldownMinutes: LOAD_ALERT_COOLDOWN_MS / 60_000,
});

/** The alert the load page's Test button sends, with the same link as a real alert. */
export function testAlert(env: Pick<Env, 'ALLOWED_ORIGINS'>): Alert {
	const liveNumbers = liveNumbersUrl(env);
	return {
		level: 'test',
		title: 'Test alert from Dual Draw',
		body: [
			'This is a test sent from the load page. When the community library or the free plan gets busy, alerts like this one arrive here.',
			liveNumbersLine(liveNumbers),
		].join('\n'),
		...(liveNumbers === null ? {} : { click: liveNumbers }),
	};
}

const NO_LOAD: LoadSnapshot = Object.freeze({
	perSecondNow: 0,
	peakSecondLastMinute: 0,
	peakSecondLastHour: 0,
	peakToday: 0,
	recentHours: [],
});

function limited(request: Request, name: ClientLimitName): Response | null {
	const retryAfterMs = takeClientToken(request, name);
	return retryAfterMs > 0
		? tooManyRequests({ error: 'Too many requests. Try again in a moment.', code: 'RATE_LIMITED', retryAfterMs }, retryAfterMs)
		: null;
}

async function objectReport(object: GaugedObject, env: Env): Promise<LoadObjectReport> {
	const { label } = GAUGED_OBJECTS_INFO[object.name];
	try {
		const snapshot = await object.loadSnapshot(env);
		return {
			name: object.name,
			label,
			...snapshot,
			available: true,
			level: loadLevelOf(snapshot.perSecondNow),
			percentOfSoftLimit: percentOfSoftLimit(snapshot.perSecondNow),
		};
	} catch (error) {
		console.warn('load: an object did not answer', { object: object.name, ...describeError(error) });
		return { name: object.name, label, ...NO_LOAD, available: false, level: 'calm', percentOfSoftLimit: 0 };
	}
}

async function freePlanReport(env: Env): Promise<FreePlanReport | null> {
	try {
		const today = await usageMeter(env).adminToday();
		return { day: today.day, plan: cloudflarePlan(env), resetsAtMs: today.resetsAtMs, items: freePlanItems(today.used) };
	} catch (error) {
		console.warn('load: the usage meter did not answer', describeError(error));
		return null;
	}
}

export async function loadReport(env: Env, objects: readonly GaugedObject[] = GAUGED_OBJECTS): Promise<LoadReport> {
	const [reports, freePlan] = await Promise.all([Promise.all(objects.map((object) => objectReport(object, env))), freePlanReport(env)]);
	const webhook = alertWebhook(env);
	return {
		generatedAtMs: Date.now(),
		objects: reports,
		freePlan,
		alerts: { configured: webhook !== null, service: webhook?.service ?? null },
		thresholds: LOAD_THRESHOLDS,
	};
}

/**
 * Each route takes its rate limit before the admin key is checked, so a
 * script cannot guess at the key as fast as Cloudflare lets it through
 * (review finding F9).
 */
export async function handleLoadRequest(request: Request, env: Env, url: URL, options: LoadRouteOptions = {}): Promise<Response> {
	if (url.pathname === '/admin/load') {
		const blocked = limited(request, 'adminRead');
		if (blocked) return blocked;
		if (!isAdminRequest(request, env)) return notFound();
		if (request.method !== 'GET') return methodNotAllowed('GET');
		return jsonResponse(await loadReport(env, options.objects), 200);
	}
	if (url.pathname === '/admin/load/test-alert') {
		const blocked = limited(request, 'alertTest');
		if (blocked) return blocked;
		if (!isAdminRequest(request, env)) return notFound();
		if (request.method !== 'POST') return methodNotAllowed('POST');
		const webhook = alertWebhook(env);
		const delivery = webhook === null ? 'not-configured' : await sendAlert(env, testAlert(env), options.alertOptions);
		const result: TestAlertResult = { configured: webhook !== null, service: webhook?.service ?? null, delivered: delivery === 'sent' };
		return jsonResponse(result, 200);
	}
	return notFound();
}
