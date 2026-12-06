import { isRecord } from '../browser-storage'

/**
 * What GET /admin/load answers (apps/realtime/src/load/routes.ts, ADR 0017).
 * Only the developer sees it. The shapes are checked here by hand because the
 * page must not show half a report as if it were the whole truth.
 */

export const LOAD_LEVELS = [
  'calm',
  'watch',
  'heads-up',
  'wake-up',
  'critical',
] as const

export type LoadLevel = (typeof LOAD_LEVELS)[number]

export const FREE_CAP_LEVELS = ['calm', 'half', 'nearly-out'] as const

export type FreeCapLevel = (typeof FREE_CAP_LEVELS)[number]

export interface LoadHour {
  readonly hourStartMs: number
  readonly peakPerSecond: number
  readonly requests: number
}

export interface LoadObject {
  readonly name: string
  readonly label: string
  readonly available: boolean
  readonly perSecondNow: number
  readonly peakSecondLastMinute: number
  readonly peakSecondLastHour: number
  readonly peakToday: number
  readonly recentHours: readonly LoadHour[]
  readonly level: LoadLevel
  readonly percentOfSoftLimit: number
}

export interface FreePlanItem {
  readonly name: string
  readonly label: string
  readonly used: number
  readonly cap: number
  readonly percent: number
  readonly level: FreeCapLevel
}

export interface FreePlanReport {
  readonly day: string
  readonly plan: 'free' | 'paid'
  readonly resetsAtMs: number
  readonly items: readonly FreePlanItem[]
}

export interface LoadReport {
  readonly generatedAtMs: number
  readonly objects: readonly LoadObject[]
  readonly freePlan: FreePlanReport | null
  readonly alerts: {
    readonly configured: boolean
    readonly service: string | null
  }
  readonly thresholds: {
    readonly softLimitPerSecond: number
    readonly averageSeconds: number
    readonly levels: readonly LevelStart[]
  }
}

export interface LevelStart {
  readonly level: Exclude<LoadLevel, 'calm'>
  readonly fromPerSecond: number
}

export interface TestAlertResult {
  readonly configured: boolean
  readonly service: string | null
  readonly delivered: boolean
}

function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : null
}

function text(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function oneOf<T extends string>(
  allowed: readonly T[],
  value: unknown,
): T | null {
  return typeof value === 'string' &&
    (allowed as readonly string[]).includes(value)
    ? (value as T)
    : null
}

function listOf<T>(
  value: unknown,
  parse: (entry: unknown) => T | null,
): T[] | null {
  if (!Array.isArray(value)) return null
  const parsed: T[] = []
  for (const entry of value as unknown[]) {
    const item = parse(entry)
    if (item === null) return null
    parsed.push(item)
  }
  return parsed
}

function parseHour(value: unknown): LoadHour | null {
  if (!isRecord(value)) return null
  const hourStartMs = count(value.hourStartMs)
  const peakPerSecond = count(value.peakPerSecond)
  const requests = count(value.requests)
  return hourStartMs === null || peakPerSecond === null || requests === null
    ? null
    : { hourStartMs, peakPerSecond, requests }
}

function parseObject(value: unknown): LoadObject | null {
  if (!isRecord(value)) return null
  const name = text(value.name)
  const label = text(value.label)
  const perSecondNow = count(value.perSecondNow)
  const peakSecondLastMinute = count(value.peakSecondLastMinute)
  const peakSecondLastHour = count(value.peakSecondLastHour)
  const peakToday = count(value.peakToday)
  const recentHours = listOf(value.recentHours, parseHour)
  const level = oneOf(LOAD_LEVELS, value.level)
  const percentOfSoftLimit = count(value.percentOfSoftLimit)
  if (
    name === null ||
    label === null ||
    typeof value.available !== 'boolean' ||
    perSecondNow === null ||
    peakSecondLastMinute === null ||
    peakSecondLastHour === null ||
    peakToday === null ||
    recentHours === null ||
    level === null ||
    percentOfSoftLimit === null
  ) {
    return null
  }
  return {
    name,
    label,
    available: value.available,
    perSecondNow,
    peakSecondLastMinute,
    peakSecondLastHour,
    peakToday,
    recentHours,
    level,
    percentOfSoftLimit,
  }
}

function parseLevelStart(value: unknown): LevelStart | null {
  if (!isRecord(value)) return null
  const level = oneOf(LOAD_LEVELS, value.level)
  const fromPerSecond = count(value.fromPerSecond)
  return level === null || level === 'calm' || fromPerSecond === null
    ? null
    : { level, fromPerSecond }
}

function parseFreePlanItem(value: unknown): FreePlanItem | null {
  if (!isRecord(value)) return null
  const name = text(value.name)
  const label = text(value.label)
  const used = count(value.used)
  const cap = count(value.cap)
  const percent = count(value.percent)
  const level = oneOf(FREE_CAP_LEVELS, value.level)
  return name === null ||
    label === null ||
    used === null ||
    cap === null ||
    cap === 0 ||
    percent === null ||
    level === null
    ? null
    : { name, label, used, cap, percent, level }
}

function parseFreePlan(value: unknown): FreePlanReport | null | undefined {
  if (value === null) return null
  if (!isRecord(value)) return undefined
  const day = text(value.day)
  const plan = oneOf(['free', 'paid'] as const, value.plan)
  const resetsAtMs = count(value.resetsAtMs)
  const items = listOf(value.items, parseFreePlanItem)
  return day === null || plan === null || resetsAtMs === null || items === null
    ? undefined
    : { day, plan, resetsAtMs, items }
}

/** The report, or null when the answer is not one. */
export function parseLoadReport(value: unknown): LoadReport | null {
  if (!isRecord(value)) return null
  const generatedAtMs = count(value.generatedAtMs)
  const objects = listOf(value.objects, parseObject)
  const freePlan = parseFreePlan(value.freePlan)
  const alerts = value.alerts
  const thresholds = value.thresholds
  if (
    generatedAtMs === null ||
    objects === null ||
    freePlan === undefined ||
    !isRecord(alerts) ||
    typeof alerts.configured !== 'boolean' ||
    !isRecord(thresholds)
  ) {
    return null
  }
  const softLimitPerSecond = count(thresholds.softLimitPerSecond)
  const averageSeconds = count(thresholds.averageSeconds)
  const levels = listOf(thresholds.levels, parseLevelStart)
  if (softLimitPerSecond === null || softLimitPerSecond === 0) return null
  if (averageSeconds === null || levels === null) return null
  return {
    generatedAtMs,
    objects,
    freePlan,
    alerts: { configured: alerts.configured, service: text(alerts.service) },
    thresholds: { softLimitPerSecond, averageSeconds, levels },
  }
}

/** The level a rate falls in, from the starts the server sent. */
export function levelForRate(
  perSecond: number,
  levels: readonly LevelStart[],
): LoadLevel {
  let found: LoadLevel = 'calm'
  let from = -1
  for (const start of levels) {
    if (perSecond >= start.fromPerSecond && start.fromPerSecond > from) {
      found = start.level
      from = start.fromPerSecond
    }
  }
  return found
}

export function parseTestAlertResult(value: unknown): TestAlertResult | null {
  if (
    !isRecord(value) ||
    typeof value.configured !== 'boolean' ||
    typeof value.delivered !== 'boolean'
  ) {
    return null
  }
  return {
    configured: value.configured,
    service: text(value.service),
    delivered: value.delivered,
  }
}
