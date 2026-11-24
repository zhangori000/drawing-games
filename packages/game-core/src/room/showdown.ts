import {
  SHOWDOWN_FIRST_CLEAR_BONUS,
  SHOWDOWN_POINTS_PER_CARD,
} from '../scoring'
import type { TeamId } from '../types'
import { TEAM_IDS } from '../types'
import { emitWordEvents, showdownResultEvents } from './account-effects'
import { clearBots, dropBotCanvas, planBotsForCanvas } from './bots'
import { SHOWDOWN_BOT_CARD_BUDGET_MS } from './constants'
import type { RoomContext } from './context'
import {
  emit,
  patchState,
  requireMatch,
  requireShowdown,
  updateMatch,
  updateShowdown,
  updateShowdownTeam,
  updateStats,
} from './context'
import { endMatch } from './match'
import { findMember, nextRotationDrawer } from './members'
import { chosenOption, extendLargestLead } from './selectors'
import type {
  DraftOption,
  ShowdownCardResult,
  ShowdownTeamState,
} from './types'

function showdownCanvasId(
  matchNumber: number,
  team: TeamId,
  cardIndex: number,
): string {
  return `m${matchNumber}-sd-${team}-${cardIndex}`
}

function showdownCardsFor(ctx: RoomContext, team: TeamId): DraftOption[] {
  return requireMatch(ctx.state).history.flatMap((round) => {
    const chosen = chosenOption(round.teams[team])
    return chosen === null ? [] : [chosen]
  })
}

function relayDrawerId(
  ctx: RoomContext,
  team: TeamId,
  afterId: string | null,
): string {
  return nextRotationDrawer(ctx.state, team, afterId, ctx.now).id
}

function openCard(ctx: RoomContext, team: TeamId): void {
  const teamState = requireShowdown(ctx.state).teams[team]
  const card = teamState.cards[teamState.cardIndex]
  if (card === undefined || teamState.drawerId === null) return
  emit(ctx, { type: 'canvas.reset', canvasId: teamState.canvasId, team })
  planBotsForCanvas(ctx, {
    team,
    canvasId: teamState.canvasId,
    drawerId: teamState.drawerId,
    term: card.term,
    aliases: card.aliases,
    difficulty: card.difficulty,
    canMiss: false,
    budgetMs: SHOWDOWN_BOT_CARD_BUDGET_MS,
    reservedTerms: teamState.cards.map((entry) => entry.term),
  })
}

export function startShowdown(ctx: RoomContext): void {
  const match = requireMatch(ctx.state)
  const settings = ctx.state.settings
  const deadlineAtMs = ctx.now + settings.showdownSeconds * 1000
  const lastRound = match.history[match.history.length - 1]
  const relayTeam = (team: TeamId): ShowdownTeamState => {
    const cards = ctx.rng.shuffle(showdownCardsFor(ctx, team))
    return {
      team,
      cards,
      cardIndex: 0,
      drawerId:
        cards.length === 0
          ? null
          : relayDrawerId(ctx, team, lastRound?.teams[team].drawerId ?? null),
      relayTurn: 0,
      canvasId: showdownCanvasId(match.number, team, 0),
      cardStartedAtMs: ctx.now,
      strokeCount: 0,
      firstStrokeAtMs: null,
      guesses: [],
      finishedAtMs: cards.length === 0 ? ctx.now : null,
      results: [],
    }
  }
  const teams = { A: relayTeam('A'), B: relayTeam('B') }
  updateMatch(ctx, (current) => ({
    ...current,
    showdown: {
      startedAtMs: ctx.now,
      deadlineAtMs,
      teams,
      firstClearTeam: null,
      endedAtMs: null,
    },
    guessLimits: {},
  }))
  patchState(ctx, {
    phase: 'showdown',
    phaseStartedAtMs: ctx.now,
    phaseDeadlineAtMs: deadlineAtMs,
  })
  for (const team of TEAM_IDS) openCard(ctx, team)
}

function addShowdownPoints(
  ctx: RoomContext,
  team: TeamId,
  points: number,
): void {
  updateMatch(ctx, (match) => {
    const scores = { ...match.scores, [team]: match.scores[team] + points }
    return {
      ...match,
      showdownPoints: {
        ...match.showdownPoints,
        [team]: match.showdownPoints[team] + points,
      },
      scores,
      largestLead: extendLargestLead(match.largestLead, scores),
    }
  })
}

