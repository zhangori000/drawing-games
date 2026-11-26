import { WORD_DIFFICULTIES, type WordDifficulty } from '../types'

export interface CustomWordEntry {
  readonly term: string
  readonly difficulty: WordDifficulty | null
  readonly definition?: string | null
}

export const CUSTOM_DIFFICULTY_SEPARATOR = '|'

export const MAX_CUSTOM_DEFINITION_LENGTH = 140

const DIFFICULTIES: ReadonlySet<string> = new Set(WORD_DIFFICULTIES)

function isDifficulty(value: string): value is WordDifficulty {
  return DIFFICULTIES.has(value)
}

export function cleanCustomDefinition(raw: string): string | null {
  const cleaned = raw
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (cleaned.length === 0) return null
  const characters = Array.from(cleaned)
  if (characters.length <= MAX_CUSTOM_DEFINITION_LENGTH) return cleaned
  return `${characters
    .slice(0, MAX_CUSTOM_DEFINITION_LENGTH - 1)
    .join('')
    .trimEnd()}…`
}

export function parseCustomWordEntry(raw: string): CustomWordEntry | null {
  const parts = raw.split(CUSTOM_DIFFICULTY_SEPARATOR)
  if (parts.length === 1) {
    return { term: raw.trim(), difficulty: null, definition: null }
  }
  const [rawTerm = '', rawTag = '', ...rest] = parts
  const term = rawTerm.trim()
  const tag = rawTag.trim().toLowerCase()
  if (parts.length === 2) {
    return isDifficulty(tag)
      ? { term, difficulty: tag, definition: null }
      : null
  }
  if (term.length === 0) return null
  if (tag !== '' && !isDifficulty(tag)) return null
  return {
    term,
    difficulty: tag === '' ? null : (tag as WordDifficulty),
    definition: cleanCustomDefinition(rest.join(CUSTOM_DIFFICULTY_SEPARATOR)),
  }
}

export function formatCustomWordEntry(entry: CustomWordEntry): string {
  const definition =
    entry.definition === undefined || entry.definition === null
      ? null
      : cleanCustomDefinition(entry.definition)
  if (definition !== null) {
    return [
      entry.term,
      entry.difficulty ?? '',
      definition.replaceAll(CUSTOM_DIFFICULTY_SEPARATOR, '/'),
    ].join(CUSTOM_DIFFICULTY_SEPARATOR)
  }
  return entry.difficulty === null
    ? entry.term
    : `${entry.term}${CUSTOM_DIFFICULTY_SEPARATOR}${entry.difficulty}`
}
