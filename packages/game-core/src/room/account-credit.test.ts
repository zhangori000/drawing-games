import { describe, expect, it } from 'vitest'

import { ABANDON_MATCH_WITHOUT_HUMANS_AFTER_MS } from './constants'
import { getNextWakeAtMs } from './engine'
import { EMPTY_WORD_MEMORY } from './records'
import type { MatchSummaryRecord, WordHistoryEvent } from './records'
import { customWordList, RoomDriver } from './test-driver'
import type { RoomEffect, RoomPhase } from './types'

const ACCOUNT = 'cy-acct'

type LinkPoint = RoomPhase | 'never'

function link(driver: RoomDriver, accountId: string | null = ACCOUNT): void {
  driver.ok({
    type: 'member.link-account',
    memberId: 'cy',
    accountId,
    memory: EMPTY_WORD_MEMORY,
  })
}

function setup(cyAccount: string | null): RoomDriver {
  const driver = new RoomDriver({ seed: 11 })
  driver.join('ana', 'Ana', { team: 'A' })
  driver.join('ben', 'Ben', { team: 'A' })
  driver.join('cy', 'Cy', { team: 'B', accountId: cyAccount })
  driver.join('di', 'Di', { team: 'B' })
  driver.settings('ana', {
    rounds: 2,
    showdown: true,
    showdownSeconds: 60,
    customWordsMode: 'only',
    customWords: customWordList(40),
    packIds: [],
  })
  driver.readyAll()
  driver.ok({ type: 'match.start', actorId: 'ana' })
  return driver
}

function playMatch(driver: RoomDriver, linkAt: LinkPoint): void {
  let linked = false
  const maybeLink = () => {
    if (!linked && driver.state.phase === linkAt) {
      linked = true
      link(driver)
    }
  }
  for (let round = 1; round <= 2; round += 1) {
    maybeLink()
    if (round === 1) {
      expect(driver.drawer('B')).toBe('cy')
      const card = driver.teamRound('B').options[0]!
      driver.ok({
        type: 'draft.replace',
        actorId: 'cy',
        wordId: card.wordId,
        reason: 'seen-before',
      })
    }
    driver.pickWords()
    maybeLink()
    driver.solve('A')
    driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    expect(driver.state.phase).toBe('round-results')
    maybeLink()
    driver.advanceTo(driver.state.phaseDeadlineAtMs!)
  }
  expect(driver.state.phase).toBe('showdown')
  maybeLink()
  expect(driver.state.match!.showdown!.teams.B.drawerId).toBe('cy')
  driver.solve('B', 'di')
  driver.solve('B', 'cy')
  driver.advanceTo(driver.state.match!.showdown!.deadlineAtMs)
  expect(driver.state.phase).toBe('stats')
  maybeLink()
}

function accountEffects(effects: readonly RoomEffect[], accountId: string) {
  const words: WordHistoryEvent[] = []
  const summaries: MatchSummaryRecord[] = []
  for (const effect of effects) {
    if (effect.type === 'account.words' && effect.accountId === accountId) {
      words.push(...effect.events)
    }
    if (effect.type === 'account.match' && effect.accountId === accountId) {
      summaries.push(effect.summary)
    }
  }
  const key = (event: WordHistoryEvent) =>
    `${event.atMs}|${event.role}|${event.wordId}`
  words.sort((left, right) => key(left).localeCompare(key(right)))
  return { words, summaries }
}

function controlRun() {
  const driver = setup(ACCOUNT)
  playMatch(driver, 'never')
  return accountEffects(driver.history, ACCOUNT)
}

