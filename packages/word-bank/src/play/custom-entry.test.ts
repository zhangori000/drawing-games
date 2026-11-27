import { describe, expect, it } from 'vitest'

import {
  MAX_CUSTOM_DEFINITION_LENGTH,
  cleanCustomDefinition,
  formatCustomWordEntry,
  parseCustomWordEntry,
} from './custom-entry'

describe('parseCustomWordEntry', () => {
  it.each([
    ['kite', { term: 'kite', difficulty: null, definition: null }],
    [
      '  pizza night ',
      { term: 'pizza night', difficulty: null, definition: null },
    ],
    [
      'paper shredder|hard',
      { term: 'paper shredder', difficulty: 'hard', definition: null },
    ],
    ['kite | EASY ', { term: 'kite', difficulty: 'easy', definition: null }],
    [
      'Mr. Whiskers|Medium',
      { term: 'Mr. Whiskers', difficulty: 'medium', definition: null },
    ],
    [
      'heap||A tree where each parent outranks its children.',
      {
        term: 'heap',
        difficulty: null,
        definition: 'A tree where each parent outranks its children.',
      },
    ],
    [
      'recursion | hard | calls itself on a smaller input',
      {
        term: 'recursion',
        difficulty: 'hard',
        definition: 'calls itself on a smaller input',
      },
    ],
    [
      'kite|hard|easy',
      { term: 'kite', difficulty: 'hard', definition: 'easy' },
    ],
    ['kite||', { term: 'kite', difficulty: null, definition: null }],
    [
      'pipe||left | right',
      { term: 'pipe', difficulty: null, definition: 'left | right' },
    ],
  ] as const)('%j', (raw, entry) => {
    expect(parseCustomWordEntry(raw)).toEqual(entry)
  })

  it.each(['kite|huge', 'kite|', '|hard|x', 'kite|huge|a toy on a string'])(
    'refuses %j rather than keep a typo in the answer',
    (raw) => {
      expect(parseCustomWordEntry(raw)).toBeNull()
    },
  )

  it('round-trips through the canonical stored form', () => {
    for (const raw of [
      'kite',
      'kite|hard',
      ' Kite |  Easy',
      'heap||a tree where parents outrank children',
      'trie|medium|spells out words letter by letter',
    ]) {
      const entry = parseCustomWordEntry(raw)
      expect(entry).not.toBeNull()
      if (entry === null) continue
      const stored = formatCustomWordEntry(entry)
      expect(parseCustomWordEntry(stored)).toEqual(entry)
    }
    expect(formatCustomWordEntry({ term: 'kite', difficulty: 'hard' })).toBe(
      'kite|hard',
    )
    expect(formatCustomWordEntry({ term: 'kite', difficulty: null })).toBe(
      'kite',
    )
    expect(
      formatCustomWordEntry({
        term: 'heap',
        difficulty: null,
        definition: 'parents | children',
      }),
    ).toBe('heap||parents / children')
  })
})

describe('cleanCustomDefinition', () => {
  it('collapses whitespace and drops empty text', () => {
    expect(cleanCustomDefinition('  a  tree\n\twith   roots ')).toBe(
      'a tree with roots',
    )
    expect(cleanCustomDefinition('   ')).toBeNull()
  })

  it(`shortens anything past ${MAX_CUSTOM_DEFINITION_LENGTH} characters`, () => {
    const cleaned = cleanCustomDefinition('word '.repeat(60)) ?? ''
    expect(Array.from(cleaned).length).toBe(MAX_CUSTOM_DEFINITION_LENGTH)
    expect(cleaned.endsWith('…')).toBe(true)
  })
})
