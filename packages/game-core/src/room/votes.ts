import { getSurrenderEligibility } from '../state-machine'
import type { TeamId } from '../types'
import { TEAM_IDS } from '../types'
import { RECONNECT_GRACE_MS, SURRENDER_RULES } from './constants'
import type { RoomContext } from './context'
import { updateTeamRound } from './context'
import { planBotOutlineOnReveal } from './bots'
import { endMatch } from './match'
import { isWithinGrace, teamRoster } from './members'
import {
  countVotes,
  majorityNeeded,
  sitOutIds,
  teamElectorate,
  twoThirdsNeeded,
} from './selectors'
import { effectiveHintUnlockSeconds, effectiveWordLengthMode } from './settings'
import type {
  MatchState,
  RoomMember,
  RoomState,
  SurrenderVoteState,
  TeamRoundState,
} from './types'

type Votes = Readonly<Record<string, boolean>>

export function hintUnlocksAtMs(state: RoomState): number | null {
  const startedAt = state.match?.round?.drawingStartedAtMs ?? null
  return startedAt === null
    ? null
    : startedAt + effectiveHintUnlockSeconds(state.settings) * 1000
}

export function hintElectorate(
  state: RoomState,
  teamRound: TeamRoundState,
  now: number,
): RoomMember[] {
  return teamElectorate(
    state,
    teamRound.team,
    teamRound.drawerId,
    now,
    sitOutIds(teamRound),
  )
}

export function hintVotePasses(
  state: RoomState,
  teamRound: TeamRoundState,
  votes: Votes,
  now: number,
): boolean {
  const electorate = hintElectorate(state, teamRound, now)
  return countVotes(votes, electorate) >= majorityNeeded(electorate.length)
}

function openHintRound(state: RoomState, team: TeamId): TeamRoundState | null {
  if (state.phase !== 'drawing') return null
  if (effectiveWordLengthMode(state.settings) !== 'hidden-vote') return null
  const teamRound = state.match?.round?.teams[team]
  if (teamRound === undefined) return null
  if (teamRound.solution !== null || teamRound.hint.revealed) return null
  return teamRound
}

export function surrenderEligible(state: RoomState, team: TeamId): boolean {
  const match = state.match
  if (match === null || match.endedAtMs !== null) return false
  return getSurrenderEligibility({
    team,
    scores: match.scores,
    completedRounds: match.completedRounds,
    phase: state.phase === 'mode-pick' ? 'lobby' : state.phase,
    settings: SURRENDER_RULES,
  }).eligible
}

function joinedBeforeMatchStarted(
  match: MatchState,
  member: RoomMember,
): boolean {
  return member.joinedAtMs < match.startedAtMs
}

export function startedTheMatch(state: RoomState, member: RoomMember): boolean {
  const match = state.match
  if (match === null) return false
  return match.startingMemberIds === undefined
    ? joinedBeforeMatchStarted(match, member)
    : match.startingMemberIds.includes(member.id)
}

export function surrenderElectorate(
  state: RoomState,
  team: TeamId,
  now: number,
): RoomMember[] {
  return teamRoster(state, team).filter(
    (member) =>
      member.kind === 'human' &&
      startedTheMatch(state, member) &&
      isWithinGrace(member, now),
  )
}

export function surrenderRoundNumber(state: RoomState): number {
  const match = state.match
  return match?.round?.number ?? match?.completedRounds ?? 0
}

function storedSurrenderVote(
  state: RoomState,
  team: TeamId,
): SurrenderVoteState | null {
  const match = state.match
  if (match === null) return null
  const vote = match.surrenderVotes?.[team]
  if (vote !== undefined) return vote
  return match.surrender?.team === team ? match.surrender : null
}

export function currentSurrenderVote(
  state: RoomState,
  team: TeamId,
): SurrenderVoteState | null {
  const vote = storedSurrenderVote(state, team)
  return vote !== null && vote.roundNumber === surrenderRoundNumber(state)
    ? vote
    : null
}

export function currentSurrenderVotes(state: RoomState, team: TeamId): Votes {
  return currentSurrenderVote(state, team)?.votes ?? {}
}

export function surrenderVoteInProgress(
  state: RoomState,
  team: TeamId,
  now: number,
): boolean {
  if (!surrenderEligible(state, team)) return false
  const votes = currentSurrenderVotes(state, team)
  if (!hasYesVote(votes)) return false
  const electorate = surrenderElectorate(state, team, now)
  if (electorate.length === 0) return false
  const undecided = electorate.filter(
    (member) => votes[member.id] === undefined,
  ).length
  return (
    undecided > 0 &&
    countVotes(votes, electorate) + undecided >=
      twoThirdsNeeded(electorate.length)
  )
}