describe('crediting a match to an account linked late', () => {
  const control = controlRun()

  it('covers every kind of word event in the control match', () => {
    expect(new Set(control.words.map((event) => event.role))).toEqual(
      new Set(['drew', 'offered', 'seen-report', 'guessed', 'missed']),
    )
    expect(control.words.some((event) => event.packId === 'custom')).toBe(true)
    expect(control.summaries).toHaveLength(1)
  })

  it('tags Showdown relay cards, and only those', () => {
    const relay = control.words.filter((event) => event.showdown === true)
    expect(relay.map((event) => event.role).sort()).toEqual(['drew', 'guessed'])
    expect(relay.every((event) => event.points === 100)).toBe(true)
    const rounds = control.words.filter((event) => event.showdown !== true)
    expect(rounds.length).toBeGreaterThan(0)
    expect(rounds.every((event) => !('showdown' in event))).toBe(true)
    const relayDrew = relay.find((event) => event.role === 'drew')!
    expect(
      rounds.some(
        (event) => event.role === 'drew' && event.wordId === relayDrew.wordId,
      ),
    ).toBe(true)
  })

  it.each<LinkPoint>([
    'stats',
    'showdown',
    'round-results',
    'word-draft',
    'drawing',
  ])('linking during %s credits the whole match exactly once', (linkAt) => {
    const driver = setup(null)
    playMatch(driver, linkAt)
    expect(driver.state.members.find((m) => m.id === 'cy')?.accountId).toBe(
      ACCOUNT,
    )
    expect(accountEffects(driver.history, ACCOUNT)).toEqual(control)
  })

  it('credits the final screen in one step: words, then the summary', () => {
    const driver = setup(null)
    playMatch(driver, 'never')
    expect(accountEffects(driver.history, ACCOUNT).words).toEqual([])
    link(driver)
    expect(driver.effects.map((effect) => effect.type)).toEqual([
      'account.words',
      'account.match',
    ])
    expect(accountEffects(driver.effects, ACCOUNT)).toEqual(control)
  })

  it('never credits the match twice, to the same or another account', () => {
    const driver = setup(null)
    playMatch(driver, 'stats')
    const accountOf = (effect: RoomEffect) =>
      'accountId' in effect ? effect.accountId : null
    link(driver)
    expect(driver.effects.map(accountOf)).toEqual([])
    link(driver, null)
    link(driver, 'other-acct')
    expect(driver.effects.map(accountOf)).toEqual([])
    link(driver, ACCOUNT)
    expect(driver.effects.map(accountOf)).toEqual([])
    expect(accountEffects(driver.history, ACCOUNT)).toEqual(control)
    expect(accountEffects(driver.history, 'other-acct').words).toEqual([])
  })

  it('never re-credits a member who had an account from the start', () => {
    const driver = setup(ACCOUNT)
    playMatch(driver, 'never')
    link(driver)
    link(driver, 'other-acct')
    expect(
      driver.effects.filter((effect) => effect.type.startsWith('account.')),
    ).toEqual([])
    expect(accountEffects(driver.history, ACCOUNT)).toEqual(control)
  })

  it('credits a newcomer only for the rounds they were there for', () => {
    const driver = setup(null)
    driver.pickWords()
    driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    driver.join('eve', 'Eve', { team: 'B' })
    const joinedAtMs = driver.now
    while (driver.state.phase !== 'stats') {
      if (driver.state.phase === 'word-draft') driver.pickWords()
      else driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    }
    driver.ok({
      type: 'member.link-account',
      memberId: 'eve',
      accountId: 'eve-acct',
      memory: EMPTY_WORD_MEMORY,
    })
    const { words, summaries } = accountEffects(driver.effects, 'eve-acct')
    expect(words.length).toBeGreaterThan(0)
    expect(words.every((event) => event.atMs > joinedAtMs)).toBe(true)
    expect(summaries).toEqual([
      expect.objectContaining({ matchNumber: 1, team: 'B', roundsPlayed: 2 }),
    ])
  })

  it('sends one summary with both seats when a player leaves and rejoins', () => {
    const driver = setup(ACCOUNT)
    expect(driver.drawer('B')).toBe('cy')
    driver.pickWords()
    driver.solve('B', 'di')
    driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    expect(driver.state.phase).toBe('round-results')
    driver.ok({ type: 'member.leave', memberId: 'cy' })
    driver.join('cy2', 'Cy', { team: 'B', accountId: ACCOUNT })
    driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    driver.pickWords()
    driver.solve('B', 'cy2')
    while (driver.state.phase !== 'stats') {
      if (driver.state.phase === 'word-draft') driver.pickWords()
      else driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    }
    const stats = driver.state.match!.stats
    expect(stats.cy?.roundsDrawn).toBe(1)
    expect(stats.cy2?.correctGuesses).toBe(1)
    const { summaries } = accountEffects(driver.history, ACCOUNT)
    expect(summaries).toHaveLength(1)
    expect(summaries[0]).toMatchObject({ team: 'B', matchNumber: 1 })
    expect(summaries[0]?.stats).toMatchObject({
      roundsDrawn: (stats.cy?.roundsDrawn ?? 0) + (stats.cy2?.roundsDrawn ?? 0),
      drawingsSolved: 1,
      correctGuesses: 1,
      guessesSubmitted:
        (stats.cy?.guessesSubmitted ?? 0) + (stats.cy2?.guessesSubmitted ?? 0),
      pointsWon: stats.cy2?.pointsWon,
      fastestCorrectMs: stats.cy2?.fastestCorrectMs,
      showdownCardsDrawn:
        (stats.cy?.showdownCardsDrawn ?? 0) +
        (stats.cy2?.showdownCardsDrawn ?? 0),
    })
  })

  it('does not credit a finished match once the room is back in the lobby', () => {
    const driver = setup(null)
    playMatch(driver, 'never')
    driver.ok({
      type: 'match.rematch',
      actorId: 'ana',
      mode: 'change-settings',
    })
    expect(driver.state.phase).toBe('lobby')
    link(driver)
    expect(driver.effects).toEqual([])
  })

  it('tells the final screen where the match went, never claiming a save that did not happen', () => {
    const driver = setup(null)
    playMatch(driver, 'never')
    const credit = () => driver.view('cy').me?.matchCredit
    expect(credit()).toEqual({ played: true, savedTo: null })
    link(driver)
    expect(credit()).toEqual({ played: true, savedTo: ACCOUNT })

    link(driver, null)
    expect(credit()).toEqual({ played: true, savedTo: ACCOUNT })
    link(driver, 'other-acct')
    expect(driver.effects).toEqual([])
    expect(driver.view('cy').me).toMatchObject({
      accountId: 'other-acct',
      matchCredit: { played: true, savedTo: ACCOUNT },
    })
    expect(accountEffects(driver.history, 'other-acct')).toEqual({
      words: [],
      summaries: [],
    })
  })

  it('reports a match saved from the start to the account that had it', () => {
    const driver = setup(ACCOUNT)
    expect(driver.view('cy').me?.matchCredit).toBeNull()
    playMatch(driver, 'never')
    expect(driver.view('cy').me?.matchCredit).toEqual({
      played: true,
      savedTo: ACCOUNT,
    })
    expect(driver.view('di').me?.matchCredit).toEqual({
      played: true,
      savedTo: null,
    })
  })

  it('saves nothing for a player who joins after the match and then links', () => {
    const driver = setup(null)
    playMatch(driver, 'never')
    driver.join('late', 'Latecomer', { team: 'A' })
    expect(driver.view('late').me?.matchCredit).toEqual({
      played: false,
      savedTo: null,
    })
    driver.ok({
      type: 'member.link-account',
      memberId: 'late',
      accountId: 'late-acct',
      memory: EMPTY_WORD_MEMORY,
    })
    expect(driver.effects).toEqual([])
    expect(driver.view('late').me).toMatchObject({
      accountId: 'late-acct',
      matchCredit: { played: false, savedTo: null },
    })
  })

  it('shows the match as saved to a player back on a new seat after it ended', () => {
    const driver = setup(ACCOUNT)
    playMatch(driver, 'never')
    driver.ok({ type: 'member.leave', memberId: 'cy' })
    driver.join('cy2', 'Cy', { team: 'B', accountId: ACCOUNT })
    expect(driver.effects).toEqual([])
    expect(driver.view('cy2').me?.matchCredit).toEqual({
      played: true,
      savedTo: ACCOUNT,
    })
    driver.join('eve', 'Eve', { team: 'A' })
    expect(driver.view('eve').me?.matchCredit).toEqual({
      played: false,
      savedTo: null,
    })
    expect(accountEffects(driver.history, ACCOUNT).summaries).toHaveLength(1)
  })

  it('sends the summary once to a seat that signed out before the end and back in after', () => {
    const driver = setup(ACCOUNT)
    driver.pickWords()
    driver.solve('B', 'di')
    driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    link(driver, null)
    while (driver.state.phase !== 'stats') {
      if (driver.state.phase === 'word-draft') driver.pickWords()
      else driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    }
    expect(accountEffects(driver.history, ACCOUNT).summaries).toEqual([])
    expect(driver.view('cy').me?.matchCredit).toEqual({
      played: true,
      savedTo: null,
    })
    const wordsBefore = accountEffects(driver.history, ACCOUNT).words

    link(driver)
    expect(driver.effects.map((effect) => effect.type)).toEqual([
      'account.match',
    ])
    expect(accountEffects(driver.history, ACCOUNT).words).toEqual(wordsBefore)
    expect(driver.view('cy').me?.matchCredit).toEqual({
      played: true,
      savedTo: ACCOUNT,
    })
    link(driver, null)
    link(driver, 'other-acct')
    link(driver)
    expect(driver.effects).toEqual([])
    expect(accountEffects(driver.history, ACCOUNT).summaries).toHaveLength(1)
  })

  it('starts a rematch with every account member already credited', () => {
    const driver = setup(null)
    playMatch(driver, 'stats')
    driver.ok({ type: 'match.rematch', actorId: 'ana', mode: 'same-settings' })
    expect(driver.state.match?.number).toBe(2)
    expect(driver.state.match?.creditedMemberIds).toEqual(['cy'])
    link(driver)
    expect(driver.effects).toEqual([])
  })
})

