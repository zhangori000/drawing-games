'use client'

import {
  FRENZY_POINTS_PER_BOARD,
  FRENZY_SKIPS_PER_ROUND,
} from '@drawing-games/game-core'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'

/**
 * A "?" in the Frenzy banner. Frenzy plays differently from a normal round
 * (three words at once), so a player who has never seen it can tap here for
 * a short how-to written for their role, without leaving the round.
 */
export function FrenzyHelp({ role }: { readonly role: 'drawer' | 'guesser' }) {
  const [open, setOpen] = useState(false)
  const steps =
    role === 'drawer'
      ? [
          'You have three words at once. Draw the big one.',
          'Your other two words wait below. Tap one to switch to it.',
          'Your team can guess any of your boards. A guessed board gets a new word.',
          `Stuck? You can skip ${FRENZY_SKIPS_PER_ROUND} words a round.`,
        ]
      : [
          'Your drawer has three boards going at once.',
          'Guess any board. You don’t have to say which one.',
          'A guessed board gets a new word, so keep watching all three.',
        ]
  return (
    <>
      <button
        type="button"
        aria-label="How Frenzy works"
        title="How Frenzy works"
        data-testid="frenzy-help"
        onClick={() => setOpen(true)}
        className="grid size-9 shrink-0 place-items-center rounded-full bg-ink/[0.07] text-sm font-bold text-ink/70 hover:bg-ink/10 hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35"
      >
        <span aria-hidden="true">?</span>
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="How Frenzy works"
        description={`Every word your team gets is worth ${FRENZY_POINTS_PER_BOARD} points. The other team can’t see your boards.`}
        footer={<Button onClick={() => setOpen(false)}>Got it</Button>}
      >
        <ol className="grid gap-2 text-[15px] leading-6">
          {steps.map((step, index) => (
            <li key={step} className="flex gap-3">
              <span
                aria-hidden="true"
                className="grid size-6 shrink-0 place-items-center rounded-full bg-ink/[0.07] text-xs font-bold"
              >
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </Modal>
    </>
  )
}
