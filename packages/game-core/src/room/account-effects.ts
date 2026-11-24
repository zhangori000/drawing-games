import type { PlayableWord } from '@drawing-games/word-bank'

import { SHOWDOWN_POINTS_PER_CARD } from '../scoring'
import type { TeamId } from '../types'
import { otherTeam, TEAM_IDS } from '../types'
import type { RoomContext } from './context'
import { emit, updateMatch } from './context'
import { findMember } from './members'
import { addMemberMatchStats } from './records'
import type {
  MatchResult,
  MatchSummaryRecord,
  WordHistoryEvent,
  WordHistoryRole,
} from './records'
import { chosenOption } from './selectors'
import type {
  DraftOption,
  MatchCreditView,
  MatchState,
  RoomMember,
  RoomState,
  RoundState,
  ShowdownCardResult,
  ShowdownTeamState,
} from './types'
import { lookupWord, roomPool, type WordFacts } from './words'

type WordEventsByMember = Map<string, WordHistoryEvent[]>

interface Outcome {
  readonly solved: boolean | null
  readonly solveMs: number | null
  readonly points: number | null
}

const DRAFT_ONLY: Outcome = { solved: null, solveMs: null, points: null }

function wordEvent(
  state: RoomState,
  facts: WordFacts,
  role: WordHistoryRole,
  outcome: Outcome,
  atMs: number,
): WordHistoryEvent {
  return {
    wordId: facts.wordId,
    term: facts.term,
    packId: facts.packId,
    difficulty: facts.difficulty,
    role,
    solved: outcome.solved,
    solveMs: outcome.solveMs,
    points: outcome.points,
    atMs,
    roomCode: state.roomCode,
  }
}

export function optionFacts(option: DraftOption): WordFacts {
  return {
    wordId: option.wordId,
    term: option.term,
    packId: option.packId,
    difficulty: option.difficulty,
  }
}

function push(
  byMember: WordEventsByMember,
  memberId: string,
  event: WordHistoryEvent,
): void {
  const list = byMember.get(memberId)
  if (list === undefined) byMember.set(memberId, [event])
  else list.push(event)
}

export function roundWordEvents(
  state: RoomState,
  round: RoundState,
  pool: readonly PlayableWord[],
  atMs: number,
): WordEventsByMember {
  const byMember: WordEventsByMember = new Map()
  for (const team of TEAM_IDS) {
    const teamRound = round.teams[team]
    const chosen = chosenOption(teamRound)
    if (chosen === null) continue
    const solution = teamRound.solution
    const outcome: Outcome = {
      solved: solution !== null,
      solveMs:
        solution !== null && round.drawingStartedAtMs !== null
          ? solution.atMs - round.drawingStartedAtMs
          : null,
      points: solution?.points ?? null,
    }
    const facts = optionFacts(chosen)
    const absent = new Set(round.absentIds ?? [])
    const former = new Set(teamRound.formerDrawerIds ?? [])
    const lateJoiners = new Set(teamRound.lateJoinerIds ?? [])

    if (!absent.has(teamRound.drawerId)) {
      push(
        byMember,
        teamRound.drawerId,
        wordEvent(state, facts, 'drew', outcome, atMs),
      )
      for (const option of teamRound.options) {
        if (option.wordId === chosen.wordId) continue
        push(
          byMember,
          teamRound.drawerId,
          wordEvent(state, optionFacts(option), 'offered', DRAFT_ONLY, atMs),
        )
      }
    }
    for (const formerId of former) {
      if (formerId === teamRound.drawerId) continue
      if (findMember(state, formerId)?.left === true) continue
      for (const option of teamRound.options) {
        push(
          byMember,
          formerId,
          wordEvent(state, optionFacts(option), 'offered', DRAFT_ONLY, atMs),
        )
      }
    }
    for (const replacement of teamRound.replacements) {
      push(
        byMember,
        replacement.actorId,
        wordEvent(
          state,
          lookupWord(pool, replacement.replacedWordId),
          replacement.reason === 'seen-before'
            ? 'seen-report'
            : 'unknown-report',
          DRAFT_ONLY,
          atMs,
        ),
      )
    }
    for (const member of state.members) {
      if (
        member.team !== team ||
        member.left === true ||
        member.id === teamRound.drawerId ||
        former.has(member.id) ||
        lateJoiners.has(member.id) ||
        absent.has(member.id)
      ) {
        continue
      }
      const role = solution?.guesserId === member.id ? 'guessed' : 'missed'
      push(byMember, member.id, wordEvent(state, facts, role, outcome, atMs))
    }
  }
  return byMember
}