function practice(): RoomDriver {
  const driver = new RoomDriver({ seed: 21 })
  driver.join('pat', 'Pat', { team: 'A', accountId: 'pat-acct' })
  driver.ok({ type: 'lobby.add-bot', actorId: 'pat', team: 'A' })
  driver.ok({ type: 'lobby.add-bot', actorId: 'pat', team: 'B' })
  driver.ok({ type: 'lobby.add-bot', actorId: 'pat', team: 'B' })
  driver.settings('pat', { rounds: 4, showdown: false })
  driver.ok({ type: 'match.start', actorId: 'pat' })
  return driver
}

function pickFor(driver: RoomDriver, team: 'A' | 'B'): void {
  if (driver.state.phase !== 'word-draft') return
  const teamRound = driver.teamRound(team)
  if (teamRound.chosenWordId !== null) return
  driver.ok({
    type: 'draft.select',
    actorId: teamRound.drawerId,
    wordId: teamRound.options[0]!.wordId,
  })
}

function runUntilIdle(driver: RoomDriver, untilMs: number): void {
  for (let step = 0; step < 2_000; step += 1) {
    const next = getNextWakeAtMs(driver.state)
    if (next === null || next > untilMs) break
    driver.advanceTo(Math.max(next, driver.now))
  }
  driver.advanceTo(untilMs)
}

