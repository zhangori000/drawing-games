import { TEAM_IDS } from '../types'
import { SURRENDER_VOTE_WINDOW_MS } from './constants'
import type { RoomContext } from './context'
import { patchState, reject, updateMatch } from './context'
import { endMatch } from './match'
import { findActiveMember } from './members'
import { startNextRound } from './mode-pick'
import { teamName } from './team-names'
import { startShowdown } from './showdown'
import type { RoomCommand, RoomState, SurrenderVoteState } from './types'
import {
  continueHeldBy,
  currentSurrenderVote,
  resultsDeadlineAtMs,
  startedTheMatch,
  surrenderEligible,
  surrenderRoundNumber,
  surrenderVotePasses,
} from './votes'

type Command<T extends RoomCommand['type']> = Extract<RoomCommand, { type: T }>

export function nextPhaseAfterResults(
  state: RoomState,
): 'word-draft' | 'showdown' | 'stats' {
  const match = state.match
  if (match === null) return 'stats'
  if (match.completedRounds < state.settings.rounds) return 'word-draft'
  const bothHaveCards = TEAM_IDS.every((team) =>
    match.history.some((round) => round.teams[team].chosenWordId !== null),
  )
  return state.settings.showdown && bothHaveCards ? 'showdown' : 'stats'
}

export function continueAfterResults(ctx: RoomContext): void {
  switch (nextPhaseAfterResults(ctx.state)) {
    case 'word-draft':
      startNextRound(ctx)
      return
    case 'showdown':
      startShowdown(ctx)
      return
    case 'stats':
      endMatch(ctx, 'completed', null)
  }
}

export function handleRoundContinue(
  ctx: RoomContext,
  command: Command<'round.continue'>,
): void {
  if (ctx.state.phase !== 'round-results') {
    reject('NOT_ALLOWED', 'There is no round to continue from.')
  }
  if (ctx.state.hostId !== command.actorId) {
    reject('NOT_ALLOWED', 'Only the host can skip ahead.')
  }
  const heldBy = continueHeldBy(ctx.state, ctx.now)
  if (heldBy !== null) {
    reject(
      'NOT_ALLOWED',
      `${teamName(ctx.state, heldBy)} is voting on a forfeit. Results continue when the clock runs out.`,
    )
  }
  continueAfterResults(ctx)
}

export function handleSurrenderVote(
  ctx: RoomContext,
  command: Command<'surrender.vote'>,
): void {
  const actor = findActiveMember(ctx.state, command.actorId)
  if (actor === undefined || actor.kind !== 'human') {
    reject('NOT_ALLOWED', 'You are not in this room.')
  }
  if (!surrenderEligible(ctx.state, actor.team)) {
    reject('NOT_ALLOWED', 'You can forfeit only while a match is running.')
  }
  if (!startedTheMatch(ctx.state, actor)) {
    reject(
      'NOT_ALLOWED',
      'Only players who started this match can vote to forfeit it.',
    )
  }
  if (typeof command.approve !== 'boolean') {
    reject('BAD_COMMAND', 'Vote yes or no.')
  }
  const results = ctx.state.phase === 'round-results'
  const roundNumber = surrenderRoundNumber(ctx.state)
  const current = currentSurrenderVote(ctx.state, actor.team)
  const votes = { ...current?.votes, [actor.id]: command.approve }
  const windowEndsAtMs =
    current?.windowEndsAtMs ??
    (command.approve && results
      ? ctx.now + SURRENDER_VOTE_WINDOW_MS
      : undefined)
  const surrender: SurrenderVoteState =
    windowEndsAtMs === undefined
      ? { team: actor.team, roundNumber, votes }
      : { team: actor.team, roundNumber, votes, windowEndsAtMs }
  updateMatch(ctx, (state) => ({
    ...state,
    surrenderVotes: {
      ...(state.surrender === null
        ? {}
        : { [state.surrender.team]: state.surrender }),
      ...state.surrenderVotes,
      [actor.team]: surrender,
    },
    surrender: null,
  }))
  const deadline = ctx.state.phaseDeadlineAtMs
  if (results && deadline !== null) {
    patchState(ctx, {
      phaseDeadlineAtMs: resultsDeadlineAtMs(deadline, surrender),
    })
  }
  if (surrenderVotePasses(ctx.state, actor.team, votes, ctx.now)) {
    endMatch(ctx, 'surrender', actor.team)
  }
}
