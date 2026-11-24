import type { MemberView, TeamId } from '@drawing-games/game-core'

export interface TurnPresenceInput {
  readonly members: readonly MemberView[]
  readonly team: TeamId
  readonly meId: string
  readonly drawerId: string | null
  readonly amDrawer: boolean
  readonly done: boolean
}

export interface TurnPresenceNotice {
  readonly message: string
  readonly short: string | null
}

export function turnPresenceNotice(
  input: TurnPresenceInput,
): TurnPresenceNotice | null {
  if (input.done) return null
  if (input.amDrawer) {
    const guessers = input.members.filter(
      (member) => member.team === input.team && member.id !== input.meId,
    )
    if (guessers.length === 0 || guessers.some((member) => member.connected)) {
      return null
    }
    return {
      message:
        'Nobody on your team is online to guess right now. Keep drawing for when they’re back.',
      short: null,
    }
  }
  if (input.drawerId === null || input.drawerId === input.meId) return null
  const drawer = input.members.find((member) => member.id === input.drawerId)
  if (!drawer || drawer.connected) return null
  return {
    message: `${drawer.displayName} lost connection. Waiting for them to come back.`,
    short: `${drawer.displayName} lost connection`,
  }
}
