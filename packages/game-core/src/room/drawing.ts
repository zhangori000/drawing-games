import {
  closeOpenBoardsAtRoundEnd,
  countBoardStrokes,
  FRENZY_POINTS_PER_BOARD,
  frenzyDealtWordIds,
  frenzyPoints,
  isFrenzyRound,
  openBoards,
} from './frenzy'
import {
  isNormalizedPoint,
  isStrokeId,
  isStrokeStyle,
  type DrawingAction,
} from '@drawing-games/drawing-model'

import { calculateShutdownBounty, updateWinStreak } from '../scoring'
import type { TeamId } from '../types'
import { TEAM_IDS } from '../types'
import { emitWordEvents, roundWordEvents } from './account-effects'
import { clearBots, planBotOutlineOnReveal, planBotsForCanvas } from './bots'
import { MAX_OPS_PER_BATCH, MAX_POINTS_PER_APPEND } from './constants'
import type { RoomContext } from './context'
import {
  emit,
  patchState,
  reject,
  requireMatch,
  requireRound,
  requireShowdown,
  updateMatch,
  updateMember,
  updateShowdownTeam,
  updateStats,
  updateTeamRound,
} from './context'
import { findActiveMember, rememberWords } from './members'
import { effectiveWordLengthMode } from './settings'
import { chosenOption, extendLargestLead, requireChosen } from './selectors'
import type { InkTail, RoomCommand, RoundState } from './types'
import { hintUnlocksAtMs, hintVotePasses } from './votes'
import { recordChosenWords, roomPool } from './words'

type Command<T extends RoomCommand['type']> = Extract<RoomCommand, { type: T }>