export function showdownCardEvents(
  state: RoomState,
  card: WordFacts,
  drawerId: string | null,
  guesserId: string | null,
  outcome: Outcome,
  atMs: number,
): WordEventsByMember {
  const byMember: WordEventsByMember = new Map()
  const event = (role: WordHistoryRole): WordHistoryEvent => ({
    ...wordEvent(state, card, role, outcome, atMs),
    showdown: true,
  })
  if (drawerId !== null) push(byMember, drawerId, event('drew'))
  if (guesserId !== null) push(byMember, guesserId, event('guessed'))
  return byMember
}

export function showdownResultEvents(
  state: RoomState,
  teamState: ShowdownTeamState,
  result: ShowdownCardResult,
): WordEventsByMember {
  const card = teamState.cards[result.cardIndex]
  if (card === undefined) return new Map()
  const solved = result.guesserId !== null
  return showdownCardEvents(
    state,
    optionFacts(card),
    result.drawerAbsent === true ? null : result.drawerId,
    result.guesserId,
    {
      solved,
      solveMs: result.solveMs,
      points: solved ? SHOWDOWN_POINTS_PER_CARD : null,
    },
    result.atMs,
  )
}

export function emitWordEvents(
  ctx: RoomContext,
  byMember: WordEventsByMember,
): void {
  for (const [memberId, events] of byMember) {
    const member = findMember(ctx.state, memberId)
    if (member === undefined || member.kind !== 'human') continue
    if (member.accountId === null || events.length === 0) continue
    emit(ctx, { type: 'account.words', accountId: member.accountId, events })
  }
}

function resultFor(match: MatchState, team: TeamId): MatchResult {
  if (match.winner === null) return 'tie'
  return match.winner === team ? 'win' : 'loss'
}

function tookPart(match: MatchState, member: RoomMember): boolean {
  const stats = match.stats[member.id]
  if (stats === undefined) return false
  if (stats.guessesSubmitted > 0) return true
  const presentForRound = match.history.some(
    (round) =>
      round.endedAtMs !== null &&
      member.joinedAtMs <= round.endedAtMs &&
      !(round.absentIds ?? []).includes(member.id),
  )
  if (presentForRound) return true
  const showdown = match.showdown
  if (showdown === null) return false
  return TEAM_IDS.some((team) =>
    (showdown.teams[team].results ?? []).some(
      (result) =>
        (result.drawerId === member.id && result.drawerAbsent !== true) ||
        result.guesserId === member.id,
    ),
  )
}

function matchSummaryFor(
  ctx: RoomContext,
  match: MatchState,
  member: RoomMember,
): MatchSummaryRecord | null {
  const stats = match.stats[member.id]
  if (stats === undefined || !tookPart(match, member)) return null
  return {
    roomCode: ctx.state.roomCode,
    matchNumber: match.number,
    endedAtMs: match.endedAtMs ?? ctx.now,
    team: member.team,
    result: resultFor(match, member.team),
    teamScore: match.scores[member.team],
    opponentScore: match.scores[otherTeam(member.team)],
    endedReason: match.endedReason ?? 'completed',
    withBots: match.withBots,
    roundsPlayed: match.completedRounds,
    stats,
  }
}

export function emitMatchSummaries(ctx: RoomContext, match: MatchState): void {
  const seatsByAccount = new Map<string, RoomMember[]>()
  for (const member of ctx.state.members) {
    if (member.kind !== 'human' || member.accountId === null) continue
    const seats = seatsByAccount.get(member.accountId)
    if (seats === undefined) seatsByAccount.set(member.accountId, [member])
    else seats.push(member)
  }
  const sentTo: Record<string, string> = {}
  for (const [accountId, seats] of seatsByAccount) {
    const summaries = seats.flatMap((seat) => {
      const summary = matchSummaryFor(ctx, match, seat)
      if (summary === null) return []
      sentTo[seat.id] = accountId
      return [summary]
    })
    const latest = summaries.at(-1)
    if (latest === undefined) continue
    const stats = summaries
      .map((summary) => summary.stats)
      .reduce(addMemberMatchStats)
    emit(ctx, {
      type: 'account.match',
      accountId,
      summary: { ...latest, stats },
    })
  }
  updateMatch(ctx, (current) => ({
    ...current,
    summaryAccountIds: { ...current.summaryAccountIds, ...sentTo },
  }))
}

