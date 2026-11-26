import type { RoomContext } from './context'
import { patchState, requireMatch, updateMatch } from './context'
import { startRound } from './round-start'
import { roundModesOf } from './settings'

export const MODE_PICK_MS = 4000

export function startNextRound(ctx: RoomContext): void {
  const modes = roundModesOf(ctx.state.settings)
  if (modes.length === 1) {
    startRound(ctx, modes[0])
    return
  }
  const match = requireMatch(ctx.state)
  const picked = ctx.rng.pick(modes)
  updateMatch(ctx, (current) => ({
    ...current,
    modePick: {
      roundNumber: match.completedRounds + 1,
      modes: [...modes],
      picked,
      startedAtMs: ctx.now,
    },
  }))
  patchState(ctx, {
    phase: 'mode-pick',
    phaseStartedAtMs: ctx.now,
    phaseDeadlineAtMs: ctx.now + MODE_PICK_MS,
  })
}

export function finishModePick(ctx: RoomContext): void {
  const match = requireMatch(ctx.state)
  startRound(ctx, match.modePick?.picked ?? 'normal')
}
