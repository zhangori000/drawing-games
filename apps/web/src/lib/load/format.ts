import type {
  FreeCapLevel,
  FreePlanItem,
  LoadHour,
  LoadLevel,
  LoadObject,
} from './report'

/** Plain words for the /admin/load page. Only the developer sees them. */

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

/** The page asks again this often while it is visible. */
export const REFRESH_EVERY_MS = 10_000

/**
 * Each check costs a Worker request and a few Durable Object requests, which
 * the free plan caps per day, so automatic checks stop after this long.
 */
export const AUTO_REFRESH_FOR_MS = 30 * 60 * 1000

export interface LevelInfo {
  readonly word: string
  readonly meaning: string
  /** Tailwind classes for the level's chip and for its bar. */
  readonly chip: string
  readonly bar: string
}

export const LOAD_LEVEL_INFO: Readonly<Record<LoadLevel, LevelInfo>> = {
  calm: {
    word: 'Calm',
    meaning: 'Nothing to do.',
    chip: 'bg-good-soft text-good-ink',
    bar: 'bg-good',
  },
  watch: {
    word: 'Watch',
    meaning: 'Busier than usual. Nothing to do yet.',
    chip: 'bg-ink/[0.06] text-ink/80',
    bar: 'bg-ink/45',
  },
  'heads-up': {
    word: 'Heads-up',
    meaning: 'Time to turn on the list cache. See the runbook.',
    chip: 'bg-alert-soft text-alert-ink',
    bar: 'bg-alert',
  },
  'wake-up': {
    word: 'Wake up',
    meaning: 'Start the migration. See the runbook.',
    chip: 'bg-bad-soft text-bad-ink',
    bar: 'bg-bad',
  },
  critical: {
    word: 'Critical',
    meaning: 'Shed writes now. See the runbook.',
    chip: 'bg-bad text-white',
    bar: 'bg-bad',
  },
}

export const FREE_CAP_INFO: Readonly<
  Record<FreeCapLevel, { readonly word: string | null; readonly bar: string }>
> = {
  calm: { word: null, bar: 'bg-good' },
  half: { word: 'Half used', bar: 'bg-alert' },
  'nearly-out': { word: 'Nearly used up', bar: 'bg-bad' },
}

export function formatCount(value: number): string {
  return Math.round(value).toLocaleString('en-US')
}

/** Requests a second: one decimal below 10, so a quiet object does not read as 0. */
export function formatRate(perSecond: number): string {
  if (perSecond <= 0) return '0'
  if (perSecond >= 10) return formatCount(perSecond)
  return String(Math.round(perSecond * 10) / 10)
}

/**
 * "52%", or "under 1%" for any use the server's one-decimal share rounds
 * down to 0, so a little use never reads as none.
 */
export function formatPercent(
  percent: number,
  anyUse: boolean = percent > 0,
): string {
  if (!anyUse) return '0%'
  if (percent < 1) return 'under 1%'
  return `${Math.round(percent)}%`
}

/** "Community library: 12 of 1,000 requests a second (1%)" */
export function gaugeSentence(
  object: Pick<LoadObject, 'label' | 'perSecondNow' | 'percentOfSoftLimit'>,
  softLimitPerSecond: number,
): string {
  return `${object.label}: ${formatRate(object.perSecondNow)} of ${formatCount(softLimitPerSecond)} requests a second (${formatPercent(object.percentOfSoftLimit, object.perSecondNow > 0)})`
}

/** "12,345 of 100,000 (12%)" */
export function freePlanLine(
  item: Pick<FreePlanItem, 'used' | 'cap' | 'percent'>,
): string {
  return `${formatCount(item.used)} of ${formatCount(item.cap)} (${formatPercent(item.percent, item.used > 0)})`
}

/** Bar width for a share, never wider than the bar and never invisible once above zero. */
export function barWidthPercent(percent: number): number {
  if (percent <= 0) return 0
  return Math.min(100, Math.max(2, percent))
}

export interface DayPeak {
  readonly dayStartMs: number
  readonly peakPerSecond: number
  readonly requests: number
}

/** The busiest second of each UTC day, for today and the six days before it, oldest first. */
export function dailyPeaks(
  hours: readonly LoadHour[],
  nowMs: number,
  days = 7,
): DayPeak[] {
  const today = Math.floor(nowMs / DAY_MS) * DAY_MS
  const peaks = Array.from({ length: days }, (_, index) => ({
    dayStartMs: today - (days - 1 - index) * DAY_MS,
    peakPerSecond: 0,
    requests: 0,
  }))
  for (const hour of hours) {
    const dayStartMs = Math.floor(hour.hourStartMs / DAY_MS) * DAY_MS
    const day = peaks[days - 1 - (today - dayStartMs) / DAY_MS]
    if (day === undefined) continue
    day.peakPerSecond = Math.max(day.peakPerSecond, hour.peakPerSecond)
    day.requests += hour.requests
  }
  return peaks
}

export function shortWeekday(dayStartMs: number): string {
  return new Date(dayStartMs).toLocaleDateString('en-US', {
    weekday: 'short',
    timeZone: 'UTC',
  })
}

/** "in 5 h", "in under an hour" */
export function untilReset(resetsAtMs: number, nowMs: number): string {
  const hours = (resetsAtMs - nowMs) / HOUR_MS
  if (hours < 1) return 'in under an hour'
  return `in ${Math.round(hours)} h`
}

export type AutoRefresh = 'refresh' | 'hidden' | 'paused'

/** Whether the page should ask the server again now. */
export function autoRefreshState(input: {
  readonly visible: boolean
  readonly startedAtMs: number
  readonly nowMs: number
}): AutoRefresh {
  if (input.nowMs - input.startedAtMs >= AUTO_REFRESH_FOR_MS) return 'paused'
  return input.visible ? 'refresh' : 'hidden'
}

export const ALERT_SERVICE_NAMES: Readonly<Record<string, string>> = {
  ntfy: 'ntfy',
  discord: 'Discord',
  slack: 'Slack',
  other: 'your webhook',
}

export const ALERT_SECRET_COMMAND =
  'pnpm --filter @drawing-games/realtime exec wrangler secret put ALERT_WEBHOOK_URL'

/** A topic name long and random enough that nobody guesses it: anyone who knows it can read the alerts. */
export function suggestedTopic(randomPart: string): string {
  return `dd-alerts-${randomPart}`
}