export function surrenderVoteOpen(
  state: RoomState,
  team: TeamId,
  now: number,
): boolean {
  return (
    state.phase === 'round-results' && surrenderVoteInProgress(state, team, now)
  )
}

export function continueHeldBy(state: RoomState, now: number): TeamId | null {
  return TEAM_IDS.find((team) => surrenderVoteOpen(state, team, now)) ?? null
}

export function resultsDeadlineAtMs(
  baseDeadlineAtMs: number,
  vote: SurrenderVoteState | null,
): number {
  const windowEndsAt = vote?.windowEndsAtMs
  return windowEndsAt === undefined
    ? baseDeadlineAtMs
    : Math.max(baseDeadlineAtMs, windowEndsAt)
}

export function resultsDeadlineWithVotes(
  state: RoomState,
  baseDeadlineAtMs: number,
): number {
  return TEAM_IDS.reduce(
    (deadline, team) =>
      resultsDeadlineAtMs(deadline, currentSurrenderVote(state, team)),
    baseDeadlineAtMs,
  )
}

export function surrenderVotePasses(
  state: RoomState,
  team: TeamId,
  votes: Votes,
  now: number,
): boolean {
  const electorate = surrenderElectorate(state, team, now)
  return countVotes(votes, electorate) >= twoThirdsNeeded(electorate.length)
}

export interface VoteResolution {
  readonly vote: 'hint' | 'surrender'
  readonly team: TeamId
  readonly atMs: number
}

function latestRoomChangeAtMs(state: RoomState): number {
  return state.changedAtMs ?? state.lastActivityAtMs
}

function hasYesVote(votes: Votes): boolean {
  return Object.values(votes).some((approve) => approve)
}

function earliestPass(
  state: RoomState,
  team: TeamId,
  fromMs: number,
  passesAt: (nowMs: number) => boolean,
): number | null {
  const expiries = teamRoster(state, team)
    .filter((member) => member.kind === 'human' && !member.connected)
    .map((member) => member.lastSeenAtMs + RECONNECT_GRACE_MS + 1)
    .filter((atMs) => atMs > fromMs)
    .sort((a, b) => a - b)
  for (const atMs of [fromMs, ...expiries]) {
    if (passesAt(atMs)) return atMs
  }
  return null
}

function hintResolution(state: RoomState, team: TeamId): VoteResolution | null {
  const teamRound = openHintRound(state, team)
  const unlocksAt = hintUnlocksAtMs(state)
  if (teamRound === null || unlocksAt === null) return null
  const votes = teamRound.hint.votes
  if (!hasYesVote(votes)) return null
  const fromMs = Math.max(unlocksAt, latestRoomChangeAtMs(state))
  const atMs = earliestPass(state, team, fromMs, (nowMs) =>
    hintVotePasses(state, teamRound, votes, nowMs),
  )
  return atMs === null ? null : { vote: 'hint', team, atMs }
}

function surrenderResolution(
  state: RoomState,
  team: TeamId,
): VoteResolution | null {
  if (!surrenderEligible(state, team)) return null
  const votes = currentSurrenderVotes(state, team)
  if (!hasYesVote(votes)) return null
  const fromMs = Math.max(state.phaseStartedAtMs, latestRoomChangeAtMs(state))
  const atMs = earliestPass(state, team, fromMs, (nowMs) =>
    surrenderVotePasses(state, team, votes, nowMs),
  )
  return atMs === null ? null : { vote: 'surrender', team, atMs }
}

export function nextVoteResolution(state: RoomState): VoteResolution | null {
  let best: VoteResolution | null = null
  for (const team of TEAM_IDS) {
    for (const candidate of [
      hintResolution(state, team),
      surrenderResolution(state, team),
    ]) {
      if (candidate !== null && (best === null || candidate.atMs < best.atMs)) {
        best = candidate
      }
    }
  }
  return best
}

export function revealHint(ctx: RoomContext, team: TeamId): void {
  updateTeamRound(ctx, team, (current) => ({
    ...current,
    hint: { ...current.hint, revealed: true, revealedAtMs: ctx.now },
  }))
  planBotOutlineOnReveal(ctx, team)
}

export function runVoteResolution(
  ctx: RoomContext,
  resolution: VoteResolution,
): void {
  if (resolution.vote === 'hint') revealHint(ctx, resolution.team)
  else endMatch(ctx, 'surrender', resolution.team)
}