function memberMatchEvents(
  state: RoomState,
  match: MatchState,
  member: RoomMember,
): WordHistoryEvent[] {
  const pool = roomPool(state.settings)
  const events: WordHistoryEvent[] = []
  for (const round of match.history) {
    const endedAtMs = round.endedAtMs
    if (endedAtMs === null || member.joinedAtMs > endedAtMs) continue
    const byMember = roundWordEvents(state, round, pool, endedAtMs)
    events.push(...(byMember.get(member.id) ?? []))
  }
  const showdown = match.showdown
  if (showdown !== null) {
    const cardEvents: WordHistoryEvent[] = []
    for (const team of TEAM_IDS) {
      const teamState = showdown.teams[team]
      for (const result of teamState.results ?? []) {
        const byMember = showdownResultEvents(state, teamState, result)
        cardEvents.push(...(byMember.get(member.id) ?? []))
      }
    }
    events.push(...cardEvents.sort((left, right) => left.atMs - right.atMs))
  }
  return events
}

function isCredited(match: MatchState, memberId: string): boolean {
  return match.creditedMemberIds?.includes(memberId) ?? false
}

export function markMatchCredited(ctx: RoomContext, memberId: string): void {
  const match = ctx.state.match
  if (match === null || isCredited(match, memberId)) return
  updateMatch(ctx, (current) => ({
    ...current,
    creditedMemberIds: [...(current.creditedMemberIds ?? []), memberId],
  }))
}

export function initialCreditedMemberIds(
  members: readonly RoomMember[],
): string[] {
  return members
    .filter((member) => member.kind === 'human' && member.accountId !== null)
    .map((member) => member.id)
}

function summaryAccountOf(
  match: MatchState,
  member: RoomMember,
): string | null {
  const sent = match.summaryAccountIds
  if (sent !== undefined) return sent[member.id] ?? null
  return isCredited(match, member.id) && tookPart(match, member)
    ? member.accountId
    : null
}

function summarySettled(match: MatchState, member: RoomMember): boolean {
  if (match.summaryAccountIds === undefined) return isCredited(match, member.id)
  return match.summaryAccountIds[member.id] !== undefined
}

export function creditLinkedMember(ctx: RoomContext, memberId: string): void {
  const match = ctx.state.match
  if (match === null || ctx.state.phase === 'lobby') return
  const member = findMember(ctx.state, memberId)
  if (member === undefined || member.kind !== 'human') return
  const accountId = member.accountId
  if (accountId === null) return
  if (!isCredited(match, memberId)) {
    markMatchCredited(ctx, memberId)
    const events = memberMatchEvents(ctx.state, match, member)
    if (events.length > 0) {
      emit(ctx, { type: 'account.words', accountId, events })
    }
  }
  if (match.endedAtMs === null || summarySettled(match, member)) return
  const summary = matchSummaryFor(ctx, match, member)
  if (summary === null) return
  emit(ctx, { type: 'account.match', accountId, summary })
  updateMatch(ctx, (current) => ({
    ...current,
    summaryAccountIds: { ...current.summaryAccountIds, [memberId]: accountId },
  }))
}

export function matchCreditFor(
  state: RoomState,
  member: RoomMember,
): MatchCreditView | null {
  const match = state.match
  if (state.phase !== 'stats' || match === null || match.endedAtMs === null) {
    return null
  }
  const own = summaryAccountOf(match, member)
  if (own !== null) return { played: tookPart(match, member), savedTo: own }
  const account = member.accountId
  const viaOtherSeat =
    account !== null &&
    Object.entries(match.summaryAccountIds ?? {}).some(
      ([seatId, sentTo]) => seatId !== member.id && sentTo === account,
    )
  return viaOtherSeat
    ? { played: true, savedTo: account }
    : { played: tookPart(match, member), savedTo: null }
}
