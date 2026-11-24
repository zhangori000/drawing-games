import { nounPluralKeys, nounSingularKeys } from './inflection'
import { boundedMemo } from './memo'
import { answerTokens } from './text'

export const sameWordKeys: (term: string) => readonly string[] = boundedMemo(
  (term) => {
    const tokens = answerTokens(term)
    const key = tokens.join('')
    if (key.length === 0) return Object.freeze([])
    return Object.freeze([
      ...new Set([key, ...nounPluralKeys(tokens), ...nounSingularKeys(tokens)]),
    ])
  },
)

export function isSameWord(left: string, right: string): boolean {
  const leftKeys = sameWordKeys(left)
  const rightKeys = sameWordKeys(right)
  const [leftKey] = leftKeys
  const [rightKey] = rightKeys
  if (leftKey === undefined || rightKey === undefined) return false
  return leftKeys.includes(rightKey) || rightKeys.includes(leftKey)
}

export interface SameWordSet {
  add(term: string): void
  has(term: string): boolean
}

export function createSameWordSet(): SameWordSet {
  const keys = new Set<string>()
  const forms = new Set<string>()
  return {
    add(term) {
      const [key, ...rest] = sameWordKeys(term)
      if (key === undefined) return
      keys.add(key)
      forms.add(key)
      for (const form of rest) forms.add(form)
    },
    has(term) {
      const termKeys = sameWordKeys(term)
      const [key] = termKeys
      if (key === undefined) return false
      return forms.has(key) || termKeys.some((form) => keys.has(form))
    },
  }
}

export interface SameWordIndex<T> {
  find(term: string): T | undefined
}

const INDEXES = new WeakMap<readonly object[], SameWordIndex<object>>()

export function sameWordIndex<T extends { readonly term: string }>(
  words: readonly T[],
): SameWordIndex<T> {
  const cached = INDEXES.get(words)
  if (cached !== undefined) return cached as SameWordIndex<T>
  const byKey = new Map<string, T>()
  const byForm = new Map<string, T>()
  for (const word of words) {
    const [key, ...rest] = sameWordKeys(word.term)
    if (key === undefined) continue
    if (!byKey.has(key)) byKey.set(key, word)
    for (const form of rest) if (!byForm.has(form)) byForm.set(form, word)
  }
  const index: SameWordIndex<T> = {
    find(term) {
      const [key, ...rest] = sameWordKeys(term)
      if (key === undefined) return undefined
      const exact = byKey.get(key) ?? byForm.get(key)
      if (exact !== undefined) return exact
      for (const form of rest) {
        const word = byKey.get(form)
        if (word !== undefined) return word
      }
      return undefined
    },
  }
  INDEXES.set(words, index as SameWordIndex<object>)
  return index
}
