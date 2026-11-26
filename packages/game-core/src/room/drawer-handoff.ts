import { isFrenzyRound, openBoards, replanFrenzyBots } from './frenzy'
import type { TeamId } from '../types'
import { TEAM_IDS } from '../types'
import { dropBotCanvas, planBotDraftPick, planBotsForCanvas } from './bots'
import { RECONNECT_GRACE_MS, SHOWDOWN_BOT_CARD_BUDGET_MS } from './constants'
import type { RoomContext } from './context'
import { updateShowdownTeam, updateTeamRound } from './context'
import { findMember, nextTeammate, teamRoster } from './members'
import { chosenOption, sitOutIds } from './selectors'
import { picksOwnWord } from './shared-word'
import type { RoomMember, RoomState } from './types'

function withFormerDrawer(
  former: readonly string[] | undefined,
  drawerId: string,
): string[] {
  const list = former ?? []
  return list.includes(drawerId) ? [...list] : [...list, drawerId]
}

function handOffRound(
  ctx: RoomContext,
  team: TeamId,
  fromId: string,
  next: RoomMember,
): void {
  const round = ctx.state.match?.round
  if (round === null || round === undefined) return
  const teamRound = round.teams[team]
  if (teamRound.drawerId !== fromId || teamRound.solution !== null) return
  updateTeamRound(ctx, team, (current) => ({
    ...current,
    drawerId: next.id,
    formerDrawerIds: withFormerDrawer(current.formerDrawerIds, fromId),
    ...(current.highlightedWordId == null ? {} : { highlightedWordId: null }),
  }))

  if (ctx.state.phase === 'word-draft') {
    if (teamRound.chosenWordId === null && picksOwnWord(round, team)) {
      planBotDraftPick(ctx, next.id)
    }
    return
  }
  if (isFrenzyRound(round)) {
    for (const board of openBoards(teamRound)) {
      if (board.canvasId !== null) dropBotCanvas(ctx, board.canvasId)
    }
    replanFrenzyBots(ctx, team)
    return
  }
  const word = chosenOption(teamRound)
  if (word === null) return
  dropBotCanvas(ctx, teamRound.canvasId)
  planBotsForCanvas(ctx, {
    team,
    canvasId: teamRound.canvasId,
    drawerId: next.id,
    term: word.term,
    aliases: word.aliases,
    difficulty: word.difficulty,
    budgetMs: Math.max(0, (round.drawingDeadlineAtMs ?? ctx.now) - ctx.now),
    reservedTerms: TEAM_IDS.flatMap((id) =>
      round.teams[id].options.map((option) => option.term),
    ),
  })
}

function handOffShowdownCard(
  ctx: RoomContext,
  team: TeamId,
  fromId: string,
  next: RoomMember,
): void {
  const teamState = ctx.state.match?.showdown?.teams[team]
  if (teamState === undefined || teamState.drawerId !== fromId) return
  const card = teamState.cards[teamState.cardIndex]
  if (card === undefined || teamState.finishedAtMs !== null) return
  updateShowdownTeam(ctx, team, (current) => ({
    ...current,
    drawerId: next.id,
    formerDrawerIds: withFormerDrawer(current.formerDrawerIds, fromId),
  }))
  dropBotCanvas(ctx, teamState.canvasId)
  planBotsForCanvas(ctx, {
    team,
    canvasId: teamState.canvasId,
    drawerId: next.id,
    term: card.term,
    aliases: card.aliases,
    difficulty: card.difficulty,
    canMiss: false,
    budgetMs: SHOWDOWN_BOT_CARD_BUDGET_MS,
    reservedTerms: teamState.cards.map((entry) => entry.term),
  })
}

function handOff(
  ctx: RoomContext,
  team: TeamId,
  fromId: string,
  next: RoomMember,
): void {
  const phase = ctx.state.phase
  if (phase === 'word-draft' || phase === 'drawing') {
    handOffRound(ctx, team, fromId, next)
  } else if (phase === 'showdown') {
    handOffShowdownCard(ctx, team, fromId, next)
  }
}

export function handOffDrawerTurn(ctx: RoomContext, leaverId: string): void {
  const leaver = findMember(ctx.state, leaverId)
  if (leaver === undefined) return
  const next = nextTeammate(ctx.state, leaver.team, leaverId, ctx.now)
  if (next !== null) handOff(ctx, leaver.team, leaverId, next)
}

export function markLateJoiner(ctx: RoomContext, member: RoomMember): void {
  const turn = liveTurn(ctx.state, member.team)
  if (turn === null || turn.sitOutIds.includes(member.id)) return
  const withJoiner = <T extends { readonly lateJoinerIds?: readonly string[] }>(
    current: T,
  ): T => ({
    ...current,
    lateJoinerIds: [...(current.lateJoinerIds ?? []), member.id],
  })
  if (ctx.state.phase === 'showdown') {
    updateShowdownTeam(ctx, member.team, withJoiner)
  } else {
    updateTeamRound(ctx, member.team, withJoiner)
  }
}

interface LiveTurn {
  readonly drawerId: string
  readonly sitOutIds: readonly string[]
}

function liveTurn(state: RoomState, team: TeamId): LiveTurn | null {
  const match = state.match
  if (match === null) return null
  if (
    (state.phase === 'word-draft' || state.phase === 'drawing') &&
    match.round !== null
  ) {
    const teamRound = match.round.teams[team]
    if (teamRound.solution !== null) return null
    return { drawerId: teamRound.drawerId, sitOutIds: sitOutIds(teamRound) }
  }
  if (state.phase === 'showdown' && match.showdown !== null) {
    const teamState = match.showdown.teams[team]
    if (teamState.finishedAtMs !== null || teamState.drawerId === null) {
      return null
    }
    return { drawerId: teamState.drawerId, sitOutIds: sitOutIds(teamState) }
  }
  return null
}

export interface DrawerTakeover {
  readonly team: TeamId
  readonly atMs: number
  readonly fromId: string
  readonly toId: string
}

function takeoverFor(state: RoomState, team: TeamId): DrawerTakeover | null {
  const turn = liveTurn(state, team)
  if (turn === null) return null
  const drawerId = turn.drawerId
  const drawer = findMember(state, drawerId)
  if (drawer === undefined || drawer.kind !== 'human' || drawer.connected) {
    return null
  }
  const next = nextTeammate(state, team, drawerId, 0, 'connected')
  if (next === null) return null
  const sittingOut = new Set([...turn.sitOutIds, drawerId, next.id])
  const guesserLeft = teamRoster(state, team).some(
    (member) => !sittingOut.has(member.id),
  )
  if (!guesserLeft) return null
  return {
    team,
    atMs:
      drawer.left === true
        ? drawer.lastSeenAtMs
        : drawer.lastSeenAtMs + RECONNECT_GRACE_MS,
    fromId: drawerId,
    toId: next.id,
  }
}

export function nextDrawerTakeover(state: RoomState): DrawerTakeover | null {
  let best: DrawerTakeover | null = null
  for (const team of TEAM_IDS) {
    const takeover = takeoverFor(state, team)
    if (takeover !== null && (best === null || takeover.atMs < best.atMs)) {
      best = takeover
    }
  }
  return best
}

export function runDrawerTakeover(
  ctx: RoomContext,
  takeover: DrawerTakeover,
): void {
  const next = findMember(ctx.state, takeover.toId)
  if (next === undefined) return
  handOff(ctx, takeover.team, takeover.fromId, next)
}
