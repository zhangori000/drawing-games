import { ROOM_SETTINGS_LIMITS } from '@drawing-games/game-core'
import {
  MAX_CUSTOM_DEFINITION_LENGTH,
  formatCustomWordEntry,
  parseCustomWordEntry,
} from '@drawing-games/word-bank'

import { utf8ByteLength } from '@/lib/realtime/message-size'

export const CUSTOM_WORD_LIMITS = ROOM_SETTINGS_LIMITS.customWords

/**
 * The whole custom word list rides in one settings command, which the server
 * refuses past 64 KiB. Leave room for the rest of the command around it.
 */
export const CUSTOM_WORDS_BYTE_BUDGET = 56 * 1024

const SHORTEST_USEFUL_DEFINITION = 12

const INVISIBLE_CHARACTERS =
  /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g

export interface ParsedCustomWords {
  readonly words: readonly string[]
  readonly invalid: number
  readonly badTags: number
  readonly duplicates: number
  readonly overLimit: number
  readonly skipped: readonly SkippedCustomWord[]
  readonly shortenedDefinitions: boolean
}

export interface SkippedCustomWord {
  readonly entry: string
  readonly reason: 'length' | 'tag'
}

function cleanWord(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(INVISIBLE_CHARACTERS, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function codePointLength(text: string): number {
  return Array.from(text).length
}

export function parseCustomWords(text: string): ParsedCustomWords {
  return sanitizeWordList(text.split(/[,\n\r]+/))
}

export function sanitizeWordList(
  entries: readonly string[],
): ParsedCustomWords {
  const words: string[] = []
  const seen = new Set<string>()
  let invalid = 0
  let badTags = 0
  let duplicates = 0
  let overLimit = 0
  const skipped: SkippedCustomWord[] = []
  for (const entry of entries) {
    const cleaned = cleanWord(entry)
    if (cleaned.length === 0) continue
    const parsed = parseCustomWordEntry(cleaned)
    if (parsed === null) {
      badTags += 1
      skipped.push({ entry: cleaned, reason: 'tag' })
      continue
    }
    const term = parsed.term
    const length = codePointLength(term)
    if (
      length < CUSTOM_WORD_LIMITS.minLength ||
      length > CUSTOM_WORD_LIMITS.maxLength
    ) {
      invalid += 1
      skipped.push({ entry: cleaned, reason: 'length' })
      continue
    }
    const key = term.toLowerCase()
    if (seen.has(key)) {
      duplicates += 1
      continue
    }
    seen.add(key)
    if (words.length >= CUSTOM_WORD_LIMITS.maxCount) {
      overLimit += 1
      continue
    }
    words.push(
      formatCustomWordEntry({
        term,
        difficulty: parsed.difficulty,
        definition: parsed.definition ?? null,
      }),
    )
  }
  const fitted = fitCustomWordsToMessage(words)
  return {
    words: fitted,
    invalid,
    badTags,
    duplicates,
    overLimit,
    skipped,
    shortenedDefinitions: fitted !== words,
  }
}

function listBytes(words: readonly string[]): number {
  return utf8ByteLength(JSON.stringify(words))
}

function shortenDefinition(
  definition: string | null | undefined,
  cap: number,
): string | null {
  if (!definition || cap < SHORTEST_USEFUL_DEFINITION) return null
  const points = Array.from(definition)
  if (points.length <= cap) return definition
  return `${points
    .slice(0, cap - 1)
    .join('')
    .trimEnd()}…`
}

/**
 * Shortens every definition to the same longest length that lets the list fit
 * in one settings command, dropping them only when even short ones do not fit.
 * Returns the same array when it already fits.
 */
export function fitCustomWordsToMessage(
  words: readonly string[],
): readonly string[] {
  if (listBytes(words) <= CUSTOM_WORDS_BYTE_BUDGET) return words
  const entries = words.map((word) => parseCustomWordEntry(word))
  const withCap = (cap: number) =>
    entries.map((entry, index) =>
      entry === null
        ? (words[index] ?? '')
        : formatCustomWordEntry({
            ...entry,
            definition: shortenDefinition(entry.definition, cap),
          }),
    )
  let low = 0
  let high = MAX_CUSTOM_DEFINITION_LENGTH
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (listBytes(withCap(middle)) <= CUSTOM_WORDS_BYTE_BUDGET) low = middle
    else high = middle - 1
  }
  return withCap(low)
}

function termKey(term: string): string {
  return term.toLowerCase()
}

/** The term of a saved custom word entry, as the list de-duplicates it. */
export function customWordKey(entry: string): string | null {
  const parsed = parseCustomWordEntry(entry)
  return parsed === null ? null : termKey(parsed.term)
}

function entryWithoutDefinition(entry: string): string {
  const parsed = parseCustomWordEntry(entry)
  return parsed === null
    ? entry
    : formatCustomWordEntry({
        term: parsed.term,
        difficulty: parsed.difficulty,
      })
}

/** Definitions by term, for putting them back after the host edits the list. */
export function customWordDefinitions(
  entries: readonly string[],
  into: Map<string, string> = new Map(),
): Map<string, string> {
  for (const entry of entries) {
    const parsed = parseCustomWordEntry(entry)
    if (parsed?.definition) into.set(termKey(parsed.term), parsed.definition)
  }
  return into
}

/** Gives back each word its known definition when the entry has none. */
export function withKnownDefinitions(
  words: readonly string[],
  known: ReadonlyMap<string, string>,
): readonly string[] {
  if (known.size === 0) return words
  let changed = false
  const next = words.map((word) => {
    const parsed = parseCustomWordEntry(word)
    if (parsed === null || parsed.definition) return word
    const definition = known.get(termKey(parsed.term))
    if (definition === undefined) return word
    changed = true
    return formatCustomWordEntry({ ...parsed, definition })
  })
  return changed ? fitCustomWordsToMessage(next) : words
}

/** The list as the host edits it: words and tags, with definitions kept aside. */
export function formatCustomWords(words: readonly string[]): string {
  return words.map(entryWithoutDefinition).join('\n')
}

export function formatWordsKeepingSkippedInput(
  words: readonly string[],
  skipped: readonly SkippedCustomWord[],
): string {
  return [
    ...words.map(entryWithoutDefinition),
    ...skipped.map((item) => item.entry),
  ].join('\n')
}

export function mergeCustomWords(
  existing: readonly string[],
  added: readonly string[],
): { readonly words: readonly string[]; readonly addedCount: number } {
  const merged = sanitizeWordList([...existing, ...added])
  const before = sanitizeWordList(existing).words.length
  return {
    words: merged.words,
    addedCount: Math.max(0, merged.words.length - before),
  }
}

export function sameWordList(
  left: readonly string[],
  right: readonly string[],
): boolean {
  return (
    left.length === right.length &&
    left.every((word, index) => word === right[index])
  )
}
