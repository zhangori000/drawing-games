import { WORD_DIFFICULTIES, type WordDifficulty } from '../types'

export interface CustomWordEntry {
  readonly term: string
  readonly difficulty: WordDifficulty | null
}

export const CUSTOM_DIFFICULTY_SEPARATOR = '|'

const DIFFICULTIES: ReadonlySet<string> = new Set(WORD_DIFFICULTIES)

function isDifficulty(value: string): value is WordDifficulty {
  return DIFFICULTIES.has(value)
}

export function parseCustomWordEntry(raw: string): CustomWordEntry | null {
  const parts = raw.split(CUSTOM_DIFFICULTY_SEPARATOR)
  if (parts.length === 1) return { term: raw.trim(), difficulty: null }
  if (parts.length !== 2) return null
  const [term = '', tag = ''] = parts
  const difficulty = tag.trim().toLowerCase()
  return isDifficulty(difficulty) ? { term: term.trim(), difficulty } : null
}

export function formatCustomWordEntry(entry: CustomWordEntry): string {
  return entry.difficulty === null
    ? entry.term
    : `${entry.term}${CUSTOM_DIFFICULTY_SEPARATOR}${entry.difficulty}`
}
