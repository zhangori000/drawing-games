import type {
  MemberView,
  MyTeamRoundView,
  OpponentRoundView,
  TeamId,
} from '@drawing-games/game-core'

export interface RolePlayer {
  readonly id: string
  readonly name: string
  readonly isMe: boolean
}

export interface TeamRoles {
  readonly team: TeamId
  readonly drawer: RolePlayer
  /** Everyone else on the team, the viewer first, then in join order. */
  readonly guessers: readonly RolePlayer[]
}

type Drawer = Pick<MyTeamRoundView, 'team' | 'drawerId' | 'drawerName'>

/**
 * Who draws and who guesses on each team this round, the viewer's team
 * first, so a screen can name both drawers and both sets of guessers.
 */
export function roundRoles({
  members,
  meId,
  mine,
  opponent,
}: {
  readonly members: readonly Pick<MemberView, 'id' | 'displayName' | 'team'>[]
  readonly meId: string
  readonly mine: Drawer
  readonly opponent: Pick<OpponentRoundView, keyof Drawer>
}): readonly [TeamRoles, TeamRoles] {
  const rolesOf = (side: Drawer): TeamRoles => {
    const guessers = members
      .filter(
        (member) => member.team === side.team && member.id !== side.drawerId,
      )
      .map((member) => ({
        id: member.id,
        name: member.displayName,
        isMe: member.id === meId,
      }))
    return {
      team: side.team,
      drawer: {
        id: side.drawerId,
        name: side.drawerName,
        isMe: side.drawerId === meId,
      },
      // A long list is cut short on a phone; the viewer must not be the cut.
      guessers: [
        ...guessers.filter((guesser) => guesser.isMe),
        ...guessers.filter((guesser) => !guesser.isMe),
      ],
    }
  }
  return [rolesOf(mine), rolesOf(opponent)]
}
