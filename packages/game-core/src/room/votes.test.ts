import type { DrawingAction } from '@drawing-games/drawing-model'
import { describe, expect, it } from 'vitest'

import { RECONNECT_GRACE_MS, SURRENDER_VOTE_WINDOW_MS } from './constants'
import { getNextWakeAtMs } from './engine'
import { RoomDriver, startHumanRoom } from './test-driver'

function hintRoom(seed = 21): {
  driver: RoomDriver
  drawer: string
  guessers: string[]
} {
  const driver = new RoomDriver({ seed })
  for (const id of ['h', 'g1', 'g2', 'g3', 'g4']) {
    driver.join(id, id.toUpperCase(), { team: 'A' })
  }
  driver.join('x1', 'X1', { team: 'B' })
  driver.join('x2', 'X2', { team: 'B' })
  driver.readyAll()
  driver.ok({ type: 'match.start', actorId: 'h' })
  driver.pickWords()
  expect(driver.state.phase).toBe('drawing')
  const drawer = driver.drawer('A')
  const guessers = driver.state.members
    .filter((member) => member.team === 'A' && member.id !== drawer)
    .map((member) => member.id)
  expect(guessers).toHaveLength(4)
  driver.advanceBy(31_000)
  return { driver, drawer, guessers }
}

function voteYes(driver: RoomDriver, ids: readonly string[]): void {
  for (const id of ids) {
    driver.ok({ type: 'hint.vote', actorId: id, approve: true })
  }
}

