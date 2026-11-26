import { formatCustomWordEntry } from '@drawing-games/word-bank'

import type { WordPack } from '@/lib/word-packs'

import {
  customWordDefinitions,
  customWordKey,
  mergeCustomWords,
  withKnownDefinitions,
} from './custom-words'

/** Whether a host's word pack is in the room's custom words: all, part, or none of it. */
export type PackInList = 'on' | 'some' | 'off'

export function customWordKeys(saved: readonly string[]): ReadonlySet<string> {
  const keys = new Set<string>()
  for (const entry of saved) {
    const key = customWordKey(entry)
    if (key !== null) keys.add(key)
  }
  return keys
}

function packKeys(pack: WordPack): string[] {
  return pack.words.map((word) => word.term.toLowerCase())
}

export function packInList(
  pack: WordPack,
  keys: ReadonlySet<string>,
): { readonly state: PackInList; readonly present: number } {
  const present = packKeys(pack).filter((key) => keys.has(key)).length
  return {
    state:
      present === 0 ? 'off' : present === pack.words.length ? 'on' : 'some',
    present,
  }
}

function packEntries(pack: WordPack): string[] {
  return pack.words.map((word) =>
    formatCustomWordEntry({
      term: word.term,
      difficulty: word.difficulty,
      definition: word.definition,
    }),
  )
}

/**
 * Adds a pack's words, with their tags and definitions, after the words
 * already in the room. A word already there keeps its spelling and gains the
 * pack's definition if it had none.
 */
export function addPackToList(
  saved: readonly string[],
  pack: WordPack,
): {
  readonly words: readonly string[]
  readonly added: number
  readonly notAdded: number
  readonly shortened: boolean
} {
  const entries = packEntries(pack)
  const wanted = customWordDefinitions(entries)
  const merged = mergeCustomWords(saved, entries)
  const words = withKnownDefinitions(merged.words, wanted)
  const keys = customWordKeys(words)
  const kept = customWordDefinitions(words)
  const expected = customWordDefinitions(saved, new Map(wanted))
  return {
    words,
    added: merged.addedCount,
    notAdded: packKeys(pack).filter((key) => !keys.has(key)).length,
    shortened: [...expected].some(
      ([key, definition]) => keys.has(key) && kept.get(key) !== definition,
    ),
  }
}

/** Takes a pack's words out, keeping any that another pack still turned on has. */
export function removePackFromList(
  saved: readonly string[],
  pack: WordPack,
  stillOn: readonly WordPack[],
): readonly string[] {
  const keep = new Set(stillOn.flatMap(packKeys))
  const drop = new Set(packKeys(pack).filter((key) => !keep.has(key)))
  return saved.filter((entry) => {
    const key = customWordKey(entry)
    return key === null || !drop.has(key)
  })
}
