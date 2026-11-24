import type { HintView } from '@drawing-games/game-core'

export type RevealState =
  | { readonly kind: 'revealed' }
  | { readonly kind: 'never' }
  | { readonly kind: 'locked'; readonly secondsLeft: number }
  | { readonly kind: 'open'; readonly voted: boolean }
  | { readonly kind: 'closed' }

export interface RevealInput {
  readonly hint: HintView
  readonly secondsUntilUnlock: number | null
  readonly solved: boolean
  readonly guessing: boolean
}

export function revealState(input: RevealInput): RevealState {
  const { hint, secondsUntilUnlock, solved, guessing } = input
  if (hint.revealed) return { kind: 'revealed' }
  if (hint.mode === 'hidden') return { kind: 'never' }
  if (hint.mode === 'shown') return { kind: 'revealed' }
  if (solved || !guessing) return { kind: 'closed' }
  if (hint.canVote) return { kind: 'open', voted: hint.myVote === true }
  if (secondsUntilUnlock !== null && secondsUntilUnlock > 0) {
    return { kind: 'locked', secondsLeft: secondsUntilUnlock }
  }
  if (hint.unlocksAtMs === null) return { kind: 'closed' }
  return { kind: 'open', voted: hint.myVote === true }
}

export function describePattern(pattern: string): string {
  const groups = pattern
    .split(/\s{2,}/)
    .map((group) => group.replace(/[^_]/g, '').length)
    .filter((count) => count > 0)
  const total = groups.reduce((sum, count) => sum + count, 0)
  if (groups.length <= 1) return `${total} letters`
  return `${total} letters: ${groups.join(' + ')}`
}

export function patternWords(pattern: string): string[] {
  return pattern
    .trim()
    .split(/\s{2,}/)
    .map((word) => word.replace(/\s/g, ''))
    .filter((word) => word.length > 0)
}
