import { runPhaseDeadline } from './advance'
import type { RoomContext } from './context'
import { reject } from './context'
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
 * with whatever was solved, the results move on, the showdown ends). The
 * room server forwards this command only while its dev tools are on.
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
  runPhaseDeadline(ctx)
}
