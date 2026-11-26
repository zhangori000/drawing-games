import type { DrawingAction } from '@drawing-games/drawing-model'
import { describe, expect, it } from 'vitest'

import type { TeamId } from '../types'
import {
  changedOnlyIn,
  forgetUnfinishedStrokes,
  INK_FIELDS,
  LIVE_INK_FIELDS,
} from './ink-changes'
import { RoomDriver, startHumanRoom } from './test-driver'
import type { MatchState, RoomState, TeamRoundState } from './types'

function openStroke(id: string): DrawingAction[] {
  return [
    {
      type: 'stroke.begin',
      strokeId: id,
      point: { x: 0.1, y: 0.1 },
      style: { color: '#112233', width: 0.01, opacity: 1 },
    },
    {
      type: 'stroke.append',
      strokeId: id,
      startPointIndex: 1,
      points: [{ x: 0.2, y: 0.2 }],
    },
  ]
}

function endStroke(id: string): DrawingAction[] {
  return [{ type: 'stroke.end', strokeId: id, pointCount: 2 }]
}

function drawingRoom(): RoomDriver {
  const driver = startHumanRoom()
  driver.pickWords()
  expect(driver.state.phase).toBe('drawing')
  return driver
}

function showdownRoom(): RoomDriver {
  const driver = startHumanRoom({ settings: { rounds: 4 } })
  for (let round = 0; round < 4; round += 1) {
    driver.pickWords()
    driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    driver.advanceTo(driver.state.phaseDeadlineAtMs!)
  }
  expect(driver.state.phase).toBe('showdown')
  return driver
}

function drawerOf(driver: RoomDriver, team: TeamId): string {
  return driver.state.phase === 'showdown'
    ? driver.state.match!.showdown!.teams[team].drawerId!
    : driver.drawer(team)
}

function draw(driver: RoomDriver, team: TeamId, ops: DrawingAction[]): void {
  driver.ok({ type: 'drawing.ops', actorId: drawerOf(driver, team), ops })
}

function withMatch(state: RoomState, patch: Partial<MatchState>): RoomState {
  return { ...state, match: { ...state.match!, ...patch } }
}

function withRoundTeam(
  state: RoomState,
  team: TeamId,
  patch: Partial<TeamRoundState>,
): RoomState {
  const round = state.match!.round!
  return withMatch(state, {
    round: {
      ...round,
      teams: { ...round.teams, [team]: { ...round.teams[team], ...patch } },
    },
  })
}

