import { FALLBACK_DISPLAY_NAME, MAX_DISPLAY_NAME_LENGTH } from './constants'

const INVISIBLE_CHARACTERS = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu

const BLANK_CHARACTERS = /[\s\p{M}\u115f\u1160\u3164\uffa0\u2800]/gu

export function cleanText(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(INVISIBLE_CHARACTERS, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function codePointLength(text: string): number {
  return Array.from(text).length
}

function truncateCodePoints(text: string, max: number): string {
  const points = Array.from(text)
  return points.length <= max ? text : points.slice(0, max).join('').trimEnd()
}

export function hasVisibleCharacter(text: string): boolean {
  return text.replace(BLANK_CHARACTERS, '').length > 0
}

export function cleanDisplayName(
  raw: unknown,
  maxLength: number = MAX_DISPLAY_NAME_LENGTH,
): string | null {
  const cleaned = typeof raw === 'string' ? cleanText(raw) : ''
  const name = truncateCodePoints(cleaned, maxLength)
  return hasVisibleCharacter(name) ? name : null
}

export function sanitizeDisplayName(raw: unknown): string {
  return cleanDisplayName(raw) ?? FALLBACK_DISPLAY_NAME
}

export function dedupeDisplayName(
  name: string,
  taken: readonly string[],
): string {
  const lowerTaken = new Set(taken.map((entry) => entry.toLowerCase()))
  if (!lowerTaken.has(name.toLowerCase())) return name
  for (let suffix = 2; ; suffix += 1) {
    const tail = ` ${suffix}`
    const base = truncateCodePoints(name, MAX_DISPLAY_NAME_LENGTH - tail.length)
    const candidate = `${base}${tail}`
    if (!lowerTaken.has(candidate.toLowerCase())) return candidate
  }
}
