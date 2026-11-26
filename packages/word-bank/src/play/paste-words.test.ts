import { describe, expect, it } from 'vitest'

import { parsePastedWords } from './paste-words'

const terms = (text: string) =>
  parsePastedWords(text).words.map((word) => word.term)

describe('parsePastedWords', () => {
  it('reads one word per line', () => {
    const result = parsePastedWords('pizza\n  rubber duck \n\nkite\n')
    expect(result.words).toEqual([
      { term: 'pizza', definition: null, difficulty: null },
      { term: 'rubber duck', definition: null, difficulty: null },
      { term: 'kite', definition: null, difficulty: null },
    ])
    expect(result.separator).toBe('none')
    expect(result.listStyle).toBe('plain')
  })

  it('reads a Quizlet or spreadsheet export split by tabs', () => {
    const result = parsePastedWords(
      'recursion\tA function that calls itself\r\nheap\tParents outrank children\textra column',
    )
    expect(result.words).toEqual([
      {
        term: 'recursion',
        definition: 'A function that calls itself',
        difficulty: null,
      },
      {
        term: 'heap',
        definition: 'Parents outrank children',
        difficulty: null,
      },
    ])
    expect(result.separator).toBe('tab')
    expect(result.withDefinitions).toBe(2)
  })

  it('reads dashes, colons and commas between a word and its definition', () => {
    expect(
      parsePastedWords(
        [
          'heap — a tree where parents outrank children',
          'queue - first in, first out',
          'stack: last in, first out',
          'trie, a tree that spells out words letter by letter',
        ].join('\n'),
      ).words,
    ).toEqual([
      {
        term: 'heap',
        definition: 'a tree where parents outrank children',
        difficulty: null,
      },
      { term: 'queue', definition: 'first in, first out', difficulty: null },
      { term: 'stack', definition: 'last in, first out', difficulty: null },
      {
        term: 'trie',
        definition: 'a tree that spells out words letter by letter',
        difficulty: null,
      },
    ])
  })

  it('reads several words on one line split by commas', () => {
    const result = parsePastedWords('cat, dog, taco, rubber duck')
    expect(result.words.map((word) => word.term)).toEqual([
      'cat',
      'dog',
      'taco',
      'rubber duck',
    ])
    expect(result.separator).toBe('comma')
  })

  it('reads a longer part after one comma as a definition, not a second word', () => {
    expect(parsePastedWords('graph, dots joined by lines').words).toEqual([
      { term: 'graph', definition: 'dots joined by lines', difficulty: null },
    ])
  })

  it('drops numbers, bullets and an AI chat intro line', () => {
    const result = parsePastedWords(
      [
        'Here are 30 drawable words about graphs:',
        "1. Dijkstra's algorithm — finds the shortest paths from one node",
        '2) **breadth-first search** — visits neighbors level by level',
        '3. cycle — a path that ends where it started',
      ].join('\n'),
    )
    expect(result.words.map((word) => word.term)).toEqual([
      "Dijkstra's algorithm",
      'breadth-first search',
      'cycle',
    ])
    expect(result.listStyle).toBe('numbered')
    expect(result.separator).toBe('dash')
    expect(result.skipped).toEqual([
      { line: 'Here are 30 drawable words about graphs:', reason: 'heading' },
    ])
    expect(terms('• heap\n- stack\n* queue')).toEqual([
      'heap',
      'stack',
      'queue',
    ])
  })

  it('keeps an optional difficulty tag', () => {
    expect(
      parsePastedWords(
        'heap | hard\nqueue — first in, first out | easy\ntrie|medium|spells words',
      ).words,
    ).toEqual([
      { term: 'heap', definition: null, difficulty: 'hard' },
      { term: 'queue', definition: 'first in, first out', difficulty: 'easy' },
      { term: 'trie', definition: 'spells words', difficulty: 'medium' },
    ])
  })

  it('skips repeats, including plurals, and words that are too long or short', () => {
    const result = parsePastedWords(
      [
        'tree',
        'trees',
        'Tree',
        'x',
        'a word that is far too long to ever fit on a card',
        'Sure! Here are some words, as you asked',
      ].join('\n'),
    )
    expect(result.words.map((word) => word.term)).toEqual(['tree'])
    expect(result.skipped.map((skip) => skip.reason)).toEqual([
      'repeat',
      'repeat',
      'too-short',
      'too-long',
      'too-long',
    ])
  })

  it('returns nothing for blank input', () => {
    const result = parsePastedWords('   \n\n ')
    expect(result.words).toEqual([])
    expect(result.skipped).toEqual([])
  })
})
