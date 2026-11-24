const LEADING_ARTICLES = new Set(['a', 'an', 'the'])

export const STOP_WORDS: ReadonlySet<string> = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'but',
  'by',
  'for',
  'from',
  'in',
  'into',
  'is',
  'it',
  'its',
  'of',
  'on',
  'onto',
  'or',
  'the',
  'to',
  'was',
  'with',
])

const LETTER_FOLDS: Readonly<Record<string, string>> = {
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ø: 'o',
  ł: 'l',
  đ: 'd',
  ð: 'd',
  þ: 'th',
  ı: 'i',
}

export function foldText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[ßæœøłđðþı]/g, (char) => LETTER_FOLDS[char] ?? char)
    .normalize('NFC')
}

export function answerTokens(text: string): string[] {
  const tokens = foldText(text)
    .replace(/&/g, ' and ')
    .replace(/['’‘`ʼ]/g, '')
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((token) => token.length > 0)
  while (tokens.length > 1 && LEADING_ARTICLES.has(tokens[0] as string)) {
    tokens.shift()
  }
  return tokens
}

export function normalizeAnswer(text: string): string {
  return answerTokens(text).join('')
}