describe('play nobody was there for', () => {
  it('abandons a practice match a minute after the only human closed the tab', () => {
    const driver = practice()
    driver.advanceBy(2_000)
    driver.ok({ type: 'member.presence', memberId: 'pat', connected: false })
    const droppedAt = driver.now
    runUntilIdle(driver, droppedAt + 4 * 60_000)
    expect(driver.state.phase).toBe('lobby')
    expect(driver.state.match).toMatchObject({
      abandoned: true,
      endedAtMs: droppedAt + ABANDON_MATCH_WITHOUT_HUMANS_AFTER_MS,
      completedRounds: 0,
    })
    expect(driver.state.bots.schedule).toEqual([])
    expect(getNextWakeAtMs(driver.state)).toBeNull()
    expect(
      driver.history.filter((effect) => effect.type.startsWith('account.')),
    ).toEqual([])

    driver.ok({ type: 'member.presence', memberId: 'pat', connected: true })
    driver.ok({ type: 'match.start', actorId: 'pat' })
    expect(driver.state.match?.number).toBe(2)
  })

  it('keeps the practice match going for a human who comes back in time', () => {
    const driver = practice()
    driver.ok({ type: 'member.presence', memberId: 'pat', connected: false })
    driver.advanceBy(ABANDON_MATCH_WITHOUT_HUMANS_AFTER_MS - 1_000)
    driver.ok({ type: 'member.presence', memberId: 'pat', connected: true })
    runUntilIdle(driver, driver.now + 10 * 60_000)
    expect(driver.state.phase).toBe('stats')
    const { summaries } = accountEffects(driver.history, 'pat-acct')
    expect(summaries).toHaveLength(1)
  })

  it('abandons at once when every human has left', () => {
    const driver = setup(ACCOUNT)
    driver.pickWords()
    for (const memberId of ['ana', 'ben', 'cy', 'di']) {
      driver.ok({ type: 'member.leave', memberId })
    }
    expect(driver.state.phase).toBe('lobby')
    expect(driver.state.match?.abandoned).toBe(true)
    expect(accountEffects(driver.history, ACCOUNT)).toEqual({
      words: [],
      summaries: [],
    })
  })

  it('records no drew, offered, or missed for a round someone was away for', () => {
    const driver = setup(ACCOUNT)
    driver.ok({ type: 'member.presence', memberId: 'cy', connected: false })
    driver.ok({ type: 'member.presence', memberId: 'di', connected: false })
    pickFor(driver, 'A')
    expect(driver.state.phase).toBe('word-draft')
    driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    expect(driver.teamRound('B')).toMatchObject({
      drawerId: 'cy',
      chosenBy: 'auto',
    })
    driver.solve('A')
    driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    expect(driver.state.phase).toBe('round-results')
    expect(driver.state.match!.round!.absentIds).toEqual(['cy', 'di'])
    expect(accountEffects(driver.history, ACCOUNT).words).toEqual([])
    expect(driver.state.match!.stats.cy!.roundsDrawn).toBe(0)

    driver.ok({ type: 'member.presence', memberId: 'cy', connected: true })
    driver.ok({ type: 'member.presence', memberId: 'di', connected: true })
    driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    driver.pickWords()
    driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    expect(
      accountEffects(driver.history, ACCOUNT).words.map((event) => event.role),
    ).toEqual(['missed'])
  })

  it('counts no showdown card as drawn by a drawer who was away for all of it', () => {
    const driver = setup(ACCOUNT)
    for (let round = 1; round <= 2; round += 1) {
      driver.pickWords()
      driver.advanceTo(driver.state.phaseDeadlineAtMs!)
      if (round === 2) {
        driver.ok({ type: 'member.presence', memberId: 'cy', connected: false })
      }
      driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    }
    expect(driver.state.phase).toBe('showdown')
    const presentDrawer = driver.state.match!.showdown!.teams.A.drawerId!
    expect(driver.state.match!.showdown!.teams.B.drawerId).toBe('cy')

    driver.advanceTo(driver.state.match!.showdown!.deadlineAtMs)
    expect(driver.state.phase).toBe('stats')
    expect(driver.state.match!.showdown!.teams.B.results).toMatchObject([
      { drawerId: 'cy', guesserId: null, drawerAbsent: true },
    ])
    expect(driver.state.match!.stats.cy!.showdownCardsDrawn).toBe(0)
    expect(driver.state.match!.stats[presentDrawer]!.showdownCardsDrawn).toBe(1)
  })

  it('sends no match summary to someone who was away for the whole match', () => {
    const driver = setup(ACCOUNT)
    driver.ok({
      type: 'member.link-account',
      memberId: 'ana',
      accountId: 'ana-acct',
      memory: EMPTY_WORD_MEMORY,
    })
    driver.ok({ type: 'member.presence', memberId: 'cy', connected: false })
    while (driver.state.phase !== 'stats') {
      if (driver.state.phase === 'word-draft') {
        pickFor(driver, 'A')
        if (driver.teamRound('B').drawerId !== 'cy') pickFor(driver, 'B')
      }
      driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    }
    expect(accountEffects(driver.history, ACCOUNT)).toEqual({
      words: [],
      summaries: [],
    })
    expect(driver.view('cy').me?.matchCredit).toEqual({
      played: false,
      savedTo: null,
    })
    expect(accountEffects(driver.history, 'ana-acct').summaries).toHaveLength(1)
    expect(driver.view('ana').me?.matchCredit).toEqual({
      played: true,
      savedTo: 'ana-acct',
    })
  })
})
