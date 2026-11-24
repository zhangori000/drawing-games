import { describe, expect, it } from 'vitest'

import { SURRENDER_RULES } from './room/constants'
import { getSurrenderEligibility, SURRENDER_PHASES } from './state-machine'

describe('surrender eligibility', () => {
  const surrender = SURRENDER_RULES

  it('lets either team forfeit in every match phase from the first round', () => {
    for (const phase of SURRENDER_PHASES) {
      for (const scores of [
        { A: 0, B: 200 },
        { A: 250, B: 100 },
        { A: 0, B: 0 },
      ]) {
        for (const team of ['A', 'B'] as const) {
          expect(
            getSurrenderEligibility({
              team,
              scores,
              completedRounds: 0,
              phase,
              settings: surrender,
            }).eligible,
          ).toBe(true)
        }
      }
    }
  })

  it('explains why surrender is not available', () => {
    for (const phase of ['lobby', 'stats'] as const) {
      expect(
        getSurrenderEligibility({
          team: 'A',
          scores: { A: 100, B: 500 },
          completedRounds: 3,
          phase,
          settings: surrender,
        }),
      ).toEqual({ eligible: false, deficit: 400, reason: 'phase-not-active' })
    }
    expect(
      getSurrenderEligibility({
        team: 'A',
        scores: { A: 100, B: 500 },
        completedRounds: 3,
        phase: 'drawing',
        settings: { ...surrender, enabled: false },
      }),
    ).toEqual({ eligible: false, deficit: 400, reason: 'disabled' })
  })

  it('still applies a configured round minimum and deficit', () => {
    const strict = {
      enabled: true,
      minimumCompletedRounds: 3,
      minimumPointDeficit: 100,
    }
    expect(
      getSurrenderEligibility({
        team: 'A',
        scores: { A: 100, B: 500 },
        completedRounds: 1,
        phase: 'round-results',
        settings: strict,
      }),
    ).toEqual({ eligible: false, deficit: 400, reason: 'too-early' })
    expect(
      getSurrenderEligibility({
        team: 'A',
        scores: { A: 200, B: 250 },
        completedRounds: 3,
        phase: 'round-results',
        settings: strict,
      }),
    ).toEqual({
      eligible: false,
      deficit: 50,
      reason: 'deficit-too-small',
    })
    expect(
      getSurrenderEligibility({
        team: 'A',
        scores: { A: 300, B: 200 },
        completedRounds: 3,
        phase: 'round-results',
        settings: strict,
      }),
    ).toEqual({ eligible: false, deficit: 0, reason: 'not-trailing' })
    expect(
      getSurrenderEligibility({
        team: 'B',
        scores: { A: 250, B: 100 },
        completedRounds: 3,
        phase: 'round-results',
        settings: strict,
      }),
    ).toEqual({ eligible: true, deficit: 150 })
  })
})