describe('length hint vote after the electorate shrinks', () => {
  it('reveals at once when a non-voter leaves', () => {
    const { driver, guessers } = hintRoom()
    const [yes1, yes2, quiet1] = guessers as [string, string, string, string]
    voteYes(driver, [yes1, yes2])
    expect(driver.teamRound('A').hint.revealed).toBe(false)
    expect(driver.view(yes1).round?.mine?.hint).toMatchObject({
      votesFor: 2,
      votesNeeded: 3,
    })

    driver.now += 1_000
    driver.ok({ type: 'member.leave', memberId: quiet1 })

    const hint = driver.teamRound('A').hint
    expect(hint).toMatchObject({ revealed: true, revealedAtMs: driver.now })
    const mine = driver.view(yes1).round?.mine
    expect(mine?.hint).toMatchObject({ revealed: true, canVote: false })
    expect(mine?.pattern).toMatch(/^[_ '\-]+$/)
    expect(driver.view('x1').round?.mine?.pattern).toBeNull()
  })

  it('reveals when a non-voter grace runs out, not before', () => {
    const { driver, guessers } = hintRoom()
    const [yes1, yes2, quiet1, quiet2] = guessers as [
      string,
      string,
      string,
      string,
    ]
    voteYes(driver, [yes1, yes2])
    driver.ok({ type: 'member.presence', memberId: quiet1, connected: false })
    const dropAt = driver.now
    driver.now += 2_000
    driver.ok({ type: 'member.presence', memberId: quiet2, connected: false })
    const lastDropAt = driver.now

    const firstExpiry = dropAt + RECONNECT_GRACE_MS + 1
    expect(getNextWakeAtMs(driver.state)).toBe(firstExpiry)
    driver.advanceTo(firstExpiry - 1)
    expect(driver.teamRound('A').hint.revealed).toBe(false)
    expect(driver.view(yes1).round?.mine?.hint.votesNeeded).toBe(3)

    driver.advanceTo(lastDropAt + 60_000)
    expect(driver.teamRound('A').hint).toMatchObject({
      revealed: true,
      revealedAtMs: firstExpiry,
    })
  })

  it('keeps the vote open for a teammate back within grace', () => {
    const { driver, guessers } = hintRoom()
    const [yes1, yes2, quiet1] = guessers as [string, string, string, string]
    voteYes(driver, [yes1, yes2])
    driver.ok({ type: 'member.presence', memberId: quiet1, connected: false })
    driver.now += RECONNECT_GRACE_MS
    driver.ok({ type: 'member.presence', memberId: quiet1, connected: true })
    expect(getNextWakeAtMs(driver.state)).toBe(driver.state.phaseDeadlineAtMs)
    driver.advanceBy(5_000)
    expect(driver.teamRound('A').hint.revealed).toBe(false)
    expect(driver.view(yes1).round?.mine?.hint).toMatchObject({
      votesFor: 2,
      votesNeeded: 3,
    })
  })

  it('does not count yes votes from teammates who dropped past grace', () => {
    const { driver, guessers } = hintRoom()
    const [yes1, yes2] = guessers as [string, string, string, string]
    voteYes(driver, [yes1, yes2])
    driver.ok({ type: 'member.presence', memberId: yes2, connected: false })
    driver.advanceBy(RECONNECT_GRACE_MS + 5_000)
    expect(driver.teamRound('A').hint.revealed).toBe(false)
    expect(driver.view(yes1).round?.mine?.hint).toMatchObject({
      votesFor: 1,
      votesNeeded: 2,
    })
  })

  it('reveals when a drawer takeover leaves a majority', () => {
    const { driver, drawer, guessers } = hintRoom()
    const order = driver.state.members
      .filter((member) => member.team === 'A')
      .map((member) => member.id)
    const next = order[(order.indexOf(drawer) + 1) % order.length]!
    const voters = guessers.filter((id) => id !== next).slice(0, 2)
    voteYes(driver, voters)
    expect(driver.teamRound('A').hint.revealed).toBe(false)

    driver.ok({ type: 'member.presence', memberId: drawer, connected: false })
    const takeoverAt = driver.now + RECONNECT_GRACE_MS
    driver.advanceTo(takeoverAt + 5_000)
    expect(driver.drawer('A')).toBe(next)
    expect(driver.teamRound('A').hint).toMatchObject({
      revealed: true,
      revealedAtMs: takeoverAt,
    })
  })

  it('never reveals on no votes or after the team solved', () => {
    const { driver, guessers } = hintRoom()
    const [yes1, no1, quiet1, quiet2] = guessers as [
      string,
      string,
      string,
      string,
    ]
    driver.ok({ type: 'hint.vote', actorId: no1, approve: false })
    driver.ok({ type: 'member.leave', memberId: quiet1 })
    driver.ok({ type: 'member.leave', memberId: quiet2 })
    expect(driver.teamRound('A').hint.revealed).toBe(false)

    driver.ok({ type: 'hint.vote', actorId: yes1, approve: true })
    expect(driver.teamRound('A').hint.revealed).toBe(false)
    driver.solve('A', yes1)
    driver.ok({ type: 'member.presence', memberId: no1, connected: false })
    driver.advanceBy(RECONNECT_GRACE_MS + 1_000)
    expect(driver.teamRound('A').hint.revealed).toBe(false)
  })
})

function surrenderRoom(): RoomDriver {
  const driver = new RoomDriver({ seed: 22 })
  for (const id of ['h', 'g1', 'g2', 'g3']) {
    driver.join(id, id.toUpperCase(), { team: 'A' })
  }
  driver.join('x1', 'X1', { team: 'B' })
  driver.join('x2', 'X2', { team: 'B' })
  driver.settings('h', { roundResultsSeconds: 20, showdown: false })
  driver.readyAll()
  driver.ok({ type: 'match.start', actorId: 'h' })
  for (let round = 0; round < 3; round += 1) {
    if (round > 0) driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    driver.pickWords('hard')
    driver.solve('B')
    driver.advanceTo(driver.state.phaseDeadlineAtMs!)
  }
  expect(driver.state.phase).toBe('round-results')
  expect(driver.view('g1').surrender).toMatchObject({
    eligible: true,
    votesNeeded: 3,
  })
  return driver
}

describe('surrender vote after the electorate shrinks', () => {
  it('ends the match when a non-voter drops past grace', () => {
    const driver = surrenderRoom()
    const scores = driver.state.match!.scores
    driver.ok({ type: 'surrender.vote', actorId: 'g1', approve: true })
    driver.ok({ type: 'surrender.vote', actorId: 'g2', approve: true })
    driver.ok({ type: 'member.presence', memberId: 'g3', connected: false })
    const expiry = driver.now + RECONNECT_GRACE_MS + 1
    expect(getNextWakeAtMs(driver.state)).toBe(expiry)
    driver.advanceTo(expiry - 1)
    expect(driver.state.phase).toBe('round-results')

    driver.advanceBy(10_000)
    expect(driver.state.phase).toBe('stats')
    expect(driver.state.match).toMatchObject({
      endedReason: 'surrender',
      winner: 'B',
      endedAtMs: expiry,
      scores,
    })
  })

  it('ends the match at once when a non-voter leaves', () => {
    const driver = surrenderRoom()
    driver.ok({ type: 'surrender.vote', actorId: 'g1', approve: true })
    driver.ok({ type: 'surrender.vote', actorId: 'g2', approve: true })
    expect(driver.state.phase).toBe('round-results')
    driver.now += 500
    driver.ok({ type: 'member.leave', memberId: 'g3' })
    expect(driver.state.phase).toBe('stats')
    expect(driver.state.match).toMatchObject({
      endedReason: 'surrender',
      winner: 'B',
      endedAtMs: driver.now,
    })
  })

  it('lets the next round start when nobody else drops', () => {
    const driver = surrenderRoom()
    driver.ok({ type: 'surrender.vote', actorId: 'g1', approve: true })
    driver.ok({ type: 'surrender.vote', actorId: 'g2', approve: true })
    driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    expect(driver.state.phase).toBe('word-draft')
    expect(driver.state.match?.endedReason).toBeNull()
  })
})

function stroke(id: string): DrawingAction[] {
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
    { type: 'stroke.end', strokeId: id, pointCount: 2 },
  ]
}

type MeanwhileTheDrawer = 'waits' | 'draws' | 'draws and moves changedAtMs'

const MEANWHILE: readonly MeanwhileTheDrawer[] = [
  'waits',
  'draws',
  'draws and moves changedAtMs',
]

function drawUntilExpiry(
  driver: RoomDriver,
  drawer: string,
  expiry: number,
  meanwhile: MeanwhileTheDrawer,
): void {
  if (meanwhile === 'waits') return
  const drawAt = [driver.now + 1, driver.now + 4_000, expiry - 1]
  for (const [index, atMs] of drawAt.entries()) {
    const { seq, changedAtMs } = driver.state
    driver.now = atMs
    driver.ok({
      type: 'drawing.ops',
      actorId: drawer,
      ops: stroke(`s${index}`),
    })
    expect(driver.state).toMatchObject({ seq, changedAtMs })
    if (meanwhile === 'draws and moves changedAtMs') {
      driver.state = { ...driver.state, changedAtMs: atMs }
    }
    expect(getNextWakeAtMs(driver.state)).toBe(expiry)
  }
}

describe('votes while the drawer draws', () => {
  it('reveals a length hint at the same grace expiry with or without drawing', () => {
    const outcomes = MEANWHILE.map((meanwhile) => {
      const { driver, drawer, guessers } = hintRoom()
      const [yes1, yes2, quiet] = guessers as [string, string, string, string]
      voteYes(driver, [yes1, yes2])
      driver.ok({ type: 'member.presence', memberId: quiet, connected: false })
      const expiry = driver.now + RECONNECT_GRACE_MS + 1
      expect(getNextWakeAtMs(driver.state)).toBe(expiry)

      drawUntilExpiry(driver, drawer, expiry, meanwhile)
      expect(driver.teamRound('A').hint.revealed).toBe(false)
      driver.advanceTo(expiry + 10_000)
      expect(driver.teamRound('A').hint).toMatchObject({
        revealed: true,
        revealedAtMs: expiry,
      })
      return {
        hint: driver.teamRound('A').hint,
        nextWakeAtMs: getNextWakeAtMs(driver.state),
      }
    })
    expect(outcomes[1]).toEqual(outcomes[0])
    expect(outcomes[2]).toEqual(outcomes[0])
  })

  it('ends a forfeited match at the same grace expiry with or without drawing', () => {
    const outcomes = MEANWHILE.map((meanwhile) => {
      const driver = surrenderRoom()
      driver.advanceTo(driver.state.phaseDeadlineAtMs!)
      driver.pickWords('hard')
      expect(driver.state.phase).toBe('drawing')
      const drawer = driver.drawer('A')
      const [yes1, yes2, quiet] = ['h', 'g1', 'g2', 'g3'].filter(
        (id) => id !== drawer,
      ) as [string, string, string]
      driver.ok({ type: 'surrender.vote', actorId: yes1, approve: true })
      driver.ok({ type: 'surrender.vote', actorId: yes2, approve: true })
      driver.ok({ type: 'member.presence', memberId: quiet, connected: false })
      const expiry = driver.now + RECONNECT_GRACE_MS + 1
      expect(getNextWakeAtMs(driver.state)).toBe(expiry)

      drawUntilExpiry(driver, drawer, expiry, meanwhile)
      expect(driver.state.phase).toBe('drawing')
      driver.advanceTo(expiry + 10_000)
      expect(driver.state.phase).toBe('stats')
      expect(driver.state.match).toMatchObject({
        endedReason: 'surrender',
        winner: 'B',
        endedAtMs: expiry,
      })
      return driver.state.match!.endedAtMs
    })
    expect(outcomes).toEqual([outcomes[0], outcomes[0], outcomes[0]])
  })
})

describe('forfeit votes of members who joined after the match started', () => {
  const LATE_TABS = ['tab1', 'tab2', 'tab3', 'tab4']

  function joinLateOnTeamB(driver: RoomDriver): void {
    driver.join('tab1', 'Tab 1', { team: 'B' })
    driver.now += 1_000
    for (const id of LATE_TABS.slice(1)) driver.join(id, id, { team: 'B' })
  }

  it('are refused, and never raise or meet the votes the team needs', () => {
    const driver = startHumanRoom({ settings: { showdown: false } })
    joinLateOnTeamB(driver)
    for (const id of LATE_TABS) {
      expect(
        driver.fail({ type: 'surrender.vote', actorId: id, approve: true })
          .message,
      ).toBe('Only players who started this match can vote to forfeit it.')
    }
    expect(driver.state.phase).toBe('word-draft')
    expect(driver.state.match?.endedAtMs).toBeNull()
    expect(driver.view('tab1').surrender).toMatchObject({
      team: 'B',
      canVote: false,
      votesFor: 0,
      votesNeeded: 2,
      open: false,
    })
    expect(driver.view('cy').surrender).toMatchObject({
      canVote: true,
      votesNeeded: 2,
    })
  })

  it('do not stop the team’s original members from forfeiting', () => {
    const driver = startHumanRoom({ settings: { showdown: false } })
    joinLateOnTeamB(driver)
    driver.ok({ type: 'surrender.vote', actorId: 'cy', approve: true })
    expect(driver.state.phase).toBe('word-draft')
    driver.ok({ type: 'surrender.vote', actorId: 'di', approve: true })
    expect(driver.state.match).toMatchObject({
      endedReason: 'surrender',
      winner: 'A',
    })
  })

  it('are told apart by join time in a match stored without its starting roster', () => {
    const driver = new RoomDriver({ seed: 7 })
    driver.join('ana', 'Ana', { team: 'A' })
    driver.join('ben', 'Ben', { team: 'A' })
    driver.join('cy', 'Cy', { team: 'B' })
    driver.join('di', 'Di', { team: 'B' })
    driver.readyAll()
    driver.now += 1_000
    driver.ok({ type: 'match.start', actorId: 'ana' })
    const { startingMemberIds: _roster, ...matchStoredWithoutRoster } =
      driver.state.match!
    driver.state = { ...driver.state, match: matchStoredWithoutRoster }

    driver.join('tab1', 'Tab 1', { team: 'B' })
    expect(
      driver.fail({ type: 'surrender.vote', actorId: 'tab1', approve: true })
        .code,
    ).toBe('NOT_ALLOWED')
    expect(driver.view('cy').surrender).toMatchObject({
      canVote: true,
      votesNeeded: 2,
    })
    driver.ok({ type: 'surrender.vote', actorId: 'cy', approve: true })
    driver.ok({ type: 'surrender.vote', actorId: 'di', approve: true })
    expect(driver.state.match).toMatchObject({
      endedReason: 'surrender',
      winner: 'A',
    })
  })
})

describe('surrender window', () => {
  it('holds the host skip only while a forfeit vote is under way', () => {
    const driver = surrenderRoom()
    expect(driver.view('h').results).toMatchObject({
      canContinue: true,
      continueHeldBy: null,
    })

    driver.ok({ type: 'surrender.vote', actorId: 'g1', approve: true })
    expect(driver.view('h').results).toMatchObject({
      canContinue: false,
      continueHeldBy: 'A',
    })
    expect(driver.view('x1').results?.continueHeldBy).toBe('A')
    expect(driver.fail({ type: 'round.continue', actorId: 'h' })).toEqual({
      code: 'NOT_ALLOWED',
      message:
        'Team 1 is voting on a forfeit. Results continue when the clock runs out.',
    })

    driver.ok({ type: 'surrender.vote', actorId: 'g2', approve: false })
    expect(driver.view('h').results?.continueHeldBy).toBe('A')
    driver.ok({ type: 'surrender.vote', actorId: 'g3', approve: false })
    expect(driver.view('h').results).toMatchObject({
      canContinue: true,
      continueHeldBy: null,
    })
    expect(driver.view('h').surrender).toMatchObject({
      open: false,
      votesFor: 1,
      votesNeeded: 3,
    })
    driver.ok({ type: 'round.continue', actorId: 'h' })
    expect(driver.state.phase).toBe('word-draft')
  })

  it('stops holding the skip once the voting team has nobody to vote', () => {
    const driver = new RoomDriver({ seed: 23 })
    driver.join('x1', 'X1', { team: 'B' })
    driver.join('x2', 'X2', { team: 'B' })
    driver.join('a1', 'A1', { team: 'A' })
    driver.join('a2', 'A2', { team: 'A' })
    driver.settings('x1', { roundResultsSeconds: 20, showdown: false })
    driver.readyAll()
    driver.ok({ type: 'match.start', actorId: 'x1' })
    driver.pickWords('hard')
    driver.solve('B')
    driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    expect(driver.state.phase).toBe('round-results')
    driver.ok({ type: 'surrender.vote', actorId: 'a1', approve: true })
    expect(driver.view('x1').results?.continueHeldBy).toBe('A')
    driver.ok({ type: 'member.presence', memberId: 'a1', connected: false })
    driver.ok({ type: 'member.presence', memberId: 'a2', connected: false })
    driver.now += RECONNECT_GRACE_MS
    expect(driver.view('x1').results?.canContinue).toBe(false)
    driver.now += 1
    expect(driver.view('x1').results).toMatchObject({
      canContinue: true,
      continueHeldBy: null,
    })
    driver.ok({ type: 'round.continue', actorId: 'x1' })
    expect(driver.state.phase).toBe('word-draft')
  })

  it('extends the results clock once, on the first yes vote', () => {
    const driver = surrenderRoom()
    const base = driver.state.phaseDeadlineAtMs!
    driver.now = base - 2_000
    driver.ok({ type: 'surrender.vote', actorId: 'g3', approve: false })
    expect(driver.state.phaseDeadlineAtMs).toBe(base)

    driver.ok({ type: 'surrender.vote', actorId: 'g1', approve: true })
    const extended = driver.now + SURRENDER_VOTE_WINDOW_MS
    expect(driver.state.phaseDeadlineAtMs).toBe(extended)
    expect(driver.view('g2').phaseDeadlineAtMs).toBe(extended)
    expect(getNextWakeAtMs(driver.state)).toBe(extended)

    driver.now += 5_000
    driver.ok({ type: 'surrender.vote', actorId: 'g1', approve: false })
    driver.ok({ type: 'surrender.vote', actorId: 'g1', approve: true })
    expect(driver.state.phaseDeadlineAtMs).toBe(extended)

    driver.ok({ type: 'surrender.vote', actorId: 'h', approve: true })
    expect(driver.state.phase).toBe('round-results')
    driver.ok({ type: 'surrender.vote', actorId: 'g2', approve: true })
    expect(driver.state.match).toMatchObject({
      endedReason: 'surrender',
      winner: 'B',
    })
  })

  it('keeps a longer results clock when the window fits inside it', () => {
    const driver = surrenderRoom()
    const base = driver.state.phaseDeadlineAtMs!
    driver.ok({ type: 'surrender.vote', actorId: 'g1', approve: true })
    expect(base - driver.now).toBeGreaterThan(SURRENDER_VOTE_WINDOW_MS)
    expect(driver.state.phaseDeadlineAtMs).toBe(base)
    driver.advanceTo(base)
    expect(driver.state.phase).toBe('word-draft')
    expect(driver.state.match?.surrender).toBeNull()
  })

  it('moves on when the extended window runs out without a quorum', () => {
    const driver = surrenderRoom()
    driver.now = driver.state.phaseDeadlineAtMs! - 1_000
    driver.ok({ type: 'surrender.vote', actorId: 'g1', approve: true })
    const extended = driver.state.phaseDeadlineAtMs!
    driver.advanceTo(extended - 1)
    expect(driver.state.phase).toBe('round-results')
    driver.advanceTo(extended)
    expect(driver.state.phase).toBe('word-draft')
    expect(driver.state.match?.endedReason).toBeNull()
  })
})
