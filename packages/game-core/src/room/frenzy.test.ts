import { describe, expect, it } from 'vitest'

import { FRENZY_POINTS_PER_BOARD, frenzyListLength } from './frenzy'
import { MODE_PICK_MS } from './mode-pick'
import { DEFAULT_ROOM_SETTINGS } from './settings'
import { startHumanRoom, type RoomDriver } from './test-driver'
import type { TeamId } from '../types'

function frenzyRoom(seed = 7): RoomDriver {
  return startHumanRoom({ seed, settings: { roundModes: ['frenzy'] } })
}

function boardTerms(driver: RoomDriver, team: TeamId): (string | null)[] {
  const round = driver.state.match?.round
  const words = round?.frenzyWords ?? []
  return (driver.teamRound(team).frenzy?.boards ?? []).map((board) =>
    board.wordIndex === null ? null : (words[board.wordIndex]?.term ?? null),
  )
}

function guess(driver: RoomDriver, memberId: string, text: string): void {
  driver.now += 500
  driver.ok({ type: 'guess.submit', actorId: memberId, text })
}

describe('Frenzy rounds', () => {
  it('starts drawing at once with three boards per team from one shared easy list', () => {
    const driver = frenzyRoom()
    const round = driver.state.match?.round
    expect(driver.state.phase).toBe('drawing')
    expect(round?.mode).toBe('frenzy')
    expect(round?.frenzyWords?.length).toBe(
      frenzyListLength(DEFAULT_ROOM_SETTINGS),
    )
    expect(
      round?.frenzyWords?.every((word) => word.difficulty === 'easy'),
    ).toBe(true)
    expect(boardTerms(driver, 'A')).toEqual(boardTerms(driver, 'B'))
    expect(driver.state.phaseDeadlineAtMs).toBe(driver.now + 60_000)
  })

  it('scores a guess that matches any open board and deals that team the next list word', () => {
    const driver = frenzyRoom()
    const [, second] = boardTerms(driver, 'A')
    guess(driver, 'ben', second as string)
    const words = driver.state.match?.round?.frenzyWords ?? []
    expect(boardTerms(driver, 'A')[1]).toBe(words[3]?.term)
    expect(boardTerms(driver, 'B')[1]).toBe(second)
    expect(driver.teamRound('A').frenzy?.results).toMatchObject([
      { slot: 1, wordIndex: 1, outcome: 'solved', guesserId: 'ben' },
    ])
  })

  it('lets each team deal a word the other team skipped, in list order', () => {
    const driver = frenzyRoom()
    const drawerA = driver.drawer('A')
    const first = driver.teamRound('A').frenzy?.boards[0]?.canvasId as string
    driver.ok({ type: 'frenzy.skip', actorId: drawerA, canvasId: first })
    const words = driver.state.match?.round?.frenzyWords ?? []
    expect(boardTerms(driver, 'A')[0]).toBe(words[3]?.term)
    guess(driver, driver.guesser('B'), words[0]?.term as string)
    expect(boardTerms(driver, 'B')[0]).toBe(words[3]?.term)
  })

  it('refuses a skip from a guesser, for a closed board and past two per round', () => {
    const driver = frenzyRoom()
    const drawerA = driver.drawer('A')
    const boards = () => driver.teamRound('A').frenzy?.boards ?? []
    const first = boards()[0]?.canvasId as string
    expect(
      driver.fail({ type: 'frenzy.skip', actorId: 'ben', canvasId: first })
        .message,
    ).toMatch(/Only the drawer/)
    driver.ok({ type: 'frenzy.skip', actorId: drawerA, canvasId: first })
    expect(
      driver.fail({ type: 'frenzy.skip', actorId: drawerA, canvasId: first })
        .code,
    ).toBe('STALE_CLIENT')
    driver.ok({
      type: 'frenzy.skip',
      actorId: drawerA,
      canvasId: boards()[1]?.canvasId as string,
    })
    expect(
      driver.fail({
        type: 'frenzy.skip',
        actorId: drawerA,
        canvasId: boards()[2]?.canvasId as string,
      }).message,
    ).toMatch(/No skips left/)
  })

  it('adds 100 per solved board when the round ends, with no shutdown bonus', () => {
    const driver = frenzyRoom()
    const terms = boardTerms(driver, 'A')
    guess(driver, 'ben', terms[0] as string)
    guess(driver, 'ben', terms[2] as string)
    driver.advanceTo(driver.state.phaseDeadlineAtMs as number)
    expect(driver.state.phase).toBe('round-results')
    expect(driver.state.match?.scores).toEqual({
      A: 2 * FRENZY_POINTS_PER_BOARD,
      B: 0,
    })
    const results = driver.view('ana').results
    expect(results?.teams.A.frenzy?.solvedCount).toBe(2)
    expect(results?.teams.B.solved).toBe(false)
    expect(results?.shutdownBonus).toBe(0)
  })

  it('hides the words from guessers and the other team, and shows the drawer all three', () => {
    const driver = frenzyRoom()
    const drawerA = driver.drawer('A')
    const drawerView = driver.view(drawerA).round?.mine?.frenzy
    expect(drawerView?.boards.map((board) => board.term)).toEqual(
      boardTerms(driver, 'A'),
    )
    const guesserView = driver.view('ben').round?.mine?.frenzy
    expect(guesserView?.boards.every((board) => board.term === null)).toBe(true)
    const guesserB = driver.guesser('B')
    const opponent = driver.view(guesserB).round?.opponent
    expect(opponent?.canvasAccess).toBe('none')
    for (const term of boardTerms(driver, 'A')) {
      expect(JSON.stringify(driver.view(guesserB))).not.toContain(
        term as string,
      )
      expect(JSON.stringify(driver.view('ben'))).not.toContain(term as string)
    }
  })

  it('refuses drawing batches without an open board id', () => {
    const driver = frenzyRoom()
    const drawerA = driver.drawer('A')
    const op = {
      type: 'stroke.begin' as const,
      strokeId: 's1',
      point: { x: 0.5, y: 0.5 },
      style: { color: '#111111', width: 0.01, opacity: 1 },
    }
    expect(
      driver.fail({ type: 'drawing.ops', actorId: drawerA, ops: [op] }).code,
    ).toBe('STALE_CLIENT')
    const canvasId = driver.teamRound('A').frenzy?.boards[0]?.canvasId as string
    driver.ok({ type: 'drawing.ops', actorId: drawerA, canvasId, ops: [op] })
  })
})

describe('the mode pick', () => {
  it('picks a mode before each round when more than one mode is on', () => {
    const driver = startHumanRoom({
      seed: 3,
      settings: { roundModes: ['normal', 'frenzy'] },
    })
    expect(driver.state.phase).toBe('mode-pick')
    const picked = driver.state.match?.modePick?.picked
    expect(driver.view('ana').modePick?.roundNumber).toBe(1)
    driver.advanceBy(MODE_PICK_MS)
    expect(driver.state.match?.round?.mode ?? 'normal').toBe(picked)
  })

  it('draws no pick for a single mode', () => {
    const driver = startHumanRoom({ seed: 3 })
    expect(driver.state.phase).toBe('word-draft')
  })
})
