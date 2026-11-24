interface IrregularPlural {
  readonly singular: string
  readonly plural: string
  readonly compound: boolean
}

const IRREGULAR_PLURALS: readonly IrregularPlural[] = [
  { singular: 'man', plural: 'men', compound: true },
  { singular: 'woman', plural: 'women', compound: true },
  { singular: 'mouse', plural: 'mice', compound: true },
  { singular: 'goose', plural: 'geese', compound: true },
  { singular: 'tooth', plural: 'teeth', compound: true },
  { singular: 'foot', plural: 'feet', compound: true },
  { singular: 'child', plural: 'children', compound: true },
  { singular: 'person', plural: 'people', compound: true },
  { singular: 'ox', plural: 'oxen', compound: false },
  { singular: 'die', plural: 'dice', compound: false },
  { singular: 'cactus', plural: 'cacti', compound: false },
  { singular: 'octopus', plural: 'octopi', compound: false },
  { singular: 'fungus', plural: 'fungi', compound: false },
]

const MIN_COMPOUND_HEAD_LENGTH = 3
const MIN_SINGULAR_LENGTH = 3

const SINGULAR_S_ENDINGS = /(?:ss|us|is|as|os)$/
const SIBILANT_ES = /(?:sses|xes|ches|shes|zzes)$/

function swapIrregular(
  key: string,
  from: 'singular' | 'plural',
  to: 'singular' | 'plural',
): string[] {
  const results: string[] = []
  for (const entry of IRREGULAR_PLURALS) {
    const source = entry[from]
    if (key === source) {
      results.push(entry[to])
    } else if (
      entry.compound &&
      key.endsWith(source) &&
      key.length - source.length >= MIN_COMPOUND_HEAD_LENGTH
    ) {
      results.push(key.slice(0, -source.length) + entry[to])
    }
  }
  return results
}

export function pluralForms(key: string): string[] {
  if (key.length === 0) return []
  const forms = new Set<string>()
  if (!/(?:s|x|z|ch|sh)$/.test(key)) forms.add(`${key}s`)
  if (/(?:s|x|z|ch|sh|o)$/.test(key)) forms.add(`${key}es`)
  if (/[^aeiou]y$/.test(key)) forms.add(`${key.slice(0, -1)}ies`)
  if (key.endsWith('fe')) forms.add(`${key.slice(0, -2)}ves`)
  else if (/[^f]f$/.test(key)) forms.add(`${key.slice(0, -1)}ves`)
  for (const form of swapIrregular(key, 'singular', 'plural')) forms.add(form)
  forms.delete(key)
  return [...forms]
}

export function singularForms(key: string): string[] {
  const forms = new Set<string>(swapIrregular(key, 'plural', 'singular'))
  const add = (form: string) => {
    if (form.length >= MIN_SINGULAR_LENGTH) forms.add(form)
  }
  if (key.endsWith('ies')) {
    add(`${key.slice(0, -3)}y`)
  } else if (key.endsWith('ves')) {
    add(`${key.slice(0, -3)}f`)
    add(`${key.slice(0, -3)}fe`)
    add(key.slice(0, -1))
  } else if (SIBILANT_ES.test(key)) {
    add(key.slice(0, -2))
  } else if (key.endsWith('s') && !SINGULAR_S_ENDINGS.test(key)) {
    add(key.slice(0, -1))
  }
  forms.delete(key)
  return [...forms]
}

function ofPhraseHead(tokens: readonly string[]): number | null {
  return tokens.length >= 3 && tokens[1] === 'of' ? 0 : null
}

function nounForms(
  tokens: readonly string[],
  inflect: (key: string) => string[],
): string[] {
  const key = tokens.join('')
  if (key.length === 0) return []
  const head = ofPhraseHead(tokens)
  if (head === null) return inflect(key)
  const forms = inflect(tokens[head] as string).map((form) =>
    tokens.map((token, index) => (index === head ? form : token)).join(''),
  )
  return [...new Set(forms)].filter((form) => form !== key)
}

export function nounPluralKeys(tokens: readonly string[]): string[] {
  return nounForms(tokens, pluralForms)
}

export function nounSingularKeys(tokens: readonly string[]): string[] {
  return nounForms(tokens, singularForms)
}

export function singularStem(token: string): string {
  if (token.endsWith('ies') && token.length > 4) return `${token.slice(0, -3)}y`
  if (SIBILANT_ES.test(token)) return token.slice(0, -2)
  if (
    token.endsWith('s') &&
    !SINGULAR_S_ENDINGS.test(token) &&
    token.length > MIN_SINGULAR_LENGTH
  ) {
    return token.slice(0, -1)
  }
  return token
}

export const MIN_VERB_STEM_LENGTH = 3

const NON_VERB_ING_WORDS: ReadonlySet<string> = new Set([
  'awning',
  'bedding',
  'building',
  'ceiling',
  'charming',
  'clothing',
  'crossing',
  'darling',
  'dressing',
  'duckling',
  'dumpling',
  'earring',
  'evening',
  'frosting',
  'gosling',
  'herring',
  'icing',
  'inning',
  'landing',
  'lightning',
  'lining',
  'morning',
  'offspring',
  'pudding',
  'railing',
  'sapling',
  'seasoning',
  'seedling',
  'shilling',
  'sibling',
  'siding',
  'starling',
  'sterling',
  'stocking',
  'stuffing',
  'thanksgiving',
  'topping',
  'viking',
  'wedding',
])

