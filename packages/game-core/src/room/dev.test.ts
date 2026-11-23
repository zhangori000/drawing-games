import { describe, expect, it } from 'vitest'

import { RoomDriver, startHumanRoom } from './test-driver'

describe('dev.skip-phase', () => {
  it('walks the host through every phase without waiting for the clock', () => {
    const driver = startHumanRoom({
      settings: { rounds: 2, showdown: true },
    })
    const skip = () => driver.ok({ type: 'dev.skip-phase', actorId: 'ana' })
    const startedAt = driver.now

    // Draft: both teams get a random card and drawing starts.
    expect(driver.state.phase).toBe('word-draft')
    skip()
    expect(driver.state.phase).toBe('drawing')
    const round = driver.state.match?.round
    expect(round?.teams.A.chosenBy).toBe('auto')
    expect(round?.teams.B.chosenBy).toBe('auto')

    // Drawing: the round ends unsolved and scores nothing.
    skip()
    expect(driver.state.phase).toBe('round-results')
    expect(driver.state.match?.scores).toEqual({ A: 0, B: 0 })

    // Results: straight into round 2's draft.
    skip()
    expect(driver.state.phase).toBe('word-draft')
    expect(driver.state.match?.round?.number).toBe(2)

    skip() // round 2 drawing
    skip() // round 2 results
    skip() // last results lead to the showdown
    expect(driver.state.phase).toBe('showdown')
    skip()
    expect(driver.state.phase).toBe('stats')

    // No time passed: every step ran at the command's own time.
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

    // From the draft: the words are picked, then only the host's team solves.
    skip('win')
    expect(driver.state.phase).toBe('round-results')
    const won = driver.state.match!.round!
    expect(won.winner).toBe(mine)
    expect(won.teams[theirs].solution).toBeNull()
    // Solved by a guesser, never the drawer, and scored like any solve.
    expect(won.teams[mine].solution?.guesserId).not.toBe(
      won.teams[mine].drawerId,
    )
    expect(driver.state.match!.scores[mine]).toBe(
      won.teams[mine].solution!.points,
    )
    expect(driver.state.match!.scores[theirs]).toBe(0)

    // A round can only be decided while it is being played.
    expect(
      driver.fail({ type: 'dev.skip-phase', actorId: 'ana', outcome: 'win' })
        .code,
    ).toBe('NOT_ALLOWED')

    skip() // round 2 draft
    skip() // round 2 drawing
    skip('lose')
    const lost = driver.state.match!.round!
    expect(lost.winner).toBe(theirs)
    expect(lost.teams[mine].solution).toBeNull()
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
