import { describe, expect, it } from 'vitest'

import {
  AUTO_REFRESH_FOR_MS,
  REFRESH_EVERY_MS,
  autoRefreshState,
  barWidthPercent,
  dailyPeaks,
  formatPercent,
  formatRate,
  freePlanLine,
  gaugeSentence,
  shortWeekday,
  suggestedTopic,
  untilReset,
} from './format'

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

describe('the gauge sentence', () => {
  it('reads like the owner asked for', () => {
    expect(
      gaugeSentence(
        {
          label: 'Community library',
          perSecondNow: 12.3,
          percentOfSoftLimit: 1.2,
        },
        1000,
      ),
    ).toBe('Community library: 12 of 1,000 requests a second (1%)')
  })

  it('keeps small rates and shares readable', () => {
    expect(formatRate(0)).toBe('0')
    expect(formatRate(0.24)).toBe('0.2')
    expect(formatRate(9.96)).toBe('10')
    expect(formatRate(523.4)).toBe('523')
    expect(formatRate(1234)).toBe('1,234')
    expect(formatPercent(0)).toBe('0%')
    expect(formatPercent(0.3)).toBe('under 1%')
    expect(formatPercent(52.3)).toBe('52%')
    expect(formatPercent(0, true)).toBe('under 1%')
    expect(
      gaugeSentence(
        { label: 'Idea board', perSecondNow: 0.3, percentOfSoftLimit: 0 },
        1000,
      ),
    ).toBe('Idea board: 0.3 of 1,000 requests a second (under 1%)')
    expect(
      gaugeSentence(
        { label: 'Idea board', perSecondNow: 0, percentOfSoftLimit: 0 },
        1000,
      ),
    ).toBe('Idea board: 0 of 1,000 requests a second (0%)')
  })

  it('writes free plan use against its cap', () => {
    expect(freePlanLine({ used: 61234, cap: 100000, percent: 61.2 })).toBe(
      '61,234 of 100,000 (61%)',
    )
    // The server rounds 22 of 100,000 to 0.0%; some use must not read as none.
    expect(freePlanLine({ used: 22, cap: 100000, percent: 0 })).toBe(
      '22 of 100,000 (under 1%)',
    )
    expect(freePlanLine({ used: 0, cap: 100000, percent: 0 })).toBe(
      '0 of 100,000 (0%)',
    )
  })

  it('keeps bars visible above zero and inside their track', () => {
    expect(barWidthPercent(0)).toBe(0)
    expect(barWidthPercent(0.4)).toBe(2)
    expect(barWidthPercent(52)).toBe(52)
    expect(barWidthPercent(140)).toBe(100)
  })
})

describe('dailyPeaks', () => {
  it('takes the busiest second of each UTC day, today and the six days before', () => {
    const nowMs = Date.UTC(2026, 11, 5, 12)
    const today = Date.UTC(2026, 11, 5)
    const peaks = dailyPeaks(
      [
        { hourStartMs: today - 7 * DAY_MS, peakPerSecond: 99, requests: 1 },
        { hourStartMs: today - 6 * DAY_MS, peakPerSecond: 3, requests: 30 },
        {
          hourStartMs: today - DAY_MS + 5 * HOUR_MS,
          peakPerSecond: 8,
          requests: 10,
        },
        {
          hourStartMs: today - DAY_MS + 6 * HOUR_MS,
          peakPerSecond: 5,
          requests: 20,
        },
        { hourStartMs: today + 11 * HOUR_MS, peakPerSecond: 12, requests: 7 },
      ],
      nowMs,
    )
    expect(peaks.map((day) => day.dayStartMs)).toEqual(
      Array.from({ length: 7 }, (_, index) => today - (6 - index) * DAY_MS),
    )
    expect(peaks.map((day) => day.peakPerSecond)).toEqual([
      3, 0, 0, 0, 0, 8, 12,
    ])
    expect(peaks[5]?.requests).toBe(30)
    expect(shortWeekday(today)).toBe('Sat')
  })
})

describe('auto refresh', () => {
  it('refreshes every 10 seconds while visible, and pauses after 30 minutes', () => {
    expect(REFRESH_EVERY_MS).toBe(10_000)
    expect(
      autoRefreshState({ visible: true, startedAtMs: 0, nowMs: 60_000 }),
    ).toBe('refresh')
    expect(
      autoRefreshState({ visible: false, startedAtMs: 0, nowMs: 60_000 }),
    ).toBe('hidden')
    expect(
      autoRefreshState({
        visible: true,
        startedAtMs: 0,
        nowMs: AUTO_REFRESH_FOR_MS,
      }),
    ).toBe('paused')
  })
})

describe('reset and setup text', () => {
  it('says how long until the caps reset', () => {
    const nowMs = Date.UTC(2026, 11, 5, 19)
    expect(untilReset(Date.UTC(2026, 11, 6), nowMs)).toBe('in 5 h')
    expect(untilReset(nowMs + 20 * 60 * 1000, nowMs)).toBe('in under an hour')
  })

  it('suggests an ntfy topic with a recognisable start', () => {
    expect(suggestedTopic('k3J9x_2mQ8vT1aZb')).toBe(
      'dd-alerts-k3J9x_2mQ8vT1aZb',
    )
  })
})