const LATIN_WORD = /^[a-z]+$/
const HAS_VOWEL = /[aeiouy]/
const ONE_SYLLABLE = /^[^aeiouy]*[aeiouy]+[^aeiouy]*$/
const SHORT_VOWEL_CONSONANT = /(?:^|[^aeiou])[aeiou][^aeiouwxy]$/
const STEM_VOWEL_CONSONANT = /(?:^|[^aeiouy])[aeiouy][^aeiouwxy]$/
const UNSTRESSED_ENDING = /(?:er|en|on|el)$/
const SILENT_E_ONLY = /(?:v|[^aeiouylrw]l|dg|[rl]g|c|[aeiou]z|u)$/
const SILENT_E_MAYBE = /(?:th|[aeiou]s|[aeu]ng)$/

export interface VerbFormOptions {
  readonly knownVerb?: boolean
}

export function isIngForm(token: string): boolean {
  return token.endsWith('ing') && HAS_VOWEL.test(token.slice(0, -3))
}

export function ingForms(
  token: string,
  options: VerbFormOptions = {},
): string[] {
  if (!LATIN_WORD.test(token) || token.length < MIN_VERB_STEM_LENGTH) return []
  if (!HAS_VOWEL.test(token) || isIngForm(token)) return []
  if (singularForms(token).length > 0) return []
  const forms = new Set<string>()
  const last = token.at(-1) as string
  if (token.endsWith('ie')) {
    forms.add(`${token.slice(0, -2)}ying`)
  } else if (/(?:ee|oe|ye)$/.test(token)) {
    forms.add(`${token}ing`)
  } else if (token.endsWith('e')) {
    forms.add(`${token.slice(0, -1)}ing`)
  } else if (token.endsWith('c')) {
    forms.add(`${token}king`)
    forms.add(`${token}ing`)
  } else if (SHORT_VOWEL_CONSONANT.test(token)) {
    const doubled = `${token}${last}ing`
    if (ONE_SYLLABLE.test(token)) {
      forms.add(doubled)
    } else {
      forms.add(`${token}ing`)
      if (!UNSTRESSED_ENDING.test(token)) forms.add(doubled)
    }
  } else {
    forms.add(`${token}ing`)
  }
  const result = [...forms]
  if (options.knownVerb === true) return result
  return result.filter((form) => !NON_VERB_ING_WORDS.has(form))
}

function stemCandidates(stem: string): string[] {
  if (/^[^aeiouy]y$/.test(stem)) return [`${stem[0]}ie`]
  const last = stem.at(-1) as string
  if (stem.length >= 2 && stem.at(-2) === last && !/[aeiouy]/.test(last)) {
    return 'lsfz'.includes(last) ? [stem] : [stem.slice(0, -1)]
  }
  if (/[aeioy]$/.test(stem)) return [stem]
  if (SILENT_E_ONLY.test(stem)) return [`${stem}e`]
  if (STEM_VOWEL_CONSONANT.test(stem)) {
    if (ONE_SYLLABLE.test(stem)) return [`${stem}e`]
    if (UNSTRESSED_ENDING.test(stem)) return [stem]
    return [stem, `${stem}e`]
  }
  if (SILENT_E_MAYBE.test(stem)) return [stem, `${stem}e`]
  return [stem]
}

export function baseVerbForms(
  token: string,
  options: VerbFormOptions = {},
): string[] {
  if (!LATIN_WORD.test(token) || !isIngForm(token)) return []
  if (options.knownVerb !== true && NON_VERB_ING_WORDS.has(token)) return []
  return stemCandidates(token.slice(0, -3)).filter(
    (form) => form.length >= MIN_VERB_STEM_LENGTH && HAS_VOWEL.test(form),
  )
}

const VERB_PHRASE_MARKERS: ReadonlySet<string> = new Set([
  'a',
  'an',
  'at',
  'down',
  'for',
  'her',
  'his',
  'in',
  'into',
  'my',
  'off',
  'on',
  'onto',
  'our',
  'out',
  'over',
  'the',
  'their',
  'to',
  'up',
  'with',
  'your',
])

export function verbFormKeys(tokens: readonly string[]): string[] {
  if (tokens.length === 0) return []
  const swapped = (index: number, form: string) =>
    tokens.map((token, at) => (at === index ? form : token)).join('')
  const lastIndex = tokens.length - 1
  const last = tokens[lastIndex] as string
  const first = tokens[0] as string
  const second = tokens[1]
  const leadingVerb =
    second !== undefined &&
    (VERB_PHRASE_MARKERS.has(second) ||
      (isIngForm(first) && singularForms(second).length > 0))
  const keys: string[] = []
  if (isIngForm(last)) {
    for (const form of baseVerbForms(last)) keys.push(swapped(lastIndex, form))
  } else if (!leadingVerb && !tokens.some(isIngForm)) {
    for (const form of ingForms(last)) keys.push(swapped(lastIndex, form))
  }
  if (leadingVerb) {
    const forms = isIngForm(first)
      ? baseVerbForms(first, { knownVerb: true })
      : ingForms(first, { knownVerb: true })
    for (const form of forms) keys.push(swapped(0, form))
  }
  return keys
}
