import type { WordDifficulty } from '../types'
import { cleanCustomDefinition, parseCustomWordEntry } from './custom-entry'
import { createSameWordSet } from './same-word'

export const MIN_PASTED_TERM_LENGTH = 2
export const MAX_PASTED_TERM_LENGTH = 32

export interface PastedWord {
  readonly term: string
  readonly definition: string | null
  readonly difficulty: WordDifficulty | null
}

export type PasteSkipReason = 'heading' | 'too-long' | 'too-short' | 'repeat'

export interface PasteSkip {
  readonly line: string
  readonly reason: PasteSkipReason
}

export type PasteSeparator = 'tab' | 'dash' | 'colon' | 'comma' | 'none'

export type PasteListStyle = 'numbered' | 'bulleted' | 'plain'

export interface PasteResult {
  readonly words: readonly PastedWord[]
  readonly skipped: readonly PasteSkip[]
  readonly separator: PasteSeparator
  readonly listStyle: PasteListStyle
  readonly withDefinitions: number
}

const NUMBER_MARKER = /^(?:\(?\d{1,3}[.):]|[a-z][.)])\s+/i
const BULLET_MARKER = /^[-*•‣◦·▪–—]\s+/
const TAG_SUFFIX = /\s*\|\s*(easy|medium|hard)\s*$/i
const SPACED_DASH = /\s[—–-]\s/
const LEADING_COLON_TERM = /^([^:]{1,40}):\s+(.+)$/
const MAX_WORDS_IN_TERM = 5
/** A comma list item is short; a longer second part reads as a definition. */
const MAX_WORDS_IN_LIST_ITEM = 3

interface LineParse {
  readonly entries: readonly {
    readonly term: string
    readonly definition: string | null
  }[]
  readonly separator: PasteSeparator
}

function codePoints(text: string): number {
  return Array.from(text).length
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length
}

function looksLikeTerm(text: string): boolean {
  return (
    codePoints(text) <= MAX_PASTED_TERM_LENGTH &&
    wordCount(text) <= MAX_WORDS_IN_TERM &&
    !/[!?]/.test(text)
  )
}

function cleanTerm(raw: string): string {
  return raw
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(\*\*|__|["'“‘`])(.+)\1$/u, '$2')
    .replace(/^["“‘'`*_]+|["”’'`*_]+$/gu, '')
    .trim()
}

function splitLine(line: string): LineParse {
  const tab = line.indexOf('\t')
  if (tab !== -1) {
    const [term = '', ...rest] = line.split('\t')
    const definition = rest.map((cell) => cell.trim()).find((cell) => cell)
    return {
      entries: [{ term, definition: definition ?? null }],
      separator: 'tab',
    }
  }
  const dash = SPACED_DASH.exec(line)
  if (dash !== null) {
    return {
      entries: [
        {
          term: line.slice(0, dash.index),
          definition: line.slice(dash.index + dash[0].length),
        },
      ],
      separator: 'dash',
    }
  }
  const colon = LEADING_COLON_TERM.exec(line)
  if (colon !== null && looksLikeTerm(cleanTerm(colon[1] ?? ''))) {
    return {
      entries: [{ term: colon[1] ?? '', definition: colon[2] ?? null }],
      separator: 'colon',
    }
  }
  if (line.includes(',')) {
    const parts = line
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
    if (
      parts.length >= 2 &&
      parts.every(
        (part) =>
          looksLikeTerm(part) && wordCount(part) <= MAX_WORDS_IN_LIST_ITEM,
      )
    ) {
      return {
        entries: parts.map((term) => ({ term, definition: null })),
        separator: 'comma',
      }
    }
    const [term = '', ...rest] = parts
    if (rest.length > 0 && looksLikeTerm(cleanTerm(term))) {
      return {
        entries: [{ term, definition: rest.join(', ') }],
        separator: 'comma',
      }
    }
  }
  return { entries: [{ term: line, definition: null }], separator: 'none' }
}

export function parsePastedWords(text: string): PasteResult {
  const words: PastedWord[] = []
  const skipped: PasteSkip[] = []
  const seen = createSameWordSet()
  const separators = new Map<PasteSeparator, number>()
  let numbered = 0
  let bulleted = 0

  const lines = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)

  for (const original of lines) {
    let line = original
    if (NUMBER_MARKER.test(line)) {
      numbered += 1
      line = line.replace(NUMBER_MARKER, '')
    } else if (BULLET_MARKER.test(line)) {
      bulleted += 1
      line = line.replace(BULLET_MARKER, '')
    }

    let difficulty: WordDifficulty | null = null
    let parsed: LineParse
    const ownFormat =
      line.split('|').length >= 3 ? parseCustomWordEntry(line) : null
    if (ownFormat !== null) {
      difficulty = ownFormat.difficulty
      parsed = {
        entries: [
          { term: ownFormat.term, definition: ownFormat.definition ?? null },
        ],
        separator: 'none',
      }
    } else {
      const tag = TAG_SUFFIX.exec(line)
      if (tag !== null) {
        difficulty = (tag[1] ?? '').toLowerCase() as WordDifficulty
        line = line.slice(0, tag.index)
      }
      if (/:\s*$/.test(line) && !line.includes('\t')) {
        skipped.push({ line: original, reason: 'heading' })
        continue
      }
      parsed = splitLine(line)
    }

    if (parsed.separator !== 'none') {
      separators.set(
        parsed.separator,
        (separators.get(parsed.separator) ?? 0) + 1,
      )
    }

    for (const entry of parsed.entries) {
      const term = cleanTerm(entry.term)
      const length = codePoints(term)
      if (length > MAX_PASTED_TERM_LENGTH) {
        skipped.push({
          line: parsed.entries.length > 1 ? term : original,
          reason: 'too-long',
        })
        continue
      }
      if (length < MIN_PASTED_TERM_LENGTH) {
        skipped.push({ line: original, reason: 'too-short' })
        continue
      }
      if (seen.has(term)) {
        skipped.push({ line: term, reason: 'repeat' })
        continue
      }
      seen.add(term)
      words.push({
        term,
        definition:
          entry.definition === null
            ? null
            : cleanCustomDefinition(entry.definition),
        difficulty,
      })
    }
  }

  let separator: PasteSeparator = 'none'
  let best = 0
  for (const [kind, count] of separators) {
    if (count > best) {
      separator = kind
      best = count
    }
  }

  return {
    words,
    skipped,
    separator,
    listStyle:
      numbered > 0 && numbered >= bulleted
        ? 'numbered'
        : bulleted > 0
          ? 'bulleted'
          : 'plain',
    withDefinitions: words.filter((word) => word.definition !== null).length,
  }
}
