import { describe, expect, it } from 'vitest'

import {
  levelForRate,
  parseLoadReport,
  parseTestAlertResult,
  type LoadReport,
} from './report'
import { serverAnswer } from './test-report'

const HOUR_MS = 60 * 60 * 1000

describe('parseLoadReport', () => {
  it('reads the report the server sends', () => {
    const report = parseLoadReport(serverAnswer()) as LoadReport
    expect(report).not.toBeNull()
    expect(report.objects[0]).toMatchObject({
      name: 'library',
      perSecondNow: 12.3,
      level: 'calm',
    })
    expect(report.objects[0]?.recentHours).toHaveLength(1)
    expect(report.freePlan?.items[0]).toMatchObject({
      name: 'rowsWritten',
      level: 'half',
    })
    expect(report.alerts).toEqual({ configured: false, service: null })
    expect(report.thresholds.softLimitPerSecond).toBe(1000)
    expect(report.thresholds.levels.map((start) => start.level)).toEqual([
      'watch',
      'heads-up',
      'wake-up',
      'critical',
    ])
  })

  it('accepts a missing free plan section and an object that did not answer', () => {
    const answer = serverAnswer()
    answer.freePlan = null
    const objects = answer.objects as Record<string, unknown>[]
    objects.push({
      ...objects[0],
      name: 'usage-meter',
      label: 'Usage meter',
      available: false,
      recentHours: [],
    })
    const report = parseLoadReport(answer)
    expect(report?.freePlan).toBeNull()
    expect(report?.objects[1]?.available).toBe(false)
  })

  it('refuses anything that is not a whole report', () => {
    const broken: Array<(answer: Record<string, unknown>) => void> = [
      (answer) => delete answer.objects,
      (answer) => {
        ;(answer.objects as Record<string, unknown>[])[0]!.level = 'panic'
      },
      (answer) => {
        ;(answer.objects as Record<string, unknown>[])[0]!.perSecondNow = -1
      },
      (answer) => {
        ;(
          (answer.objects as Record<string, unknown>[])[0]!
            .recentHours as unknown[]
        ).push({ hourStartMs: HOUR_MS })
      },
      (answer) => {
        answer.freePlan = { day: '2026-12-05', plan: 'gold', items: [] }
      },
      (answer) => {
        answer.alerts = {}
      },
      (answer) => {
        answer.thresholds = { softLimitPerSecond: 0, averageSeconds: 10 }
      },
    ]
    for (const breakIt of broken) {
      const answer = serverAnswer()
      breakIt(answer)
      expect(parseLoadReport(answer)).toBeNull()
    }
    expect(parseLoadReport(null)).toBeNull()
    expect(parseLoadReport('report')).toBeNull()
  })
})

describe('levelForRate', () => {
  it('finds the level from the starts the server sent', () => {
    const { levels } = (parseLoadReport(serverAnswer()) as LoadReport)
      .thresholds
    expect(
      [0, 99, 100, 250, 499, 500, 800, 2000].map((rate) =>
        levelForRate(rate, levels),
      ),
    ).toEqual([
      'calm',
      'calm',
      'watch',
      'heads-up',
      'heads-up',
      'wake-up',
      'critical',
      'critical',
    ])
  })
})

describe('parseTestAlertResult', () => {
  it('reads whether the webhook answered', () => {
    expect(
      parseTestAlertResult({
        configured: true,
        service: 'ntfy',
        delivered: true,
      }),
    ).toEqual({ configured: true, service: 'ntfy', delivered: true })
    expect(parseTestAlertResult({ configured: true })).toBeNull()
  })
})
