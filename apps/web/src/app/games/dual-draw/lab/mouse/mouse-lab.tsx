'use client'

import {
  MODE_PICK_HOLES_PER_MODE,
  MODE_PICK_MS,
  ROUND_MODES,
  type ModePickView,
} from '@drawing-games/game-core'
import { useState } from 'react'

import { MousePick } from '@/app/play/_components/mode-pick/mode-pick-screen'
import { ThemeToggle } from '@/components/theme/theme-toggle'

// Every mode, so the lab shows the fullest ring the game can deal.
const MODES = ROUND_MODES

function shuffled<T>(items: readonly T[]): T[] {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1))
    const current = result[index] as T
    result[index] = result[swap] as T
    result[swap] = current
  }
  return result
}

/** A local stand-in for the server draw in game-core, for replaying only. */
function randomPick(roundNumber: number): ModePickView {
  const holes = shuffled(
    MODES.flatMap((mode) =>
      Array.from({ length: MODE_PICK_HOLES_PER_MODE }, () => mode),
    ),
  )
  const picked = MODES[Math.floor(Math.random() * MODES.length)] ?? 'normal'
  const matching = holes.flatMap((mode, index) =>
    mode === picked ? [index] : [],
  )
  const hole = matching[Math.floor(Math.random() * matching.length)] ?? 0
  const detours = shuffled(
    holes.flatMap((_, index) => (index === hole ? [] : [index])),
  ).slice(0, 2)
  return {
    roundNumber,
    modes: MODES,
    picked,
    startedAtMs: 0,
    durationMs: MODE_PICK_MS,
    holes,
    hole,
    detours,
  }
}

/** The first run is fixed so the server and the browser draw the same page. */
const FIRST_PICK: ModePickView = {
  roundNumber: 1,
  modes: MODES,
  picked: 'frenzy',
  startedAtMs: 0,
  durationMs: MODE_PICK_MS,
  holes: ['normal', 'frenzy', 'normal', 'frenzy', 'normal', 'frenzy'],
  hole: 3,
  detours: [0, 4],
}

export function MouseLab() {
  const [run, setRun] = useState({ key: 1, pick: FIRST_PICK })
  return (
    <main className="flex min-h-dvh flex-col bg-paper text-ink">
      <header className="flex items-center justify-between px-4 py-3">
        <p className="text-sm font-bold">Mouse pick lab</p>
        <ThemeToggle />
      </header>
      <MousePick key={run.key} pick={run.pick} elapsedMs={0} />
      <div className="flex justify-center pb-8">
        <button
          type="button"
          onClick={() =>
            setRun((current) => ({
              key: current.key + 1,
              pick: randomPick(current.key + 1),
            }))
          }
          className="min-h-12 rounded-xl bg-ink px-5 font-bold text-paper focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35"
        >
          Play it again
        </button>
      </div>
    </main>
  )
}
