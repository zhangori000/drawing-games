import { getAllPlayableWords } from '@drawing-games/word-bank'
import { describe, expect, it } from 'vitest'

import type { RoomSettings } from './settings'
import { customWordList, RoomDriver } from './test-driver'
import { roomPool } from './words'

interface DraftLog {
  checkedDrafts: number
}

/**
 * Plays every round with the given drawer behavior and checks, at each
 * draft, that the teams never share cards and no drawer is offered a word
 * from their avoid memory.
 */
function playMatch(driver: RoomDriver, log: DraftLog): void {
  let lastRound = 0
  while (driver.state.phase !== 'stats') {
    if (driver.state.phase === 'word-draft') {
      const round = driver.state.match!.round!
      if (round.number !== lastRound) {
        lastRound = round.number
        const a = round.teams.A.options.map((option) => option.wordId)
        const b = round.teams.B.options.map((option) => option.wordId)
        expect(a.filter((id) => b.includes(id))).toEqual([])
        for (const team of ['A', 'B'] as const) {
          const teamRound = round.teams[team]
          const drawer = driver.state.members.find(
            (member) => member.id === teamRound.drawerId,
          )!
          const avoided = new Set(drawer.memory.avoid)
          expect(
            teamRound.options.filter((option) => avoided.has(option.wordId)),
          ).toEqual([])
        }
        log.checkedDrafts += 1
      }
      driver.pickWords()
    } else {
      driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    }
  }
}

function room(
  settings: Partial<RoomSettings>,
  memory?: (index: number) => string[],
): RoomDriver {
  const driver = new RoomDriver({ seed: 99 })
  const names = ['Ana', 'Ben', 'Cy', 'Di']
  names.forEach((name, index) => {
    driver.join(name.toLowerCase(), name, {
      team: index < 2 ? 'A' : 'B',
      memory: { avoid: memory?.(index) ?? [], soft: [] },
    })
  })
  driver.settings('ana', settings)
  driver.readyAll()
  driver.ok({ type: 'match.start', actorId: 'ana' })
  return driver
}

/** Each drawer picks their first card the room has never drawn, if any. */
function pickNeverDrawn(driver: RoomDriver): void {
  for (const team of ['A', 'B'] as const) {
    if (driver.state.phase !== 'word-draft') return
    const teamRound = driver.teamRound(team)
    if (teamRound.chosenWordId !== null) continue
    const options = driver.view(teamRound.drawerId).round!.mine!.options!
    const pick = options.find((option) => !option.drawnBefore) ?? options[0]!
    driver.ok({
      type: 'draft.select',
      actorId: teamRound.drawerId,
      wordId: pick.wordId,
    })
  }
}

function chosenWordsOf(driver: RoomDriver): string[] {
  return driver.state.match!.history.flatMap((round) => [
    round.teams.A.chosenWordId!,
    round.teams.B.chosenWordId!,
  ])
}

