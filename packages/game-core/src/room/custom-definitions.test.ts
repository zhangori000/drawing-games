import { describe, expect, it } from 'vitest'

import { RoomDriver } from './test-driver'

const STUDY_WORDS = [
  'heap||A tree where each parent outranks its children.',
  'queue|easy|First in, first out, like a lunch line.',
  'stack|hard|Last in, first out, like a pile of plates.',
  'trie||A tree that spells out words letter by letter.',
  'graph||Dots joined by lines.',
  'hash map||Finds a value by its key in about one step.',
  'linked list||Each item points to the next one.',
]

function studyRoom(): RoomDriver {
  const driver = new RoomDriver({ seed: 7 })
  ;['Ana', 'Ben', 'Cy', 'Di'].forEach((name, index) => {
    driver.join(name.toLowerCase(), name, { team: index < 2 ? 'A' : 'B' })
  })
  driver.settings('ana', {
    customWords: STUDY_WORDS,
    customWordsMode: 'only',
    packIds: [],
  })
  return driver
}

describe('custom words with definitions', () => {
  it('keep their definitions in the room, shown only to the host who added them', () => {
    const driver = studyRoom()
    expect(driver.state.settings.customWords).toContain(
      'stack|hard|Last in, first out, like a pile of plates.',
    )
    expect(driver.view('ana').settings.customWords).toEqual(
      driver.state.settings.customWords,
    )
    expect(driver.view('ben').settings.customWords).toEqual([])
    expect(driver.view('ben').settings.customWordCount).toBe(STUDY_WORDS.length)
  })

  it('show the drawer each card’s definition, and everyone the word and definition after the round', () => {
    const driver = studyRoom()
    driver.readyAll()
    driver.ok({ type: 'match.start', actorId: 'ana' })
    expect(driver.state.phase).toBe('word-draft')

    const drawerA = driver.drawer('A')
    const options = driver.view(drawerA).round!.mine!.options!
    expect(options.length).toBeGreaterThan(0)
    for (const option of options) {
      expect(option.definition).toEqual(expect.any(String))
    }

    driver.pickWords()
    const termA = driver.term('A')
    const definitionA = STUDY_WORDS.find((entry) =>
      entry.startsWith(`${termA}|`),
    )!.split('|')[2]

    driver.solve('A')
    driver.solve('B')
    expect(driver.state.phase).toBe('round-results')

    for (const viewer of ['ana', 'ben', 'cy', 'di']) {
      expect(driver.view(viewer).results?.teams.A).toMatchObject({
        term: termA,
        definition: definitionA,
      })
    }
  })
})
