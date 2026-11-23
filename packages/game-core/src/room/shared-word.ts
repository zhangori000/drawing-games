import type { TeamId, TeamScores } from '../types'
import { otherTeam, TEAM_IDS } from '../types'
import { teamRoster } from './members'
import { sharedWordOn, type RoomSettings } from './settings'
import type { RoomMember, RoomState, RoundState } from './types'

/**
 * The team whose drawer picks the shared word for the next round, or
 * undefined when each team picks its own word. `trailing` gives the pick to
 * the team behind, `leading` to the team ahead; a tie, and `alternate`
 * always, give it to the team that did not pick the previous shared word in
 * this match (Team 1 picks the first). Deterministic: scores and history only.
 */
export function chooseWordPicker(
  settings: RoomSettings,
  scores: TeamScores,
  history: readonly RoundState[],
): TeamId | undefined {
  if (!sharedWordOn(settings)) return undefined
  const previous = [...history]
    .reverse()
    .find((round) => round.wordPicker !== undefined)?.wordPicker
  const nextInTurn: TeamId = previous === undefined ? 'A' : otherTeam(previous)
  const mode = settings.sharedWordPicker ?? 'trailing'
  if (mode === 'alternate' || scores.A === scores.B) return nextInTurn
  const behind: TeamId = scores.A < scores.B ? 'A' : 'B'
  return mode === 'trailing' ? behind : otherTeam(behind)
}

/**
 * Whether `team`'s drawer has a draft of their own this round: always when
 * each team picks its own word, only the picker's in a shared-word round.
 */
export function picksOwnWord(round: RoundState, team: TeamId): boolean {
  return round.wordPicker === undefined || round.wordPicker === team
}

/**
 * The other players who will meet a drawer's word, so the draft can steer
 * away from words they have seen: the drawer's teammates, and in a
 * shared-word round everyone else in the room, since both teams draw and
 * guess it.
 */
export function wordAudience(
  state: RoomState,
  drawer: RoomMember,
  shared: boolean,
): RoomMember[] {
  const teams = shared ? TEAM_IDS : [drawer.team]
  return teams
    .flatMap((team) => teamRoster(state, team))
    .filter((member) => member.id !== drawer.id)
}
