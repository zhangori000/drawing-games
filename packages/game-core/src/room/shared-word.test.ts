import { describe, expect, it } from 'vitest'

import type { TeamId, TeamScores } from '../types'
import {
  DEFAULT_ROOM_SETTINGS,
  type RoomSettings,
  type SharedWordPicker,
} from './settings'
import { chooseWordPicker } from './shared-word'
import { customWordList, RoomDriver, startHumanRoom } from './test-driver'
import type { RoundState } from './types'

/** A started 2v2 room (Ana/Ben on Team 1, Cy/Di on Team 2) with one shared word. */
function sharedRoom(settings: Partial<RoomSettings> = {}): RoomDriver {
  return startHumanRoom({
    settings: {
      sharedWord: true,
      rounds: 4,
      showdown: false,
      customWordsMode: 'only',
      customWords: customWordList(40),
      packIds: [],
      ...settings,
    },
  })
}

/** Ends the live round at its deadlines and opens the next word draft. */
function nextRound(driver: RoomDriver): void {
  if (driver.state.phase === 'word-draft') driver.pickWords()
  driver.advanceTo(driver.state.phaseDeadlineAtMs!)
  expect(driver.state.phase).toBe('round-results')
  driver.advanceTo(driver.state.phaseDeadlineAtMs!)
  expect(driver.state.phase).toBe('word-draft')
}

function picker(driver: RoomDriver): TeamId | undefined {
  return driver.state.match?.round?.wordPicker
}

function scores(A: number, B: number): TeamScores {
  return { A, B }
}

function pickedBefore(...teams: TeamId[]): RoundState[] {
  return teams.map((team) => ({ wordPicker: team }) as RoundState)
}

describe('chooseWordPicker', () => {
  const settings = (sharedWordPicker: SharedWordPicker): RoomSettings => ({
    ...DEFAULT_ROOM_SETTINGS,
    sharedWordPicker,
  })

  it('is off when each team picks its own word, and in rooms saved before the setting', () => {
    const off = { ...DEFAULT_ROOM_SETTINGS, sharedWord: false }
    expect(chooseWordPicker(off, scores(0, 0), [])).toBeUndefined()
    const { sharedWord: _absent, ...older } = DEFAULT_ROOM_SETTINGS
    expect(
      chooseWordPicker(older as RoomSettings, scores(0, 0), []),
    ).toBeUndefined()
  })

  it('defaults to on, with the team that is behind picking', () => {
    expect(DEFAULT_ROOM_SETTINGS).toMatchObject({
      sharedWord: true,
      sharedWordPicker: 'trailing',
    })
  })

  it('trailing: the team behind picks', () => {
    expect(chooseWordPicker(settings('trailing'), scores(80, 120), [])).toBe(
      'A',
    )
    expect(
      chooseWordPicker(
        settings('trailing'),
        scores(120, 80),
        pickedBefore('B'),
      ),
    ).toBe('B')
  })

  it('leading: the team ahead picks', () => {
    expect(chooseWordPicker(settings('leading'), scores(80, 120), [])).toBe('B')
    expect(
      chooseWordPicker(settings('leading'), scores(120, 80), pickedBefore('A')),
    ).toBe('A')
  })

  it('a tie goes to the team that did not pick the previous shared word; Team 1 picks first', () => {
    for (const mode of ['trailing', 'leading', 'alternate'] as const) {
      expect(chooseWordPicker(settings(mode), scores(0, 0), [])).toBe('A')
      expect(
        chooseWordPicker(settings(mode), scores(90, 90), pickedBefore('A')),
      ).toBe('B')
      expect(
        chooseWordPicker(
          settings(mode),
          scores(90, 90),
          pickedBefore('A', 'B'),
        ),
      ).toBe('A')
    }
  })

  it('alternate ignores the score', () => {
    expect(
      chooseWordPicker(
        settings('alternate'),
        scores(0, 140),
        pickedBefore('B'),
      ),
    ).toBe('A')
    expect(
      chooseWordPicker(
        settings('alternate'),
        scores(140, 0),
        pickedBefore('A'),
      ),
    ).toBe('B')
  })

  it('looks past rounds played with each team picking its own word', () => {
    const history = [
      ...pickedBefore('B'),
      { teams: {} } as unknown as RoundState,
    ]
    expect(chooseWordPicker(settings('trailing'), scores(0, 0), history)).toBe(
      'A',
    )
  })
})

