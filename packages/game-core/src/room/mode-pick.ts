import type { RoomContext } from './context'
import { patchState, requireMatch, updateMatch } from './context'
import type { Rng } from './rng'
import { playableRoundModes } from './frenzy'
import { startRound } from './round-start'
import type { ModePickState, RoundMode } from './types'

export const MODE_PICK_MS = 3350
/** Every mode gets the same number of holes, so no mode looks more likely. */
export const MODE_PICK_HOLES_PER_MODE = 3
const MODE_PICK_DETOURS = 2

export interface ModePickHoles {
  readonly holes: readonly RoundMode[]
  readonly hole: number
  readonly detours: readonly number[]
}

/**
 * Draws where the mouse goes. The mode is drawn first and uniformly, so each
 * mode keeps an equal chance however the holes are laid out. Then the hole is
 * drawn uniformly among that mode's holes, and the detours uniformly among the
 * rest. The layout is shuffled every pick so no hole position predicts a mode.
 */
export function drawModePickHoles(
  rng: Rng,
  modes: readonly RoundMode[],
  picked: RoundMode,
): ModePickHoles {
  const holes = rng.shuffle(
    modes.flatMap((mode) =>
      Array.from({ length: MODE_PICK_HOLES_PER_MODE }, () => mode),
    ),
  )
  const matching = holes.flatMap((mode, index) =>
    mode === picked ? [index] : [],
  )
  const hole = rng.pick(matching)
  const others = holes.flatMap((_, index) => (index === hole ? [] : [index]))
  const detours = rng.shuffle(others).slice(0, MODE_PICK_DETOURS)
  return { holes, hole, detours }
}

/** The layout rooms stored before holes were drawn fall back to. */
export function legacyModePickHoles(pick: ModePickState): ModePickHoles {
  const holes = Array.from(
    { length: pick.modes.length * MODE_PICK_HOLES_PER_MODE },
    (_, index) => pick.modes[index % pick.modes.length] as RoundMode,
  )
  const hole = Math.max(0, holes.indexOf(pick.picked))
  return {
    holes,
    hole,
    detours: [(hole + 2) % holes.length, (hole + 1) % holes.length],
  }
}

export function startNextRound(ctx: RoomContext): void {
  const modes = playableRoundModes(ctx.state.settings)
  if (modes.length === 1) {
    startRound(ctx, modes[0])
    return
  }
  const match = requireMatch(ctx.state)
  const picked = ctx.rng.pick(modes)
  const drawn = drawModePickHoles(ctx.rng, modes, picked)
  updateMatch(ctx, (current) => ({
    ...current,
    modePick: {
      roundNumber: match.completedRounds + 1,
      modes: [...modes],
      picked,
      startedAtMs: ctx.now,
      holes: drawn.holes,
      hole: drawn.hole,
      detours: drawn.detours,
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
