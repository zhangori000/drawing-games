import type { TeamId, TeamScores, WordDifficulty } from '../types'
import { isWithinGrace, teamRoster } from './members'
import type {
  DraftOption,
  MatchState,
  RoomMember,
  RoomState,
  SitOutReason,
  TeamRoundState,
} from './types'

export function chosenOption(teamRound: TeamRoundState): DraftOption | null {
  if (teamRound.chosenWordId === null) return null
  return (
    teamRound.options.find(
      (option) => option.wordId === teamRound.chosenWordId,
    ) ?? null
  )
}

export function requireChosen(teamRound: TeamRoundState): DraftOption {
  const chosen = chosenOption(teamRound)
  if (chosen === null) throw new Error(`Team ${teamRound.team} has no word`)
  return chosen
}

export function isMatchRunning(state: RoomState): boolean {
  return (
    state.match !== null &&
    state.match.endedAtMs === null &&
    state.phase !== 'lobby' &&
    state.phase !== 'stats'
  )
}

export interface ActiveCanvas {
  readonly team: TeamId
  readonly canvasId: string
  readonly drawerId: string
  readonly term: string
  readonly aliases: readonly string[]
  readonly difficulty: WordDifficulty
  readonly strokeCount: number
  readonly inkLength: number
  readonly startedAtMs: number
  readonly formerDrawerIds: readonly string[]
  readonly lateJoinerIds: readonly string[]
}

export interface TurnSitOuts {
  readonly formerDrawerIds?: readonly string[]
  readonly lateJoinerIds?: readonly string[]
}

export function sitOutReason(
  turn: TurnSitOuts,
  memberId: string,
): SitOutReason | null {
  if (turn.formerDrawerIds?.includes(memberId) === true) return 'former-drawer'
  if (turn.lateJoinerIds?.includes(memberId) === true) return 'joined-mid-turn'
  return null
}

export function sitOutIds(turn: TurnSitOuts): string[] {
  return [...(turn.formerDrawerIds ?? []), ...(turn.lateJoinerIds ?? [])]
}

export function activeCanvas(
  state: RoomState,
  team: TeamId,
): ActiveCanvas | null {
  const match = state.match
  if (match === null) return null
  if (state.phase === 'drawing' && match.round !== null) {
    const teamRound = match.round.teams[team]
    const chosen = chosenOption(teamRound)
    if (chosen === null || teamRound.solution !== null) return null
    return {
      team,
      canvasId: teamRound.canvasId,
      drawerId: teamRound.drawerId,
      term: chosen.term,
      aliases: chosen.aliases,
      difficulty: chosen.difficulty,
      strokeCount: teamRound.strokeCount,
      inkLength: teamRound.inkLength ?? 0,
      startedAtMs: match.round.drawingStartedAtMs ?? match.round.startedAtMs,
      formerDrawerIds: teamRound.formerDrawerIds ?? [],
      lateJoinerIds: teamRound.lateJoinerIds ?? [],
    }
  }
  if (state.phase === 'showdown' && match.showdown !== null) {
    const teamState = match.showdown.teams[team]
    const card = teamState.cards[teamState.cardIndex]
    if (card === undefined || teamState.drawerId === null) return null
    return {
      team,
      canvasId: teamState.canvasId,
      drawerId: teamState.drawerId,
      term: card.term,
      aliases: card.aliases,
      difficulty: card.difficulty,
      strokeCount: teamState.strokeCount,
      inkLength: teamState.inkLength ?? 0,
      startedAtMs: teamState.cardStartedAtMs,
      formerDrawerIds: teamState.formerDrawerIds ?? [],
      lateJoinerIds: teamState.lateJoinerIds ?? [],
    }
  }
  return null
}

export function currentDrawerId(state: RoomState, team: TeamId): string | null {
  const match = state.match
  if (match === null) return null
  if (
    (state.phase === 'word-draft' || state.phase === 'drawing') &&
    match.round !== null
  ) {
    return match.round.teams[team].drawerId
  }
  if (state.phase === 'showdown' && match.showdown !== null) {
    return match.showdown.teams[team].drawerId
  }
  return null
}

export function teamElectorate(
  state: RoomState,
  team: TeamId,
  excludeId: string | null,
  now: number,
  alsoExclude: readonly string[] = [],
): RoomMember[] {
  return teamRoster(state, team).filter(
    (member) =>
      member.kind === 'human' &&
      member.id !== excludeId &&
      !alsoExclude.includes(member.id) &&
      isWithinGrace(member, now),
  )
}

export function countVotes(
  votes: Readonly<Record<string, boolean>>,
  electorate: readonly RoomMember[],
): number {
  return electorate.filter((member) => votes[member.id] === true).length
}

export function majorityNeeded(electorateSize: number): number {
  return Math.floor(electorateSize / 2) + 1
}

export function twoThirdsNeeded(electorateSize: number): number {
  return Math.max(1, Math.ceil((2 * electorateSize) / 3))
}

export function roundsWon(match: MatchState, team: TeamId): number {
  return match.history.filter((round) => round.winner === team).length
}

export function extendLargestLead(
  largestLead: TeamScores,
  scores: TeamScores,
): TeamScores {
  return {
    A: Math.max(largestLead.A, scores.A - scores.B),
    B: Math.max(largestLead.B, scores.B - scores.A),
  }
}