describe('one word for both teams', () => {
  it('deals cards only to the picker, and the other drawer waits for the pick', () => {
    const driver = sharedRoom()
    expect(picker(driver)).toBe('A')
    expect(driver.teamRound('A').options).toHaveLength(3)
    expect(driver.teamRound('B').options).toEqual([])

    const waiting = driver.drawer('B')
    expect(driver.view(waiting).round).toMatchObject({
      wordPicker: 'A',
      mine: { amDrawer: true, options: [], chosen: false, word: null },
    })
    const card = driver.teamRound('A').options[0]!
    expect(
      driver.fail({
        type: 'draft.select',
        actorId: waiting,
        wordId: card.wordId,
      }).message,
    ).toBe("Team 1's drawer picks the word for both teams this round.")
    expect(
      driver.fail({
        type: 'draft.replace',
        actorId: waiting,
        wordId: card.wordId,
        reason: 'seen-before',
      }).message,
    ).toBe("Team 1's drawer picks the word for both teams this round.")
  })

  it("hands the picker's card to the other team and starts drawing", () => {
    const driver = sharedRoom()
    const card = driver.teamRound('A').options[1]!
    driver.ok({
      type: 'draft.select',
      actorId: driver.drawer('A'),
      wordId: card.wordId,
    })

    expect(driver.state.phase).toBe('drawing')
    expect(driver.teamRound('A')).toMatchObject({
      chosenWordId: card.wordId,
      chosenBy: 'drawer',
    })
    expect(driver.teamRound('B')).toMatchObject({
      options: [card],
      chosenWordId: card.wordId,
      chosenBy: 'shared',
    })
    expect(driver.view(driver.drawer('B')).round?.mine?.word).toMatchObject({
      term: card.term,
      autoPicked: false,
    })
    // Guessers on both teams still have to guess it.
    expect(driver.view(driver.guesser('A')).round?.mine?.word).toBeNull()
    expect(driver.view(driver.guesser('B')).round?.mine?.word).toBeNull()
    // One drawn word for the room's no-repeat memory.
    expect(
      driver.state.wordMemory.usedWordIds.filter((id) => id === card.wordId),
    ).toHaveLength(1)
  })

  it('never shows the picker’s cards to the other team’s guessers, so both teams keep their clues', () => {
    const driver = sharedRoom({
      opponentDraftVisibility: 'options-and-actions',
    })
    const card = driver.teamRound('A').options[0]!
    driver.ok({
      type: 'draft.replace',
      actorId: driver.drawer('A'),
      wordId: card.wordId,
      reason: 'unknown-definition',
    })
    expect(driver.view(driver.guesser('B')).round?.opponent).toMatchObject({
      options: null,
      actions: [{ reason: 'unknown-definition' }],
    })
    // Team 2's drawer watches the pick (they will draw it anyway).
    expect(
      driver.view(driver.drawer('B')).round?.opponent?.options,
    ).toHaveLength(3)
    expect(driver.view(driver.guesser('A')).round?.mine?.options).toBeNull()

    driver.pickWords('hard')
    const word = driver
      .teamRound('A')
      .options.find(
        (option) => option.wordId === driver.teamRound('A').chosenWordId,
      )!
    for (const team of ['A', 'B'] as const) {
      expect(driver.view(driver.guesser(team)).round?.mine).toMatchObject({
        difficulty: word.difficulty,
        word: null,
      })
    }
  })

  it('picks for the picker at the deadline and hands the card over', () => {
    const driver = sharedRoom()
    driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    expect(driver.state.phase).toBe('drawing')
    expect(driver.teamRound('A').chosenBy).toBe('auto')
    expect(driver.teamRound('B')).toMatchObject({
      chosenBy: 'shared',
      chosenWordId: driver.teamRound('A').chosenWordId,
    })
    expect(driver.view(driver.drawer('A')).round?.mine?.word?.autoPicked).toBe(
      true,
    )
    // The other drawer did not run out of time: it was never their pick.
    expect(driver.view(driver.drawer('B')).round?.mine?.word?.autoPicked).toBe(
      false,
    )
  })

  it('scores each team on its own clock with the same difficulty multiplier', () => {
    const driver = sharedRoom({
      customWords: customWordList(40).map((word) => `${word}|hard`),
    })
    driver.pickWords('hard')
    driver.solve('A')
    driver.now += 10_000
    driver.solve('B')
    const [a, b] = (['A', 'B'] as const).map(
      (team) => driver.teamRound(team).solution!.breakdown,
    )
    expect(a!.speedScore).toBeGreaterThan(b!.speedScore)
    for (const breakdown of [a!, b!]) {
      expect(breakdown.difficultyBonus).toBe(
        Math.round(breakdown.speedScore * 0.5),
      )
    }
  })

  it('gives the pick to the team behind, and a tie to the team that did not pick last', () => {
    const driver = sharedRoom()
    expect(picker(driver)).toBe('A')

    // Nobody solves: 0–0, so Team 2 picks (Team 1 picked last).
    nextRound(driver)
    expect(picker(driver)).toBe('B')
    expect(driver.teamRound('A').options).toEqual([])
    expect(driver.teamRound('B').options).toHaveLength(3)

    // Team 2 solves: Team 1 is behind and picks.
    driver.pickWords()
    driver.solve('B')
    nextRound(driver)
    expect(picker(driver)).toBe('A')

    // Team 1 is still behind, so Team 1 picks again.
    nextRound(driver)
    expect(picker(driver)).toBe('A')
  })

  it('follows the leading and alternate settings', () => {
    for (const [mode, expected] of [
      ['trailing', 'A'],
      ['leading', 'B'],
      ['alternate', 'B'],
    ] as const) {
      const driver = sharedRoom({ sharedWordPicker: mode })
      driver.pickWords()
      driver.solve('B')
      nextRound(driver)
      expect(picker(driver), mode).toBe(expected)
    }
  })

  it('hands the picker’s cards to a teammate when the picker leaves mid-draft', () => {
    const driver = sharedRoom()
    const cards = driver.teamRound('A').options
    driver.ok({ type: 'member.leave', memberId: 'ana' })
    expect(driver.drawer('A')).toBe('ben')
    expect(driver.teamRound('A').options).toEqual(cards)
    driver.ok({
      type: 'draft.select',
      actorId: 'ben',
      wordId: cards[2]!.wordId,
    })
    expect(driver.state.phase).toBe('drawing')
    expect(driver.teamRound('B').chosenWordId).toBe(cards[2]!.wordId)
  })

  it("shows the picker's highlighted card to the other drawer only, live", () => {
    const driver = sharedRoom()
    const cards = driver.teamRound('A').options
    const watcher = driver.drawer('B')
    const highlight = (wordId: string | null) =>
      driver.ok({ type: 'draft.highlight', actorId: 'ana', wordId })
    const watched = () =>
      driver
        .view(watcher)
        .round?.opponent?.options?.map((option) => option.highlighted)

    expect(driver.view(watcher).round?.opponent?.options).toEqual(
      cards.map((card) => ({
        term: card.term,
        difficulty: card.difficulty,
        unrated: card.unrated === true,
        highlighted: false,
      })),
    )
    highlight(cards[1]!.wordId)
    expect(watched()).toEqual([false, true, false])
    expect(driver.view('ana').round?.mine?.highlightedWordId).toBe(
      cards[1]!.wordId,
    )
    highlight(cards[2]!.wordId)
    expect(watched()).toEqual([false, false, true])
    highlight(null)
    expect(watched()).toEqual([false, false, false])

    // Nobody else sees the cards or the highlight: the waiting team's
    // guessers are guessing this word, and the picker's own guessers too.
    highlight(cards[0]!.wordId)
    const guesserB = driver.guesser('B')
    expect(driver.view(guesserB).round?.opponent?.options).toBeNull()
    expect(driver.view(guesserB).round?.mine?.options).toBeNull()
    expect(driver.view('ben').round?.mine).toMatchObject({
      options: null,
      highlightedWordId: null,
    })
    expect(driver.view('ben').round?.opponent?.options).toBeNull()
    expect(driver.view(watcher).round?.mine?.highlightedWordId).toBeNull()
  })

  it('refuses a highlight from anyone but the picker, for a card they do not hold, and without a shared word', () => {
    const driver = sharedRoom()
    const card = driver.teamRound('A').options[0]!
    expect(
      driver.fail({
        type: 'draft.highlight',
        actorId: driver.drawer('B'),
        wordId: card.wordId,
      }).message,
    ).toBe("Team 1's drawer picks the word for both teams this round.")
    expect(
      driver.fail({ type: 'draft.highlight', actorId: 'ana', wordId: 'nope' })
        .message,
    ).toBe('That word is not one of your cards.')
    expect(
      driver.fail({ type: 'draft.highlight', actorId: 'ben', wordId: null })
        .message,
    ).toBe('Only the drawer picks the word.')

    const own = sharedRoom({ sharedWord: false })
    expect(
      own.fail({
        type: 'draft.highlight',
        actorId: 'ana',
        wordId: own.teamRound('A').options[0]!.wordId,
      }).message,
    ).toBe('Cards are only highlighted for a shared word.')
  })

  it('locks in the highlighted card when the draft clock runs out', () => {
    const driver = sharedRoom()
    const card = driver.teamRound('A').options[2]!
    driver.ok({ type: 'draft.highlight', actorId: 'ana', wordId: card.wordId })
    driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    expect(driver.state.phase).toBe('drawing')
    expect(driver.teamRound('A')).toMatchObject({
      chosenWordId: card.wordId,
      chosenBy: 'auto',
    })
    expect(driver.teamRound('B').chosenWordId).toBe(card.wordId)
  })

  it('clears the highlight when that card is swapped or the picker hands the turn over', () => {
    const driver = sharedRoom()
    const cards = driver.teamRound('A').options
    driver.ok({
      type: 'draft.highlight',
      actorId: 'ana',
      wordId: cards[0]!.wordId,
    })
    driver.ok({
      type: 'draft.replace',
      actorId: 'ana',
      wordId: cards[0]!.wordId,
      reason: 'seen-before',
    })
    expect(driver.teamRound('A').highlightedWordId).toBeNull()

    driver.ok({
      type: 'draft.highlight',
      actorId: 'ana',
      wordId: cards[1]!.wordId,
    })
    driver.ok({ type: 'member.leave', memberId: 'ana' })
    expect(driver.drawer('A')).toBe('ben')
    expect(driver.teamRound('A').highlightedWordId).toBeNull()
    expect(driver.view('ben').round?.mine?.highlightedWordId).toBeNull()
  })

  it('lets each team pick its own word when the host turns it off', () => {
    const driver = sharedRoom({ sharedWord: false })
    expect(picker(driver)).toBeUndefined()
    expect(driver.view('cy').round?.wordPicker).toBeNull()
    expect(driver.teamRound('B').options).toHaveLength(3)
    driver.pickWords()
    expect(driver.teamRound('A').chosenWordId).not.toBe(
      driver.teamRound('B').chosenWordId,
    )
  })

  it('refuses an unknown picker setting', () => {
    const driver = new RoomDriver()
    driver.join('ana', 'Ana', { team: 'A' })
    expect(
      driver.fail({
        type: 'lobby.update-settings',
        actorId: 'ana',
        patch: { sharedWordPicker: 'random' as SharedWordPicker },
      }).message,
    ).toBe('Unknown word picker.')
    driver.settings('ana', { sharedWord: true, sharedWordPicker: 'leading' })
    expect(driver.view('ana').settings).toMatchObject({
      sharedWord: true,
      sharedWordPicker: 'leading',
    })
  })
})

