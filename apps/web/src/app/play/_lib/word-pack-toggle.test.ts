import {
  MAX_COMMAND_MESSAGE_BYTES,
  MAX_CUSTOM_DEFINITION_LENGTH as PROTOCOL_DEFINITION_LENGTH,
  roomSettingsPatchSchema,
} from '@drawing-games/protocol'
import { MAX_CUSTOM_DEFINITION_LENGTH } from '@drawing-games/word-bank'
import { describe, expect, it } from 'vitest'

import { utf8ByteLength } from '@/lib/realtime/message-size'
import type { WordPack } from '@/lib/word-packs'

import {
  CUSTOM_WORDS_BYTE_BUDGET,
  CUSTOM_WORD_LIMITS,
  customWordDefinitions,
  fitCustomWordsToMessage,
  formatCustomWords,
  parseCustomWords,
  sanitizeWordList,
  withKnownDefinitions,
} from './custom-words'
import {
  addPackToList,
  customWordKeys,
  packInList,
  removePackFromList,
} from './word-pack-toggle'

function pack(
  id: string,
  words: readonly (readonly [string, string | null])[],
): WordPack {
  return {
    id,
    name: id,
    folderId: null,
    createdAt: 0,
    updatedAt: 0,
    words: words.map(([term, definition]) => ({
      term,
      definition,
      difficulty: null,
    })),
  }
}

const TREES = pack('Trees', [
  ['heap', 'A tree where each parent outranks its children.'],
  ['trie', 'A tree that spells out words.'],
  ['root', null],
])

describe('custom words with definitions', () => {
  it('protocol and word bank agree on the longest definition', () => {
    expect(PROTOCOL_DEFINITION_LENGTH).toBe(MAX_CUSTOM_DEFINITION_LENGTH)
  })

  it('keep definitions when the list is cleaned, and hide them while editing', () => {
    const cleaned = sanitizeWordList([
      'heap||A tree where each parent outranks its children.',
      'kite|easy',
    ])
    expect(cleaned.words).toEqual([
      'heap||A tree where each parent outranks its children.',
      'kite|easy',
    ])
    expect(formatCustomWords(cleaned.words)).toBe('heap\nkite|easy')
  })

  it('put definitions back after the host edits the words around them', () => {
    const saved = [
      'heap||A tree where each parent outranks its children.',
      'kite',
    ]
    const known = customWordDefinitions(saved)
    const typed = parseCustomWords('Heap\nkite|hard\nlava lamp').words
    expect(withKnownDefinitions(typed, known)).toEqual([
      'Heap||A tree where each parent outranks its children.',
      'kite|hard',
      'lava lamp',
    ])
  })

  it('shorten definitions evenly so 300 long ones still fit one command', () => {
    const long = 'ü'.repeat(MAX_CUSTOM_DEFINITION_LENGTH)
    const words = Array.from(
      { length: CUSTOM_WORD_LIMITS.maxCount },
      (_, index) => `word number ${index}||${long}`,
    )
    const fitted = fitCustomWordsToMessage(words)
    expect(fitted).not.toBe(words)
    expect(utf8ByteLength(JSON.stringify(fitted))).toBeLessThanOrEqual(
      CUSTOM_WORDS_BYTE_BUDGET,
    )
    expect(fitted[0]).toMatch(/^word number 0\|\|ü+…$/)
    const message = JSON.stringify({
      version: 1,
      commandId: 'c'.repeat(128),
      sessionId: 's'.repeat(128),
      roomCode: 'K42VW',
      clientSeq: 99_999,
      lastRoomSeq: 99_999,
      command: { type: 'lobby.settings', patch: { customWords: fitted } },
    })
    expect(utf8ByteLength(message)).toBeLessThan(MAX_COMMAND_MESSAGE_BYTES)
    expect(
      roomSettingsPatchSchema.safeParse({ customWords: [...fitted] }).success,
    ).toBe(true)
  })

  it('leave a list that already fits untouched', () => {
    const words = ['heap||short', 'kite']
    expect(fitCustomWordsToMessage(words)).toBe(words)
  })
})

describe('turning a word pack on and off in the lobby', () => {
  it('add the pack’s words with definitions, after what is already there', () => {
    const result = addPackToList(['kite', 'Heap'], TREES)
    expect(result.words).toEqual([
      'kite',
      'Heap||A tree where each parent outranks its children.',
      'trie||A tree that spells out words.',
      'root',
    ])
    expect(result).toMatchObject({ added: 2, notAdded: 0, shortened: false })
    expect(packInList(TREES, customWordKeys(result.words)).state).toBe('on')
    expect(packInList(TREES, customWordKeys(['heap'])).state).toBe('some')
    expect(packInList(TREES, customWordKeys(['kite'])).state).toBe('off')
  })

  it('say how many did not fit in a full room', () => {
    const full = Array.from(
      { length: CUSTOM_WORD_LIMITS.maxCount - 1 },
      (_, index) => `word ${index}`,
    )
    const result = addPackToList(full, TREES)
    expect(result).toMatchObject({ added: 1, notAdded: 2 })
    expect(packInList(TREES, customWordKeys(result.words))).toEqual({
      state: 'some',
      present: 1,
    })
  })

  it('take a pack out but keep words another turned-on pack shares', () => {
    const roots = pack('Roots', [
      ['root', null],
      ['soil', null],
    ])
    const words = addPackToList(
      addPackToList(['kite'], TREES).words,
      roots,
    ).words
    expect(removePackFromList(words, TREES, [roots])).toEqual([
      'kite',
      'root',
      'soil',
    ])
  })
})
