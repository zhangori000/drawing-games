import { describe, expect, it } from 'vitest'

import {
  DEFAULT_ROOM_SETTINGS,
  effectiveHintUnlockSeconds,
  ROOM_SETTINGS_LIMITS,
  type RoomSettings,
} from './settings'
import { RoomDriver, startHumanRoom } from './test-driver'

function drawingStart(driver: RoomDriver): number {
  const start = driver.state.match?.round?.drawingStartedAtMs
  if (start == null) throw new Error('drawing has not started')
  return start
}

function unlockFor(drawingSeconds: number, hintUnlockSeconds: number): number {
  const settings: RoomSettings = {
    ...DEFAULT_ROOM_SETTINGS,
    drawingSeconds,
    hintUnlockSeconds,
  }
  return effectiveHintUnlockSeconds(settings)
}

describe('short drawing times', () => {
  it('offers 15 s and 30 s rounds', () => {
    expect(ROOM_SETTINGS_LIMITS.drawingSeconds).toEqual([
      15, 30, 45, 60, 75, 90, 120,
    ])
    const driver = new RoomDriver({ seed: 3 })
    driver.join('ana', 'Ana', { team: 'A' })
    for (const drawingSeconds of [15, 30]) {
      driver.settings('ana', { drawingSeconds })
      expect(driver.state.settings.drawingSeconds).toBe(drawingSeconds)
    }
    expect(
      driver.fail({
        type: 'lobby.update-settings',
        actorId: 'ana',
        patch: { drawingSeconds: 20 },
      }).code,
    ).toBe('BAD_COMMAND')
  })

  it('opens the letter vote in time for a short round to use it', () => {
    // Never later than 15 s before the end, or halfway through rounds of
    // 30 s or less.
    expect(unlockFor(15, 30)).toBe(7)
    expect(unlockFor(30, 30)).toBe(15)
    expect(unlockFor(60, 90)).toBe(45)
    // Unchanged whenever the host's time already fits.
    expect(unlockFor(45, 30)).toBe(30)
    expect(unlockFor(90, 30)).toBe(30)
    expect(unlockFor(120, 5)).toBe(5)
    expect(unlockFor(15, 0)).toBe(0)
  })

  it('plays a whole 15 s round: early vote, scaled speed points, deadline', () => {
    const driver = startHumanRoom({
      settings: { rounds: 2, drawingSeconds: 15, showdown: false },
    })
    driver.pickWords('easy')
    const start = drawingStart(driver)
    expect(driver.state.match?.round?.drawingDeadlineAtMs).toBe(start + 15_000)

    driver.now = start + 6_000
    expect(
      driver.fail({ type: 'hint.vote', actorId: 'ben', approve: true }).message,
    ).toBe('The hint vote has not opened yet.')
    expect(driver.view('ben').round?.mine?.hint).toMatchObject({
      mode: 'hidden-vote',
      unlocksAtMs: start + 7_000,
    })

    driver.now = start + 7_000
    driver.ok({ type: 'hint.vote', actorId: 'ben', approve: true })
    expect(driver.view('ben').round?.mine?.hint.revealed).toBe(true)

    driver.now = start + 10_000
    driver.ok({ type: 'guess.submit', actorId: 'ben', text: driver.term('A') })
    expect(driver.teamRound('A').solution?.breakdown).toMatchObject({
      secondsRemaining: 5,
      roundSeconds: 15,
      // 1000 * 2 ** (-3 * 10 / 15): two thirds in, so two halvings.
      speedScore: 250,
      hintCost: 100,
    })

    driver.advanceTo(start + 15_000)
    expect(driver.state.phase).toBe('round-results')
    expect(driver.state.match?.round?.endedAtMs).toBe(start + 15_000)
  })
})
