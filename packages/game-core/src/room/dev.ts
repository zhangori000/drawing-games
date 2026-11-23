import { otherTeam } from '../types'
import { runPhaseDeadline } from './advance'
import type { RoomContext } from './context'
import { reject, requireRound } from './context'
import { solveRound } from './guess'
import { findActiveMember, teamRoster } from './members'
import type { RoomCommand, RoomPhase } from './types'

type Command<T extends RoomCommand['type']> = Extract<RoomCommand, { type: T }>

/** Phases with a deadline the dev skip can run early. */
const SKIPPABLE_PHASES: readonly RoomPhase[] = [
  'word-draft',
  'drawing',
  'round-results',
  'showdown',
]

/**
 * Development only: the host ends the current phase now, exactly as its
 * deadline would (unchosen words are picked at random, the round is scored
 * with whatever was solved, the results move on, the showdown ends). With
 * an `outcome` the host's team wins or loses the round instead. The room
 * server forwards this command only while its dev tools are on.
 */
export function handleDevSkipPhase(
  ctx: RoomContext,
  command: Command<'dev.skip-phase'>,
): void {
  if (ctx.state.hostId !== command.actorId) {
    reject('NOT_ALLOWED', 'Only the host can skip ahead.')
  }
  if (!SKIPPABLE_PHASES.includes(ctx.state.phase)) {
    reject('NOT_ALLOWED', 'There is nothing to skip right now.')
  }
  if (command.outcome === undefined) {
    runPhaseDeadline(ctx)
    return
  }
  decideRound(ctx, command.actorId, command.outcome)
}

/**
 * Ends the round with the host's team winning or losing it, to reach the
 * screens that follow without playing it out: an open draft gets its
 * automatic picks, one guesser of the winning team solves the word at this
 * instant (scored by the usual rules), and the round ends with the other
 * team unsolved.
 */
function decideRound(
  ctx: RoomContext,
  actorId: string,
  outcome: 'win' | 'lose',
): void {
  if (ctx.state.phase === 'word-draft') runPhaseDeadline(ctx)
  if (ctx.state.phase !== 'drawing') {
    reject('NOT_ALLOWED', 'A round is only won or lost while it is played.')
  }
  const actor = findActiveMember(ctx.state, actorId)
  if (actor === undefined) reject('NOT_ALLOWED', 'You are not in this room.')
  const winner = outcome === 'win' ? actor.team : otherTeam(actor.team)
  const round = requireRound(ctx.state)
  if (round.teams[otherTeam(winner)].solution !== null) {
    reject('NOT_ALLOWED', 'The other team already solved this round.')
  }
  if (round.teams[winner].solution === null) {
    const drawerId = round.teams[winner].drawerId
    const guessers = teamRoster(ctx.state, winner).filter(
      (member) => member.id !== drawerId,
    )
    const guesser =
      guessers.find((member) => member.id === actorId) ?? guessers[0]
    if (guesser === undefined) {
      reject('NOT_ALLOWED', 'That team has nobody to guess.')
    }
    solveRound(ctx, winner, guesser.id)
  }
  if (ctx.state.phase === 'drawing') runPhaseDeadline(ctx)
}
