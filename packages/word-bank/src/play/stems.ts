import { baseVerbForms, singularStem } from './inflection'
import { STOP_WORDS, answerTokens } from './text'

type CompoundPosition = 'start' | 'end' | 'either'

const COMPOUND_PARTS: ReadonlyMap<string, CompoundPosition> = new Map([
  ['air', 'start'],
  ['ball', 'end'],
  ['bed', 'either'],
  ['bell', 'either'],
  ['berry', 'either'],
  ['bird', 'either'],
  ['board', 'either'],
  ['boat', 'either'],
  ['book', 'either'],
  ['box', 'end'],
  ['bug', 'either'],
  ['cake', 'either'],
  ['coat', 'either'],
  ['cup', 'either'],
  ['day', 'end'],
  ['dog', 'either'],
  ['door', 'either'],
  ['fire', 'either'],
  ['fish', 'either'],
  ['flower', 'either'],
  ['fly', 'either'],
  ['foot', 'either'],
  ['fruit', 'either'],
  ['grass', 'either'],
  ['hand', 'either'],
  ['head', 'either'],
  ['horse', 'either'],
  ['house', 'either'],
  ['light', 'either'],
  ['man', 'end'],
  ['moon', 'either'],
  ['paper', 'either'],
  ['rain', 'either'],
  ['road', 'either'],
  ['sea', 'start'],
  ['ship', 'either'],
  ['shoe', 'either'],
  ['snow', 'either'],
  ['star', 'either'],
  ['stone', 'either'],
  ['sun', 'start'],
  ['tail', 'either'],
  ['tooth', 'either'],
  ['tree', 'either'],
  ['water', 'either'],
  ['wheel', 'either'],
  ['wood', 'either'],
  ['work', 'either'],
  ['worm', 'either'],
])

const MIN_COMPOUND_REST = 3
const MIN_STEM_TOKEN_LENGTH = 3

export function wordStems(term: string): string[] {
  const stems = new Set<string>()
  for (const token of answerTokens(term)) {
    if (token.length < MIN_STEM_TOKEN_LENGTH || STOP_WORDS.has(token)) continue
    const singular = singularStem(token)
    stems.add(singular)
    for (const base of baseVerbForms(singular)) stems.add(base)
    for (const [part, position] of COMPOUND_PARTS) {
      if (singular.length - part.length < MIN_COMPOUND_REST) continue
      const atStart = position !== 'end' && singular.startsWith(part)
      const atEnd = position !== 'start' && singular.endsWith(part)
      if (atStart || atEnd) stems.add(part)
    }
  }
  return [...stems]
}

export function sharesWordStem(left: string, right: string): boolean {
  const leftStems = new Set(wordStems(left))
  return wordStems(right).some((stem) => leftStems.has(stem))
}
