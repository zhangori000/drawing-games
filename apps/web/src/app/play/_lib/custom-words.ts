import { ROOM_SETTINGS_LIMITS } from '@drawing-games/game-core'
import {
  formatCustomWordEntry,
  parseCustomWordEntry,
} from '@drawing-games/word-bank'

export const CUSTOM_WORD_LIMITS = ROOM_SETTINGS_LIMITS.customWords

const INVISIBLE_CHARACTERS =
  /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g

export interface ParsedCustomWords {
  readonly words: readonly string[]
  readonly invalid: number
  readonly badTags: number
  readonly duplicates: number
  readonly overLimit: number
  readonly skipped: readonly SkippedCustomWord[]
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
    words.push(formatCustomWordEntry({ term, difficulty: parsed.difficulty }))
  }
  return { words, invalid, badTags, duplicates, overLimit, skipped }
}

export function formatCustomWords(words: readonly string[]): string {
  return words.join('\n')
}

export function formatWordsKeepingSkippedInput(
  words: readonly string[],
  skipped: readonly SkippedCustomWord[],
): string {
  return [...words, ...skipped.map((item) => item.entry)].join('\n')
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
