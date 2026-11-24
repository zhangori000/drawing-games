import type { TeamId, TeamScores } from '../types'
import { otherTeam, TEAM_IDS } from '../types'
import { teamRoster } from './members'
import { sharedWordOn, type RoomSettings } from './settings'
import type { RoomMember, RoomState, RoundState } from './types'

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

export function picksOwnWord(round: RoundState, team: TeamId): boolean {
  return round.wordPicker === undefined || round.wordPicker === team
}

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
