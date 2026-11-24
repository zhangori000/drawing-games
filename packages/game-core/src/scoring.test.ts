import { describe, expect, it } from 'vitest'

import {
  calculateShutdownBounty,
  getGuessScoreBreakdown,
  updateWinStreak,
  type GuessScoreInput,
} from './scoring'

function totalPoints(input: GuessScoreInput): number {
  return getGuessScoreBreakdown(input).total
}

describe('guess scoring', () => {
  it.each([
    { secondsRemaining: 90, expected: 1000 },
    { secondsRemaining: 60, expected: 500 },
    { secondsRemaining: 45, expected: 354 },
    { secondsRemaining: 30, expected: 250 },
    { secondsRemaining: 0, expected: 125 },
  ])(
    'awards $expected easy points with $secondsRemaining seconds left',
    ({ secondsRemaining, expected }) => {
      expect(
        totalPoints({
          secondsRemaining,
          roundSeconds: 90,
          difficulty: 'easy',
        }),
      ).toBe(expected)
    },
  )

  it('rounds the speed points, then the share the multiplier adds', () => {
    expect(
      getGuessScoreBreakdown({
        secondsRemaining: 44,
        roundSeconds: 90,
        difficulty: 'medium',
      }),
    ).toEqual({
      secondsRemaining: 44,
      roundSeconds: 90,
      speedScore: 345,
      difficultyBonus: 86,
      hintCost: 0,
      total: 431,
    })
  })

  it.each([
    { difficulty: 'easy' as const, expected: 354 },
    { difficulty: 'medium' as const, expected: 443 },
    { difficulty: 'hard' as const, expected: 531 },
  ])(
    'multiplies speed points for a $difficulty word',
    ({ difficulty, expected }) => {
      expect(
        totalPoints({
          secondsRemaining: 45,
          roundSeconds: 90,
          difficulty,
        }),
      ).toBe(expected)
    },
  )

  it('deducts the hint cost it is given, and nothing without one', () => {
    const solve = {
      secondsRemaining: 45,
      roundSeconds: 90,
      difficulty: 'hard',
    } as const
    expect(getGuessScoreBreakdown(solve)).toMatchObject({
      hintCost: 0,
      total: 531,
    })
    expect(getGuessScoreBreakdown({ ...solve, hintCost: 100 })).toMatchObject({
      hintCost: 100,
      total: 431,
    })
    expect(getGuessScoreBreakdown({ ...solve, hintCost: 250 })).toMatchObject({
      hintCost: 250,
      total: 281,
    })
  })

  it('never scores below zero when the hint costs more than the solve', () => {
    expect(
      getGuessScoreBreakdown({
        secondsRemaining: 0,
        roundSeconds: 90,
        difficulty: 'easy',
        hintCost: 500,
      }),
    ).toMatchObject({ speedScore: 125, hintCost: 500, total: 0 })
  })

  it('never lets a slow hard solve beat a fast easy one', () => {
    const score = (secondsRemaining: number, difficulty: 'easy' | 'hard') =>
      totalPoints({ secondsRemaining, roundSeconds: 90, difficulty })
    expect(score(0, 'hard')).toBe(188)
    expect(score(60, 'easy')).toBe(500)
    expect(score(90, 'hard')).toBe(1500)
  })

  it('counts every fraction of a second, most of all early in the round', () => {
    const at = (secondsRemaining: number, roundSeconds: number) =>
      getGuessScoreBreakdown({
        secondsRemaining,
        roundSeconds,
        difficulty: 'easy',
      }).speedScore
    expect(at(14.99, 15)).toBe(999)
    expect(at(14.5, 15)).toBeLessThan(at(14.75, 15))
    expect(at(90, 90) - at(89.5, 90)).toBeGreaterThan(at(1, 90) - at(0.5, 90))
  })

  it('clamps time above and below the authoritative round bounds', () => {
    expect(
      totalPoints({
        secondsRemaining: 500,
        roundSeconds: 90,
        difficulty: 'easy',
      }),
    ).toBe(1000)
    expect(
      totalPoints({
        secondsRemaining: -5,
        roundSeconds: 90,
        difficulty: 'easy',
      }),
    ).toBe(125)
  })

  it('normalizes non-finite and non-positive clock inputs safely', () => {
    expect(
      getGuessScoreBreakdown({
        secondsRemaining: Number.POSITIVE_INFINITY,
        roundSeconds: 0,
        difficulty: 'easy',
      }),
    ).toMatchObject({ secondsRemaining: 1, roundSeconds: 1, total: 1000 })
    expect(
      totalPoints({
        secondsRemaining: Number.NaN,
        roundSeconds: Number.NaN,
        difficulty: 'easy',
      }),
    ).toBe(125)
  })
})

describe('shutdown bounty', () => {
  it.each([
    { wins: 1, expected: 0 },
    { wins: 2, expected: 100 },
    { wins: 3, expected: 200 },
    { wins: 4, expected: 300 },
    { wins: 9, expected: 300 },
  ])(
    'returns $expected after an opponent streak of $wins',
    ({ wins, expected }) => {
      expect(
        calculateShutdownBounty({
          roundWinner: 'A',
          scoresBeforeRound: { A: 100, B: 300 },
          activeStreakBeforeRound: { team: 'B', wins },
        }),
      ).toBe(expected)
    },
  )

  it('does not award a tied or leading team', () => {
    expect(
      calculateShutdownBounty({
        roundWinner: 'A',
        scoresBeforeRound: { A: 300, B: 300 },
        activeStreakBeforeRound: { team: 'B', wins: 4 },
      }),
    ).toBe(0)
    expect(
      calculateShutdownBounty({
        roundWinner: 'A',
        scoresBeforeRound: { A: 301, B: 300 },
        activeStreakBeforeRound: { team: 'B', wins: 4 },
      }),
    ).toBe(0)
  })

  it("only awards a team that actually breaks the opponent's active streak", () => {
    expect(
      calculateShutdownBounty({
        roundWinner: 'A',
        scoresBeforeRound: { A: 100, B: 300 },
        activeStreakBeforeRound: { team: 'A', wins: 4 },
      }),
    ).toBe(0)
    expect(
      calculateShutdownBounty({
        roundWinner: 'A',
        scoresBeforeRound: { A: 100, B: 300 },
        activeStreakBeforeRound: null,
      }),
    ).toBe(0)
  })

  it('updates consecutive wins deterministically', () => {
    expect(updateWinStreak(null, 'A')).toEqual({ team: 'A', wins: 1 })
    expect(updateWinStreak({ team: 'A', wins: 2 }, 'A')).toEqual({
      team: 'A',
      wins: 3,
    })
    expect(updateWinStreak({ team: 'A', wins: 3 }, 'B')).toEqual({
      team: 'B',
      wins: 1,
    })
    expect(updateWinStreak({ team: 'B', wins: 4 }, null)).toBeNull()
  })
})