export function startDrawing(ctx: RoomContext): void {
  const round = requireRound(ctx.state)
  const settings = ctx.state.settings
  const drawingDeadlineAtMs = ctx.now + settings.drawingSeconds * 1000
  const chosenByTeam = TEAM_IDS.map((team) => requireChosen(round.teams[team]))
  const chosen = chosenByTeam.filter(
    (card, index) =>
      chosenByTeam.findIndex((other) => other.wordId === card.wordId) === index,
  )

  updateMatch(ctx, (match) => ({
    ...match,
    round: { ...round, drawingStartedAtMs: ctx.now, drawingDeadlineAtMs },
  }))
  patchState(ctx, {
    phase: 'drawing',
    phaseStartedAtMs: ctx.now,
    phaseDeadlineAtMs: drawingDeadlineAtMs,
  })
  recordChosenWords(ctx, chosen)

  const reservedTerms = TEAM_IDS.flatMap((team) =>
    round.teams[team].options.map((option) => option.term),
  )
  for (const team of TEAM_IDS) {
    const teamRound = round.teams[team]
    const word = requireChosen(teamRound)
    planBotsForCanvas(ctx, {
      team,
      canvasId: teamRound.canvasId,
      drawerId: teamRound.drawerId,
      term: word.term,
      aliases: word.aliases,
      difficulty: word.difficulty,
      budgetMs: settings.drawingSeconds * 1000,
      reservedTerms,
    })
  }
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function isValidDrawingAction(op: unknown): op is DrawingAction {
  if (typeof op !== 'object' || op === null) return false
  const action = op as { readonly type?: unknown } & Record<string, unknown>
  switch (action.type) {
    case 'stroke.begin':
      return (
        isStrokeId(action.strokeId) &&
        isNormalizedPoint(action.point) &&
        isStrokeStyle(action.style)
      )
    case 'stroke.append':
      return (
        isStrokeId(action.strokeId) &&
        isNonNegativeInteger(action.startPointIndex) &&
        Array.isArray(action.points) &&
        action.points.length >= 1 &&
        action.points.length <= MAX_POINTS_PER_APPEND &&
        action.points.every(isNormalizedPoint)
      )
    case 'stroke.end':
      return (
        isStrokeId(action.strokeId) &&
        isNonNegativeInteger(action.pointCount) &&
        action.pointCount >= 1
      )
    case 'stroke.delete':
      return isStrokeId(action.strokeId)
    case 'drawing.clear':
    case 'drawing.undo':
    case 'drawing.redo':
      return true
    default:
      return false
  }
}

interface OpenStroke {
  readonly strokeId: string
  readonly x: number
  readonly y: number
  readonly pointCount: number
}

interface InkCounters {
  readonly strokeCount: number
  readonly inkLength?: number
  readonly inkTail?: InkTail
  readonly firstStrokeAtMs: number | null
}

interface AcceptedOps {
  readonly strokesBegun: number
  readonly strokesEnded: number
  readonly inkLength: number
  readonly strokeLeftOpen: OpenStroke | null
}

function strokeStillOpen(tail: InkTail | undefined): OpenStroke | null {
  return tail?.pointCount === undefined
    ? null
    : { ...tail, pointCount: tail.pointCount }
}

function tallyOpsTheCanvasAccepts(
  strokeOpenBefore: OpenStroke | null,
  ops: readonly DrawingAction[],
): AcceptedOps {
  let open = strokeOpenBefore
  let strokesBegun = 0
  let strokesEnded = 0
  let inkLength = 0
  for (const op of ops) {
    if (op.type === 'stroke.begin') {
      if (open?.strokeId === op.strokeId) continue
      open = {
        strokeId: op.strokeId,
        x: op.point.x,
        y: op.point.y,
        pointCount: 1,
      }
      strokesBegun += 1
    } else if (op.type === 'stroke.append') {
      if (
        open?.strokeId !== op.strokeId ||
        open.pointCount !== op.startPointIndex
      ) {
        continue
      }
      for (const point of op.points) {
        inkLength += Math.hypot(point.x - open.x, point.y - open.y)
        open = {
          strokeId: open.strokeId,
          x: point.x,
          y: point.y,
          pointCount: open.pointCount + 1,
        }
      }
    } else if (op.type === 'stroke.end') {
      if (open?.strokeId !== op.strokeId || open.pointCount !== op.pointCount) {
        continue
      }
      strokesEnded += 1
      open = null
    } else if (op.type === 'stroke.delete') {
      if (open?.strokeId === op.strokeId) open = null
    } else if (op.type === 'drawing.clear') {
      open = null
    }
  }
  return { strokesBegun, strokesEnded, inkLength, strokeLeftOpen: open }
}

function roundedInkLength(length: number): number {
  return Math.round(length * 10_000) / 10_000
}

export function applyDrawerOps(
  ctx: RoomContext,
  team: TeamId,
  canvasId: string,
  ops: readonly DrawingAction[],
  origin: 'member' | 'bot',
  actorId: string,
): void {
  const inShowdown = ctx.state.phase === 'showdown'
  const canvas: InkCounters = inShowdown
    ? requireShowdown(ctx.state).teams[team]
    : requireRound(ctx.state).teams[team]
  const accepted = tallyOpsTheCanvasAccepts(
    strokeStillOpen(canvas.inkTail),
    ops,
  )
  const counters = {
    strokeCount: canvas.strokeCount + accepted.strokesEnded,
    firstStrokeAtMs:
      canvas.firstStrokeAtMs ?? (accepted.strokesBegun > 0 ? ctx.now : null),
    ...(origin === 'member'
      ? {
          inkLength: roundedInkLength(
            (canvas.inkLength ?? 0) + accepted.inkLength,
          ),
        }
      : {}),
    ...(accepted.strokeLeftOpen === null
      ? {}
      : { inkTail: accepted.strokeLeftOpen }),
  }
  if (inShowdown) {
    updateShowdownTeam(
      ctx,
      team,
      ({ inkTail: _strokeOpenBefore, ...teamState }) => ({
        ...teamState,
        ...counters,
      }),
    )
  } else {
    updateTeamRound(ctx, team, ({ inkTail: _strokeOpenBefore, ...teamRound }) =>
      countBoardStrokes(
        { ...teamRound, ...counters },
        canvasId,
        accepted.strokesEnded,
      ),
    )
  }
  emit(ctx, { type: 'canvas.ops', canvasId, team, ops, origin, actorId })
}

export function handleDrawingOps(
  ctx: RoomContext,
  command: Command<'drawing.ops'>,
): void {
  const actor = findActiveMember(ctx.state, command.actorId)
  if (actor === undefined) reject('NOT_ALLOWED', 'You are not in this room.')
  const match = ctx.state.match
  let canvasId: string | null = null
  if (ctx.state.phase === 'drawing' && isFrenzyRound(match?.round)) {
    const teamRound = match.round.teams[actor.team]
    if (teamRound.drawerId !== actor.id) {
      reject('NOT_ALLOWED', 'Only the drawer can draw.')
    }
    const open = openBoards(teamRound).some(
      (board) => board.canvasId === command.canvasId,
    )
    if (command.canvasId === undefined || !open) {
      reject('STALE_CLIENT', 'That board already has a new word.')
    }
    canvasId = command.canvasId
  } else if (ctx.state.phase === 'drawing' && match?.round) {
    const teamRound = match.round.teams[actor.team]
    if (teamRound.drawerId === actor.id) canvasId = teamRound.canvasId
  } else if (ctx.state.phase === 'showdown' && match?.showdown) {
    const teamState = match.showdown.teams[actor.team]
    if (teamState.drawerId === actor.id && teamState.finishedAtMs === null) {
      canvasId = teamState.canvasId
    }
  }
  if (command.canvasId !== undefined && command.canvasId !== canvasId) {
    reject('STALE_CLIENT', 'That drawing was for a canvas that has ended.')
  }
  if (ctx.state.phase === 'word-draft') {
    reject('NOT_ALLOWED', 'Drawing starts once both words are picked.')
  }
  if (canvasId === null) reject('NOT_ALLOWED', 'Only the drawer can draw.')

  const raw: readonly unknown[] = Array.isArray(command.ops) ? command.ops : []
  if (raw.length < 1 || raw.length > MAX_OPS_PER_BATCH) {
    reject('BAD_COMMAND', `Send 1–${MAX_OPS_PER_BATCH} drawing operations.`)
  }
  const ops: DrawingAction[] = []
  for (const op of raw) {
    if (!isValidDrawingAction(op)) {
      reject('BAD_COMMAND', 'That drawing update was malformed.')
    }
    ops.push(op)
  }
  applyDrawerOps(ctx, actor.team, canvasId, ops, 'member', actor.id)
}

export function handleHintVote(
  ctx: RoomContext,
  command: Command<'hint.vote'>,
): void {
  const actor = findActiveMember(ctx.state, command.actorId)
  if (actor === undefined || actor.kind !== 'human') {
    reject('NOT_ALLOWED', 'You are not in this room.')
  }
  if (ctx.state.phase !== 'drawing') {
    reject('NOT_ALLOWED', 'Hint votes happen while drawing.')
  }
  if (isFrenzyRound(ctx.state.match?.round)) {
    reject('NOT_ALLOWED', 'Frenzy rounds have no hints.')
  }
  if (effectiveWordLengthMode(ctx.state.settings) !== 'hidden-vote') {
    reject('NOT_ALLOWED', 'Length hints are not voted on in this room.')
  }
  const round = requireRound(ctx.state)
  const teamRound = round.teams[actor.team]
  if (teamRound.drawerId === actor.id) {
    reject('NOT_ALLOWED', 'The drawer does not vote on hints.')
  }
  if (teamRound.formerDrawerIds?.includes(actor.id) === true) {
    reject('NOT_ALLOWED', 'You saw this word as the drawer.')
  }
  if (teamRound.lateJoinerIds?.includes(actor.id) === true) {
    reject('NOT_ALLOWED', 'You joined during this turn.')
  }
  if (teamRound.solution !== null) {
    reject('NOT_ALLOWED', 'Your team already solved it.')
  }
  if (teamRound.hint.revealed) {
    reject('NOT_ALLOWED', 'The length is already revealed.')
  }
  const unlocksAt = hintUnlocksAtMs(ctx.state) ?? ctx.now
  if (ctx.now < unlocksAt) {
    reject('NOT_ALLOWED', 'The hint vote has not opened yet.')
  }
  if (typeof command.approve !== 'boolean') {
    reject('BAD_COMMAND', 'Vote yes or no.')
  }

  const votes = { ...teamRound.hint.votes, [actor.id]: command.approve }
  const revealed = hintVotePasses(ctx.state, teamRound, votes, ctx.now)
  updateTeamRound(ctx, actor.team, (current) => ({
    ...current,
    hint: {
      votes,
      revealed,
      revealedAtMs: revealed ? ctx.now : null,
    },
  }))
  if (revealed) planBotOutlineOnReveal(ctx, actor.team)
}

function roundPoints(round: RoundState, team: TeamId): number {
  if (isFrenzyRound(round)) return frenzyPoints(round.teams[team])
  return round.teams[team].solution?.points ?? 0
}

function updateRoundStats(ctx: RoomContext, round: RoundState): void {
  const absent = new Set(round.absentIds ?? [])
  for (const team of TEAM_IDS) {
    const teamRound = round.teams[team]
    if (absent.has(teamRound.drawerId)) continue
    const word = chosenOption(teamRound)
    const solution = teamRound.solution
    const solveMs =
      solution !== null && round.drawingStartedAtMs !== null
        ? solution.atMs - round.drawingStartedAtMs
        : 0
    updateStats(ctx, teamRound.drawerId, (stats) => ({
      ...stats,
      roundsDrawn: stats.roundsDrawn + 1,
      drawingsSolved: stats.drawingsSolved + (solution !== null ? 1 : 0),
      drawerSolveMsTotal: stats.drawerSolveMsTotal + solveMs,
      hardWordsSolved:
        stats.hardWordsSolved +
        (solution !== null && word?.difficulty === 'hard' ? 1 : 0),
    }))
  }
}

function creditAwardedPointsToSolvers(
  ctx: RoomContext,
  scoredRound: RoundState,
): void {
  if (isFrenzyRound(scoredRound)) {
    for (const team of TEAM_IDS) {
      for (const result of scoredRound.teams[team].frenzy?.results ?? []) {
        if (result.outcome !== 'solved' || result.guesserId === null) continue
        updateStats(ctx, result.guesserId, (stats) => ({
          ...stats,
          pointsWon: stats.pointsWon + FRENZY_POINTS_PER_BOARD,
        }))
      }
    }
    return
  }
  for (const team of TEAM_IDS) {
    const solution = scoredRound.teams[team].solution
    if (solution === null) continue
    updateStats(ctx, solution.guesserId, (stats) => ({
      ...stats,
      pointsWon: stats.pointsWon + solution.points,
    }))
  }
}

function updateFrenzyMemory(ctx: RoomContext, round: RoundState): void {
  const words = frenzyDealtWordIds(round)
  const drawers = new Set(TEAM_IDS.map((team) => round.teams[team].drawerId))
  for (const member of ctx.state.members) {
    if (member.kind !== 'human' || member.left === true) continue
    updateMember(ctx, member.id, (current) => {
      let memory = rememberWords(current.memory, 'soft', words)
      if (drawers.has(member.id)) {
        memory = rememberWords(memory, 'avoid', words)
      }
      return { ...current, memory }
    })
  }
}

function updateRoundMemory(ctx: RoomContext, round: RoundState): void {
  if (isFrenzyRound(round)) {
    updateFrenzyMemory(ctx, round)
    return
  }
  const words = TEAM_IDS.flatMap((team) => {
    const chosen = chosenOption(round.teams[team])
    return chosen === null ? [] : [chosen.wordId]
  })
  for (const member of ctx.state.members) {
    if (member.kind !== 'human' || member.left === true) continue
    updateMember(ctx, member.id, (current) => {
      let memory = rememberWords(current.memory, 'soft', words)
      for (const team of TEAM_IDS) {
        const teamRound = round.teams[team]
        const chosen = chosenOption(teamRound)
        if (teamRound.drawerId === member.id && chosen !== null) {
          memory = rememberWords(memory, 'avoid', [chosen.wordId])
        }
      }
      return { ...current, memory }
    })
  }
}

function absentForDrawing(ctx: RoomContext, round: RoundState): string[] {
  const startedAt = round.drawingStartedAtMs ?? ctx.now
  return ctx.state.members
    .filter(
      (member) =>
        member.kind === 'human' &&
        !member.connected &&
        member.lastSeenAtMs <= startedAt,
    )
    .map((member) => member.id)
}

export function endRound(ctx: RoomContext): void {
  const match = requireMatch(ctx.state)
  const live = requireRound(ctx.state)
  const points = { A: roundPoints(live, 'A'), B: roundPoints(live, 'B') }
  const winner: TeamId | null =
    points.A === points.B ? null : points.A > points.B ? 'A' : 'B'
  const shutdownBonus =
    winner === null || isFrenzyRound(live)
      ? 0
      : calculateShutdownBounty({
          roundWinner: winner,
          scoresBeforeRound: live.scoresBeforeRound,
          activeStreakBeforeRound: live.streakBeforeRound,
        })
  const round: RoundState = closeOpenBoardsAtRoundEnd({
    ...live,
    endedAtMs: ctx.now,
    winner,
    shutdownBonus,
    absentIds: absentForDrawing(ctx, live),
  })
  const scores = {
    A: match.scores.A + points.A + (winner === 'A' ? shutdownBonus : 0),
    B: match.scores.B + points.B + (winner === 'B' ? shutdownBonus : 0),
  }
  const largestLead = extendLargestLead(match.largestLead, scores)

  updateMatch(ctx, (current) => ({
    ...current,
    round,
    history: [...current.history, round],
    scores,
    largestLead,
    completedRounds: current.completedRounds + 1,
    winStreak: updateWinStreak(current.winStreak, winner),
    drawerTurns: {
      A: current.drawerTurns.A + 1,
      B: current.drawerTurns.B + 1,
    },
    surrender: null,
    guessLimits: {},
  }))
  updateRoundStats(ctx, round)
  creditAwardedPointsToSolvers(ctx, round)
  updateRoundMemory(ctx, round)
  if (!isFrenzyRound(round)) {
    emitWordEvents(
      ctx,
      roundWordEvents(ctx.state, round, roomPool(ctx.state.settings), ctx.now),
    )
  }
  clearBots(ctx)
  patchState(ctx, {
    phase: 'round-results',
    phaseStartedAtMs: ctx.now,
    phaseDeadlineAtMs: ctx.now + ctx.state.settings.roundResultsSeconds * 1000,
  })
}