describe('changedOnlyIn', () => {
  it('is true for the same state and for a copy with the same fields', () => {
    const state = drawingRoom().state
    expect(changedOnlyIn(state, state, LIVE_INK_FIELDS)).toBe(true)
    expect(changedOnlyIn(state, { ...state }, LIVE_INK_FIELDS)).toBe(true)
    expect(
      changedOnlyIn(state, withRoundTeam(state, 'A', {}), LIVE_INK_FIELDS),
    ).toBe(true)
  })

  it('is true when only live ink moved in a round', () => {
    const driver = drawingRoom()
    const before = driver.state
    driver.now += 1_000
    draw(driver, 'A', openStroke('s1'))
    const after = driver.state
    expect(after).not.toBe(before)
    expect(after.match!.round!.teams.A).toMatchObject({
      strokeCount: 0,
      inkLength: 0.1414,
      inkTail: { strokeId: 's1', pointCount: 2 },
      firstStrokeAtMs: driver.now,
    })
    expect(changedOnlyIn(before, after, LIVE_INK_FIELDS)).toBe(true)
    expect(changedOnlyIn(before, after, INK_FIELDS)).toBe(true)
  })

  it('is true when only live ink moved in the showdown', () => {
    const driver = showdownRoom()
    const before = driver.state
    driver.now += 1_000
    draw(driver, 'A', openStroke('card'))
    const after = driver.state
    expect(after.match!.showdown!.teams.A).toMatchObject({
      strokeCount: 0,
      inkTail: { strokeId: 'card', pointCount: 2 },
    })
    expect(changedOnlyIn(before, after, LIVE_INK_FIELDS)).toBe(true)
    expect(changedOnlyIn(before, after, INK_FIELDS)).toBe(true)
  })

  it('counts a finished stroke as ink but not as live ink', () => {
    const driver = drawingRoom()
    draw(driver, 'A', openStroke('s1'))
    const before = driver.state
    draw(driver, 'A', endStroke('s1'))
    const after = driver.state
    expect(after.match!.round!.teams.A.strokeCount).toBe(1)
    expect(changedOnlyIn(before, after, LIVE_INK_FIELDS)).toBe(false)
    expect(changedOnlyIn(before, after, INK_FIELDS)).toBe(true)
  })

  it('is false for any change outside the ink fields', () => {
    const driver = drawingRoom()
    const before = driver.state
    draw(driver, 'A', openStroke('s1'))
    const inked = driver.state

    driver.now += 1_000
    driver.ok({
      type: 'guess.submit',
      actorId: driver.guesser('B'),
      text: 'surely not it',
    })
    const guessed = driver.state
    const teamBGuesses = guessed.match!.round!.teams.B.guesses
    expect(teamBGuesses).toHaveLength(1)
    expect(changedOnlyIn(inked, guessed, INK_FIELDS)).toBe(false)

    const changes: Record<string, RoomState> = {
      'a guess': guessed,
      seq: { ...inked, seq: inked.seq + 1 },
      phase: { ...inked, phase: 'round-results' },
      rngState: { ...inked, rngState: inked.rngState + 1 },
      "the other team's guesses": withRoundTeam(inked, 'B', {
        guesses: teamBGuesses,
      }),
      'a new guesses list': withRoundTeam(inked, 'A', { guesses: [] }),
      'match stats': withMatch(inked, { stats: { ...inked.match!.stats } }),
      'the round on one side': withMatch(inked, { round: null }),
      'the showdown on one side': withMatch(inked, {
        showdown: showdownRoom().state.match!.showdown,
      }),
      'the match on one side': { ...inked, match: null },
    }
    for (const [change, after] of Object.entries(changes)) {
      expect([change, changedOnlyIn(before, after, INK_FIELDS)]).toEqual([
        change,
        false,
      ])
      expect([change, changedOnlyIn(after, before, INK_FIELDS)]).toEqual([
        change,
        false,
      ])
    }
  })

  it('is false between two states without a match', () => {
    const driver = new RoomDriver()
    driver.join('ana', 'Ana')
    const lobby = driver.state
    expect(changedOnlyIn(lobby, lobby, INK_FIELDS)).toBe(true)
    expect(changedOnlyIn(lobby, { ...lobby }, INK_FIELDS)).toBe(false)
  })
})

describe('forgetUnfinishedStrokes', () => {
  it('drops the open stroke of every round team and keeps the rest', () => {
    const driver = drawingRoom()
    draw(driver, 'A', openStroke('a1'))
    draw(driver, 'B', openStroke('b1'))
    const open = driver.state
    const forgotten = forgetUnfinishedStrokes(open)
    for (const team of ['A', 'B'] as const) {
      const { inkTail, ...rest } = open.match!.round!.teams[team]
      expect(inkTail).toBeDefined()
      expect(forgotten.match!.round!.teams[team]).toEqual(rest)
      expect('inkTail' in forgotten.match!.round!.teams[team]).toBe(false)
    }
    expect(changedOnlyIn(open, forgotten, LIVE_INK_FIELDS)).toBe(true)
    expect(forgotten.match!.round!.teams.A.inkLength).toBe(0.1414)
  })

  it('drops open strokes in the round and the showdown together', () => {
    const roundDriver = drawingRoom()
    draw(roundDriver, 'B', openStroke('b1'))
    const openRound = roundDriver.state.match!.round!
    const driver = showdownRoom()
    draw(driver, 'A', openStroke('card'))
    const open = withMatch(driver.state, { round: openRound })
    const forgotten = forgetUnfinishedStrokes(open)
    const round = forgotten.match!.round!
    const showdown = forgotten.match!.showdown!
    expect(round.teams.A).toBe(openRound.teams.A)
    expect(round.teams.B.inkTail).toBeUndefined()
    expect(showdown.teams.A.inkTail).toBeUndefined()
    expect(showdown.teams.B).toBe(open.match!.showdown!.teams.B)
    expect(changedOnlyIn(open, forgotten, LIVE_INK_FIELDS)).toBe(true)
  })

  it('returns the same state when no stroke is open', () => {
    const lobby = new RoomDriver()
    lobby.join('ana', 'Ana')
    expect(forgetUnfinishedStrokes(lobby.state)).toBe(lobby.state)

    const driver = drawingRoom()
    expect(forgetUnfinishedStrokes(driver.state)).toBe(driver.state)
    draw(driver, 'A', [...openStroke('s1'), ...endStroke('s1')])
    expect(forgetUnfinishedStrokes(driver.state)).toBe(driver.state)

    const showdown = showdownRoom()
    expect(forgetUnfinishedStrokes(showdown.state)).toBe(showdown.state)
  })
})