function creditShowdownCardDrawn(ctx: RoomContext, drawerId: string): void {
  updateStats(ctx, drawerId, (stats) => ({
    ...stats,
    showdownCardsDrawn: stats.showdownCardsDrawn + 1,
  }))
}

function finishActiveCard(
  ctx: RoomContext,
  team: TeamId,
  guesserId: string | null,
): boolean {
  const active = requireShowdown(ctx.state).teams[team]
  const card = active.cards[active.cardIndex]
  if (card === undefined || active.drawerId === null) return false
  const drawer = findMember(ctx.state, active.drawerId)
  const drawerAbsent =
    drawer !== undefined &&
    drawer.kind === 'human' &&
    !drawer.connected &&
    drawer.lastSeenAtMs <= active.cardStartedAtMs
  const result: ShowdownCardResult = {
    cardIndex: active.cardIndex,
    drawerId: active.drawerId,
    guesserId,
    ...(drawerAbsent ? { drawerAbsent: true } : {}),
    solveMs: guesserId === null ? null : ctx.now - active.cardStartedAtMs,
    atMs: ctx.now,
  }
  updateShowdownTeam(ctx, team, (teamState) => ({
    ...teamState,
    results: [...(teamState.results ?? []), result],
  }))
  if (!drawerAbsent) creditShowdownCardDrawn(ctx, active.drawerId)
  const logged = requireShowdown(ctx.state).teams[team]
  emitWordEvents(ctx, showdownResultEvents(ctx.state, logged, result))
  return true
}

export function clearShowdownCard(
  ctx: RoomContext,
  team: TeamId,
  guesserId: string,
): void {
  const match = requireMatch(ctx.state)
  if (!finishActiveCard(ctx, team, guesserId)) return
  const teamState = requireShowdown(ctx.state).teams[team]

  updateStats(ctx, guesserId, (stats) => ({
    ...stats,
    showdownCardsGuessed: stats.showdownCardsGuessed + 1,
  }))
  addShowdownPoints(ctx, team, SHOWDOWN_POINTS_PER_CARD)
  dropBotCanvas(ctx, teamState.canvasId)

  const cardIndex = teamState.cardIndex + 1
  const finished = cardIndex >= teamState.cards.length
  const relayTurn = teamState.relayTurn + 1
  const { inkTail: _clearedTail, ...cleared } = teamState
  const next: ShowdownTeamState = finished
    ? {
        ...cleared,
        cardIndex,
        drawerId: null,
        guesses: [],
        formerDrawerIds: [],
        lateJoinerIds: [],
        finishedAtMs: ctx.now,
      }
    : {
        ...cleared,
        cardIndex,
        relayTurn,
        drawerId: relayDrawerId(ctx, team, teamState.drawerId),
        canvasId: showdownCanvasId(match.number, team, cardIndex),
        cardStartedAtMs: ctx.now,
        strokeCount: 0,
        inkLength: 0,
        firstStrokeAtMs: null,
        guesses: [],
        formerDrawerIds: [],
        lateJoinerIds: [],
      }
  const firstClear =
    finished && requireShowdown(ctx.state).firstClearTeam === null
  updateShowdown(ctx, (showdown) => ({
    ...showdown,
    teams: { ...showdown.teams, [team]: next },
    firstClearTeam: firstClear ? team : showdown.firstClearTeam,
  }))
  if (firstClear) addShowdownPoints(ctx, team, SHOWDOWN_FIRST_CLEAR_BONUS)

  if (!finished) {
    openCard(ctx, team)
    return
  }
  const showdown = requireShowdown(ctx.state)
  if (TEAM_IDS.every((id) => showdown.teams[id].finishedAtMs !== null)) {
    endShowdown(ctx)
  }
}

export function endShowdown(ctx: RoomContext): void {
  for (const team of TEAM_IDS) finishActiveCard(ctx, team, null)
  updateShowdown(ctx, (current) => ({ ...current, endedAtMs: ctx.now }))
  clearBots(ctx)
  endMatch(ctx, 'completed', null)
}