describe('practice bots with one shared word', () => {
  function soloRoom(): RoomDriver {
    const driver = new RoomDriver({ seed: 3, sharedWord: true })
    driver.join('solo', 'Solo', { team: 'A' })
    driver.ok({ type: 'lobby.add-bot', actorId: 'solo', team: 'A' })
    driver.ok({ type: 'lobby.add-bot', actorId: 'solo', team: 'B' })
    driver.ok({ type: 'lobby.add-bot', actorId: 'solo', team: 'B' })
    driver.settings('solo', {
      rounds: 2,
      showdown: false,
      sharedWordPicker: 'alternate',
    })
    driver.ok({ type: 'match.start', actorId: 'solo' })
    return driver
  }

  it('bots wait for a human picker, and a bot picker picks for both teams', () => {
    const driver = soloRoom()
    // Round 1: Team 1's human drawer picks; Team 2's bots wait.
    expect(picker(driver)).toBe('A')
    expect(driver.drawer('A')).toBe('solo')
    driver.advanceBy(5_000)
    expect(driver.state.phase).toBe('word-draft')
    expect(driver.teamRound('B').chosenWordId).toBeNull()
    driver.pickWords()
    expect(driver.teamRound('B').chosenBy).toBe('shared')

    // Round 2 (alternate): Team 2's bot drawer picks for both teams.
    for (
      let step = 0;
      step < 500 && driver.state.phase !== 'word-draft';
      step++
    )
      driver.wake()
    expect(driver.state.phase).toBe('word-draft')
    expect(picker(driver)).toBe('B')
    for (let step = 0; step < 10 && driver.state.phase === 'word-draft'; step++)
      driver.wake()
    expect(driver.state.phase).toBe('drawing')
    expect(driver.teamRound('B').chosenBy).toBe('drawer')
    expect(driver.teamRound('A')).toMatchObject({
      chosenBy: 'shared',
      chosenWordId: driver.teamRound('B').chosenWordId,
    })
  })

  it('a bot picker marks its card before locking it in, as a person would', () => {
    const driver = soloRoom()
    driver.pickWords()
    for (
      let step = 0;
      step < 500 && driver.state.phase !== 'word-draft';
      step++
    )
      driver.wake()
    expect(picker(driver)).toBe('B')
    expect(driver.teamRound('B').highlightedWordId ?? null).toBeNull()

    // First the cards the other drawer gets to watch, still unlocked: the
    // bot goes from one card to another before it settles...
    const looks: (string | null | undefined)[] = []
    for (let step = 0; step < 10; step++) {
      driver.wake()
      if (driver.state.phase !== 'word-draft') break
      looks.push(driver.teamRound('B').highlightedWordId)
      expect(driver.teamRound('B').chosenWordId).toBeNull()
    }
    expect(looks.length).toBeGreaterThanOrEqual(2)
    const cards = driver.teamRound('B').options.map((option) => option.wordId)
    for (const [index, look] of looks.entries()) {
      expect(cards).toContain(look)
      if (index > 0) expect(look).not.toBe(looks[index - 1])
    }
    const considered = looks.at(-1)

    // ...then the last card it marked, for both teams.
    expect(driver.state.phase).toBe('drawing')
    expect(driver.teamRound('B').chosenWordId).toBe(considered)
    expect(driver.teamRound('A').chosenWordId).toBe(considered)
  })
})