describe('anti-repeat word memory', () => {
  it('never repeats a chosen word across 8 rounds and a rematch (custom pool)', () => {
    const words = customWordList(80)
    const pool = words.map((word) => `custom/${word}`)
    const driver = room(
      {
        rounds: 8,
        showdown: false,
        customWordsMode: 'only',
        customWords: words,
        packIds: [],
      },
      // Each player has already drawn a different slice of the pool.
      (index) => pool.slice(index * 10, index * 10 + 10),
    )
    const log: DraftLog = { checkedDrafts: 0 }
    playMatch(driver, log)
    const first = chosenWordsOf(driver)
    driver.ok({ type: 'match.rematch', actorId: 'ana', mode: 'same-settings' })
    playMatch(driver, log)
    const all = [...first, ...chosenWordsOf(driver)]
    expect(all).toHaveLength(32)
    expect(new Set(all).size).toBe(32)
    expect(log.checkedDrafts).toBe(16)
    expect(driver.state.wordMemory.usedWordIds).toEqual(all)
  })

  it('never repeats with the default curated packs either', () => {
    const driver = room({ rounds: 8, showdown: false })
    const poolSize = roomPool(driver.state.settings).length
    const log: DraftLog = { checkedDrafts: 0 }
    playMatch(driver, log)
    const first = chosenWordsOf(driver)
    driver.ok({ type: 'match.rematch', actorId: 'ana', mode: 'same-settings' })
    playMatch(driver, log)
    const all = [...first, ...chosenWordsOf(driver)]
    if (poolSize >= all.length + 12) expect(new Set(all).size).toBe(all.length)
  })

  it('deals one easy, one medium, and one hard card by default', () => {
    const driver = room({ rounds: 8, showdown: false })
    const pool = roomPool(driver.state.settings)
    const hasEach = ['easy', 'medium', 'hard'].every((difficulty) =>
      pool.some((word) => word.difficulty === difficulty),
    )
    expect(hasEach).toBe(true)
    while (driver.state.phase !== 'stats') {
      if (driver.state.phase === 'word-draft') {
        for (const team of ['A', 'B'] as const) {
          expect(
            driver.teamRound(team).options.map((option) => option.difficulty),
          ).toEqual(['easy', 'medium', 'hard'])
          expect(
            driver
              .view(driver.drawer(team))
              .round?.mine?.options?.map((o) => o.scoreMultiplier),
          ).toEqual([1, 1.25, 1.5])
        }
        driver.pickWords()
      } else {
        driver.advanceTo(driver.state.phaseDeadlineAtMs!)
      }
    }
  })

  it('never offers the drawer avoid memory from an account, even when most of the pool', () => {
    const curated = getAllPlayableWords()
    const driver = room({ rounds: 4, showdown: false }, (index) =>
      index === 0
        ? curated
            .filter((_, wordIndex) => wordIndex % 3 !== 0)
            .map((word) => word.id)
        : [],
    )
    const log: DraftLog = { checkedDrafts: 0 }
    playMatch(driver, log)
    expect(log.checkedDrafts).toBe(4)
  })

  it('does not offer replaced words or the other team cards again in the round', () => {
    const words = customWordList(30)
    const driver = room({
      customWordsMode: 'only',
      customWords: words,
      packIds: [],
      replacementsPerDrawer: 5,
    })
    const replaced: string[] = []
    for (let swap = 0; swap < 5; swap += 1) {
      const option = driver.teamRound('A').options[0]!
      replaced.push(option.wordId)
      driver.ok({
        type: 'draft.replace',
        actorId: 'ana',
        wordId: option.wordId,
        reason: 'seen-before',
      })
      const live = driver.teamRound('A').options.map((entry) => entry.wordId)
      expect(live.filter((id) => replaced.includes(id))).toEqual([])
      const other = driver.teamRound('B').options.map((entry) => entry.wordId)
      expect(live.filter((id) => other.includes(id))).toEqual([])
    }
  })

  it('never swaps in the other team cards, even on the smallest custom list', () => {
    // 6 words, 3 cards each: every word is on a hand, so a swap has nothing
    // to offer but the other team's cards (one of them its locked answer).
    for (let seed = 1; seed <= 40; seed += 1) {
      const driver = new RoomDriver({ seed })
      for (const [id, team] of [
        ['ana', 'A'],
        ['ben', 'A'],
        ['cy', 'B'],
        ['di', 'B'],
      ] as const) {
        driver.join(id, id, { team })
      }
      driver.settings('ana', {
        customWordsMode: 'only',
        customWords: customWordList(6),
        packIds: [],
        wordChoiceCount: 3,
        replacementsPerDrawer: 1,
      })
      driver.readyAll()
      driver.ok({ type: 'match.start', actorId: 'ana' })
      const b = driver.teamRound('B')
      driver.ok({
        type: 'draft.select',
        actorId: b.drawerId,
        wordId: b.options[0]!.wordId,
      })
      const a = driver.teamRound('A')
      const error = driver.fail({
        type: 'draft.replace',
        actorId: a.drawerId,
        wordId: a.options[0]!.wordId,
        reason: 'seen-before',
      })
      expect(error.message).toBe('There are no other words left to swap in.')
      expect(driver.teamRound('A').options).toEqual(a.options)
      expect(driver.teamRound('A').replacements).toEqual([])
    }

    // One spare word: the swap gets exactly that one.
    const words = customWordList(7)
    const driver = room({
      customWordsMode: 'only',
      customWords: words,
      packIds: [],
      wordChoiceCount: 3,
      replacementsPerDrawer: 2,
    })
    const dealt = new Set(
      (['A', 'B'] as const).flatMap((team) =>
        driver.teamRound(team).options.map((option) => option.wordId),
      ),
    )
    const first = driver.teamRound('A').options[0]!
    driver.ok({
      type: 'draft.replace',
      actorId: 'ana',
      wordId: first.wordId,
      reason: 'unknown-definition',
    })
    const swapped = driver.teamRound('A').options[0]!
    expect(dealt.has(swapped.wordId)).toBe(false)
    // The replaced word never comes back this round, so nothing is left.
    expect(
      driver.fail({
        type: 'draft.replace',
        actorId: 'ana',
        wordId: swapped.wordId,
        reason: 'seen-before',
      }).message,
    ).toBe('There are no other words left to swap in.')
  })

  it('relaxes gracefully on a tiny pool, bringing back the oldest words', () => {
    const words = customWordList(8)
    const driver = room({
      rounds: 6,
      showdown: false,
      customWordsMode: 'only',
      customWords: words,
      packIds: [],
      wordChoiceCount: 2,
    })
    const dealt: { A: string[]; B: string[]; drawn: Set<string> }[] = []
    let lastRound = 0
    while (driver.state.phase !== 'stats') {
      const round = driver.state.match?.round
      if (driver.state.phase === 'word-draft' && round!.number !== lastRound) {
        lastRound = round!.number
        dealt.push({
          A: round!.teams.A.options.map((option) => option.wordId),
          B: round!.teams.B.options.map((option) => option.wordId),
          drawn: new Set(driver.state.wordMemory.usedWordIds),
        })
      }
      if (driver.state.phase === 'word-draft') pickNeverDrawn(driver)
      else driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    }
    expect(dealt).toHaveLength(6)
    const all = chosenWordsOf(driver)
    expect(all).toHaveLength(12)
    // Rounds 1–3 draw 6 different words, leaving 2 never drawn for round 4:
    // one for each hand, each completed by one of the least recently drawn
    // words (round 1's), so all 8 get drawn by the end of round 4.
    expect(new Set(all.slice(0, 6)).size).toBe(6)
    const round4 = dealt[3]!
    for (const team of ['A', 'B'] as const) {
      const fresh = round4[team].filter((id) => !round4.drawn.has(id))
      expect(fresh).toHaveLength(1)
      const repeat = round4[team].find((id) => round4.drawn.has(id))!
      expect(all.slice(0, 2)).toContain(repeat)
    }
    expect(new Set(all.slice(0, 8)).size).toBe(8)
  })

  it('never repeats 16 custom words over 6 rounds, whatever card is picked', () => {
    for (const pick of ['first', 'last'] as const) {
      const driver = room({
        rounds: 6,
        showdown: false,
        customWordsMode: 'only',
        customWords: customWordList(16),
        packIds: [],
      })
      expect(driver.state.settings.wordChoiceCount).toBe(3)
      while (driver.state.phase !== 'stats') {
        if (driver.state.phase === 'word-draft') {
          for (const team of ['A', 'B'] as const) {
            const teamRound = driver.teamRound(team)
            if (teamRound.chosenWordId !== null) continue
            const options = driver.view(teamRound.drawerId).round!.mine!
              .options!
            // Every card dealt this match is one the room never drew.
            expect(options.filter((option) => option.drawnBefore)).toEqual([])
            driver.ok({
              type: 'draft.select',
              actorId: teamRound.drawerId,
              wordId: (pick === 'first' ? options[0] : options.at(-1))!.wordId,
            })
          }
        } else {
          driver.advanceTo(driver.state.phaseDeadlineAtMs!)
        }
      }
      const all = chosenWordsOf(driver)
      expect(all).toHaveLength(12)
      expect(new Set(all).size).toBe(12)
    }
  })

  it('shares the last never-drawn words between both hands, and marks drawn cards', () => {
    // Six words, three cards: round 2 has four never-drawn words for six
    // cards, so each hand gets two fresh cards and one drawn one, instead of
    // Team 1 taking three and Team 2 getting two drawn cards.
    const driver = room({
      rounds: 2,
      showdown: false,
      customWordsMode: 'only',
      customWords: customWordList(6),
      packIds: [],
    })
    driver.pickWords()
    driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    expect(driver.state.match!.round!.number).toBe(2)
    const drawn = new Set(chosenWordsOf(driver))
    expect(drawn.size).toBe(2)
    for (const team of ['A', 'B'] as const) {
      const options = driver.view(driver.drawer(team)).round!.mine!.options!
      expect(options.filter((option) => option.drawnBefore)).toHaveLength(1)
      for (const option of options) {
        expect(drawn.has(option.wordId)).toBe(option.drawnBefore)
      }
    }
  })

  it('never starves the hand dealt second of never-drawn words (host list)', () => {
    // The playtest list: three words never drawn by the rematch's round 2.
    const words = [
      'birthday cake|easy',
      "grandma's car|hard",
      'pizza night|medium',
      'Mr. Whiskers|hard',
      'garden gnome',
      'dolphins|easy',
      'bunk bed|easy',
      'snow angel|hard',
      'banana split|medium',
    ]
    const fresh = ['custom/dolphins', 'custom/mr-whiskers', 'custom/snow-angel']
    for (let seed = 1; seed <= 40; seed += 1) {
      const driver = new RoomDriver({ seed })
      for (const [index, name] of ['Ana', 'Ben', 'Cy', 'Di'].entries()) {
        driver.join(name.toLowerCase(), name, { team: index < 2 ? 'A' : 'B' })
      }
      driver.settings('ana', {
        rounds: 2,
        showdown: false,
        customWordsMode: 'only',
        customWords: words,
        packIds: [],
      })
      // The room already drew the other six words.
      driver.state = {
        ...driver.state,
        wordMemory: {
          ...driver.state.wordMemory,
          usedWordIds: roomPool(driver.state.settings)
            .map((word) => word.id)
            .filter((id) => !fresh.includes(id)),
        },
      }
      driver.readyAll()
      driver.ok({ type: 'match.start', actorId: 'ana' })
      const freshIn = (team: 'A' | 'B') =>
        driver
          .teamRound(team)
          .options.filter((option) => fresh.includes(option.wordId))
      // Round 1 (odd): Team 1 gets two of the three, Team 2 the third.
      expect(freshIn('A')).toHaveLength(2)
      expect(freshIn('B')).toHaveLength(1)
      // Balanced hands stay one easy, one medium, one hard.
      for (const team of ['A', 'B'] as const) {
        expect(
          driver
            .teamRound(team)
            .options.map((option) => option.difficulty)
            .sort(),
        ).toEqual(['easy', 'hard', 'medium'])
      }
    }
  })

  it('a bot drawer or the draft deadline picks a never-drawn card when there is one', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      for (const who of ['bot', 'deadline'] as const) {
        const driver = new RoomDriver({ seed })
        driver.join('ana', 'Ana', { team: 'A' })
        driver.ok({ type: 'lobby.add-bot', actorId: 'ana', team: 'A' })
        driver.join('cy', 'Cy', { team: 'B' })
        if (who === 'bot') {
          driver.ok({ type: 'lobby.add-bot', actorId: 'ana', team: 'B' })
        } else {
          driver.join('di', 'Di', { team: 'B' })
        }
        driver.settings('ana', {
          rounds: 4,
          showdown: false,
          customWordsMode: 'only',
          customWords: customWordList(6),
          packIds: [],
        })
        driver.readyAll()
        driver.ok({ type: 'match.start', actorId: 'ana' })
        while (driver.state.phase !== 'stats') {
          if (driver.state.phase === 'word-draft') {
            const moon = driver.teamRound('B')
            const drawer = driver.state.members.find(
              (member) => member.id === moon.drawerId,
            )!
            const drawn = new Set(driver.state.wordMemory.usedWordIds)
            const fresh = moon.options.filter((o) => !drawn.has(o.wordId))
            // Team 1 picks by hand; Team 2 is left to its bot or the deadline.
            if (driver.teamRound('A').chosenWordId === null) {
              driver.ok({
                type: 'draft.select',
                actorId: driver.drawer('A'),
                wordId: driver.teamRound('A').options[0]!.wordId,
              })
            }
            if (drawer.kind === 'human' || who === 'bot') {
              driver.advanceTo(driver.state.phaseDeadlineAtMs!)
            }
            if (driver.state.phase === 'word-draft') {
              driver.advanceTo(driver.state.phaseDeadlineAtMs!)
            }
            const chosen = driver.teamRound('B').chosenWordId!
            if (fresh.length > 0) expect(drawn.has(chosen)).toBe(false)
          } else {
            driver.advanceTo(driver.state.phaseDeadlineAtMs!)
          }
        }
      }
    }
  })

  it('warns in the lobby from which round a small list must repeat', () => {
    const driver = new RoomDriver({ seed: 3 })
    driver.join('ana', 'Ana', { team: 'A' })
    driver.join('ben', 'Ben', { team: 'A' })
    driver.join('cy', 'Cy', { team: 'B' })
    driver.join('di', 'Di', { team: 'B' })
    const lobby = () => driver.view('ben').lobby!
    // Default packs: plenty of fresh words.
    expect(lobby().repeatsFromRound).toBeNull()
    driver.settings('ana', {
      rounds: 6,
      showdown: false,
      customWordsMode: 'only',
      customWords: customWordList(16),
      packIds: [],
    })
    // 16 words; a round may deal 2 × (3 cards + 1 swap) = 8, and each round
    // draws 2: rounds 1–5 always have 8 fresh words, round 6 has 6.
    expect(lobby()).toMatchObject({ unusedWordCount: 16, repeatsFromRound: 6 })
    driver.settings('ana', { rounds: 4 })
    expect(lobby().repeatsFromRound).toBeNull()
    driver.settings('ana', { customWords: customWordList(7), rounds: 2 })
    expect(lobby().repeatsFromRound).toBe(1)
    // After a match, the room's drawn words count against the next one.
    driver.settings('ana', { customWords: customWordList(18), rounds: 2 })
    expect(lobby().repeatsFromRound).toBeNull()
    driver.readyAll()
    driver.ok({ type: 'match.start', actorId: 'ana' })
    while (driver.state.phase !== 'stats') {
      if (driver.state.phase === 'word-draft') driver.pickWords()
      else driver.advanceTo(driver.state.phaseDeadlineAtMs!)
    }
    driver.ok({
      type: 'match.rematch',
      actorId: 'ana',
      mode: 'change-settings',
    })
    expect(lobby()).toMatchObject({ unusedWordCount: 14 })
    driver.settings('ana', { rounds: 6 })
    // 14 fresh: round 4 has 8, round 5 only 6.
    expect(lobby().repeatsFromRound).toBe(5)
  })

  it('counts plural and singular forms as one word for memory and the fresh count', () => {
    const driver = new RoomDriver({ seed: 4 })
    // Di drew the curated "dolphin" in another room (guest memory).
    const names = ['Ana', 'Ben', 'Cy', 'Di']
    names.forEach((name, index) => {
      driver.join(name.toLowerCase(), name, {
        team: index < 2 ? 'A' : 'B',
        memory: { avoid: index === 3 ? ['animals/dolphin'] : [], soft: [] },
      })
    })
    const words = [
      'birthday cake|easy',
      "grandma's car|hard",
      'pizza night|medium',
      'Mr. Whiskers|hard',
      'garden gnome',
      'dolphins|easy',
      'bunk bed|easy',
      'snow angel|hard',
      'banana split|medium',
    ]
    driver.settings('ana', {
      rounds: 2,
      showdown: false,
      customWordsMode: 'only',
      customWords: words,
      packIds: [],
    })
    expect(driver.view('ana').lobby).toMatchObject({
      poolSize: 9,
      // "dolphins" is the word Di already drew.
      freshWordCount: 8,
      unusedWordCount: 9,
    })
    // With animals on too, the custom "dolphins" is the curated "dolphin".
    driver.settings('ana', { customWordsMode: 'mix', packIds: ['animals'] })
    const pool = roomPool(driver.state.settings)
    expect(pool.some((word) => word.id === 'custom/dolphins')).toBe(false)
    expect(pool.some((word) => word.id === 'animals/dolphin')).toBe(true)

    // A room that drew "custom/cats" treats a later custom "cat" as drawn.
    const later = new RoomDriver({ seed: 4 })
    names.forEach((name, index) => {
      later.join(name.toLowerCase(), name, { team: index < 2 ? 'A' : 'B' })
    })
    later.settings('ana', {
      rounds: 2,
      showdown: false,
      customWordsMode: 'only',
      customWords: ['cats', ...customWordList(5)],
      packIds: [],
    })
    later.readyAll()
    later.ok({ type: 'match.start', actorId: 'ana' })
    // Round 1 deals all six words; whoever holds "cats" draws it.
    for (const team of ['A', 'B'] as const) {
      const teamRound = later.teamRound(team)
      const cats = teamRound.options.find((option) => option.term === 'cats')
      if (cats !== undefined) {
        later.ok({
          type: 'draft.select',
          actorId: teamRound.drawerId,
          wordId: cats.wordId,
        })
      }
    }
    while (later.state.phase !== 'stats') {
      if (later.state.phase === 'word-draft') pickNeverDrawn(later)
      else later.advanceTo(later.state.phaseDeadlineAtMs!)
    }
    const drawn = later.state.wordMemory.usedWordIds
    expect(drawn).toContain('custom/cats')
    expect(drawn).toHaveLength(4)
    later.ok({ type: 'match.rematch', actorId: 'ana', mode: 'change-settings' })
    later.settings('ana', { customWords: ['cat', ...customWordList(5)] })
    // Only two are fresh for the room: "cat" was drawn as "cats".
    expect(later.view('ana').lobby).toMatchObject({
      poolSize: 6,
      unusedWordCount: 2,
    })
  })

  it('warns in the lobby when Balanced hands would run out of a difficulty', () => {
    const driver = new RoomDriver({ seed: 3 })
    driver.join('ana', 'Ana', { team: 'A' })
    driver.join('ben', 'Ben', { team: 'B' })
    const lobby = () => driver.view('ben').lobby!
    expect(lobby().difficultyShortfall).toBeNull()
    // Phrases & Idioms alone keeps Balanced hands for a long match.
    driver.settings('ana', { packIds: ['phrases'], rounds: 8 })
    expect(lobby().difficultyShortfall).toBeNull()
    // A host list with two easy words: round 1 can deal one to each hand,
    // after that a hand may get no easy card.
    driver.settings('ana', {
      rounds: 4,
      customWordsMode: 'only',
      customWords: [
        'kite|easy',
        'sock|easy',
        ...customWordList(8).map((word, index) =>
          index % 2 === 0 ? `${word}|medium` : `${word}|hard`,
        ),
      ],
    })
    expect(lobby().difficultyShortfall).toEqual({
      difficulty: 'easy',
      fromRound: 2,
    })
    // Other mixes have no fixed slots to forecast.
    driver.settings('ana', { difficultyMix: 'mixed' })
    expect(lobby().difficultyShortfall).toBeNull()
  })
})
