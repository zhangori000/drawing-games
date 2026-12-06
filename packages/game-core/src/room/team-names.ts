import { TEAM_NAMES } from './settings'
import { cleanDisplayName } from './text'
import type { RoomState } from './types'
import type { TeamId } from '../types'

/** A team name fits on a phone next to the team's dot and player count. */
export const MAX_TEAM_NAME_LENGTH = 20

/**
 * The name a team plays under: what its players chose in the lobby, or the
 * default "Team 1" / "Team 2" until they choose one.
 */
export function teamName(
  state: Pick<RoomState, 'teamNames'>,
  team: TeamId,
): string {
  return state.teamNames?.[team] ?? TEAM_NAMES[team]
}

/**
 * Cleans a typed team name the way display names are cleaned (spaces folded,
 * invisible characters dropped, cut to length). Blank means "go back to the
 * default name", so it returns null.
 */
export function cleanTeamName(raw: unknown): string | null {
  return cleanDisplayName(raw, MAX_TEAM_NAME_LENGTH)
}
