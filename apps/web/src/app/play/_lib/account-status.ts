import type { MeView } from '@drawing-games/game-core'

export type FinalAccountStatus =
  | { readonly kind: 'saved'; readonly username: string }
  | { readonly kind: 'can-save' }
  | {
      readonly kind: 'saved-elsewhere'
      readonly savedTo: string
      readonly username: string | null
    }
  | {
      readonly kind: 'next-only'
      readonly username: string | null
      readonly played: boolean
    }

export function finalAccountStatus(me: MeView): FinalAccountStatus {
  const username = me.accountId
  const credit = me.matchCredit ?? { played: true, savedTo: username }
  if (credit.savedTo !== null) {
    return credit.savedTo === username
      ? { kind: 'saved', username: credit.savedTo }
      : { kind: 'saved-elsewhere', savedTo: credit.savedTo, username }
  }
  if (credit.played && username === null) return { kind: 'can-save' }
  return { kind: 'next-only', username, played: credit.played }
}

export function playedFinishedMatch(me: MeView): boolean {
  return me.matchCredit?.played ?? true
}
