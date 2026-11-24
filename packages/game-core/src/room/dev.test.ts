import { describe, expect, it } from 'vitest'

import { RoomDriver, startHumanRoom } from './test-driver'

describe('dev.skip-phase', () => {
  it('walks the host through every phase without waiting for the clock', () => {
    const driver = startHumanRoom({
      settings: { rounds: 2, showdown: true },
    })
    const skip = () => driver.ok({ type: 'dev.skip-phase', actorId: 'ana' })
    const startedAt = driver.now

    expect(driver.state.phase).toBe('word-draft')
    skip()
    expect(driver.state.phase).toBe('drawing')
    const round = driver.state.match?.round
    expect(round?.teams.A.chosenBy).toBe('auto')
    expect(round?.teams.B.chosenBy).toBe('auto')

    skip()
    expect(driver.state.phase).toBe('round-results')
    expect(driver.state.match?.scores).toEqual({ A: 0, B: 0 })

    skip()
    expect(driver.state.phase).toBe('word-draft')
    expect(driver.state.match?.round?.number).toBe(2)

    skip()
    skip()
    skip()
    expect(driver.state.phase).toBe('showdown')
    skip()
    expect(driver.state.phase).toBe('stats')

    expect(driver.now).toBe(startedAt)
  })

  it('ends a round with the host’s team winning or losing it', () => {
    const driver = startHumanRoom({ settings: { rounds: 2, showdown: false } })
    const skip = (outcome?: 'win' | 'lose') =>
      driver.ok({
        type: 'dev.skip-phase',
        actorId: 'ana',
        ...(outcome ? { outcome } : {}),
      })
    const mine = driver.state.members.find(
      (member) => member.id === 'ana',
    )!.team
    const theirs = mine === 'A' ? 'B' : 'A'

    skip('win')
    expect(driver.state.phase).toBe('round-results')
    const won = driver.state.match!.round!
    expect(won.winner).toBe(mine)
    expect(won.teams[theirs].solution).toBeNull()
    expect(won.teams[mine].solution?.guesserId).not.toBe(
      won.teams[mine].drawerId,
    )
    expect(driver.state.match!.scores[mine]).toBe(
      won.teams[mine].solution!.points,
    )
    expect(driver.state.match!.scores[theirs]).toBe(0)

    expect(
      driver.fail({ type: 'dev.skip-phase', actorId: 'ana', outcome: 'win' })
        .code,
    ).toBe('NOT_ALLOWED')

    skip()
    skip()
    skip('lose')
    const lost = driver.state.match!.round!
    expect(lost.winner).toBe(theirs)
    expect(lost.teams[mine].solution).toBeNull()
  })

  it('makes the chosen team strictly win a round whose hint cost exceeds the solve', () => {
    const driver = startHumanRoom({
      settings: {
        rounds: 2,
        showdown: false,
        wordLengthMode: 'hidden-vote',
        hintUnlockSeconds: 0,
        hintCost: 500,
      },
    })
    driver.pickWords()
    driver.ok({
      type: 'hint.vote',
      actorId: driver.guesser('A'),
      approve: true,
    })
    expect(driver.teamRound('A').hint.revealed).toBe(true)
    driver.advanceTo(driver.state.phaseDeadlineAtMs! - 1000)

    driver.ok({ type: 'dev.skip-phase', actorId: 'ana', outcome: 'win' })
    const round = driver.state.match!.round!
    const breakdown = round.teams.A.solution!.breakdown
    expect(round.winner).toBe('A')
    expect(round.teams.A.solution!.points).toBe(1)
    expect(
      breakdown.speedScore + breakdown.difficultyBonus - breakdown.hintCost,
    ).toBe(breakdown.total)
    expect(driver.state.match!.scores).toEqual({ A: 1, B: 0 })
  })

  it('is the host’s alone, and only while a phase has a deadline', () => {
    const lobby = new RoomDriver()
    lobby.join('ana', 'Ana', { team: 'A' })
    expect(lobby.fail({ type: 'dev.skip-phase', actorId: 'ana' }).code).toBe(
      'NOT_ALLOWED',
    )

    const driver = startHumanRoom()
    expect(driver.fail({ type: 'dev.skip-phase', actorId: 'ben' }).code).toBe(
      'NOT_ALLOWED',
    )
    expect(driver.state.phase).toBe('word-draft')
  })
})
