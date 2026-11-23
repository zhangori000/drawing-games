'use client'

import type {
  GuessScoreBreakdown,
  WordDifficulty,
} from '@drawing-games/game-core'
import { useState, type ReactNode } from 'react'

import { Countdown } from '@/components/ui/countdown'
import { cx } from '@/components/ui/cx'

import { breakdownSentence, signedPoints, timerLabel } from '../../_lib/format'
import { useRoomSession } from '../room-session'
import { DifficultyChip } from '../shared/difficulty-chip'
import { usePlayChrome } from './play-layout'

const BANNER =
  'relative flex min-h-[3.75rem] shrink-0 items-center gap-2 border-b border-black/10 px-3 py-1.5'

export interface WordBannerProps {
  readonly term: string
  readonly difficulty: WordDifficulty
  /** A host custom word with no difficulty tag (chip says "Custom"). */
  readonly unrated?: boolean
  readonly definition?: string | null
  readonly packName?: string | null
  /** Extra line, e.g. showdown card progress. */
  readonly note?: ReactNode
  /**
   * Show the difficulty solve bonus ("+200 pts"). Off for Showdown cards,
   * which score a flat amount whatever their difficulty.
   */
  readonly showMultiplier?: boolean
}

/**
 * The drawer's secret word. The definition opens as an overlay so the
 * canvas below never moves.
 */
export function WordBanner({
  term,
  difficulty,
  unrated = false,
  definition,
  packName,
  note,
  showMultiplier = true,
}: WordBannerProps) {
  const [open, setOpen] = useState(false)
  return (
    <div className={cx(BANNER, 'bg-[#fbf3cf]')}>
      <div className="min-w-0 flex-1">
        {/* "Draw this" and the difficulty share the first line, short
            enough to fit in full on a 320 px phone or a landscape phone
            beside the tool panel (the pack name is in the meaning). The
            word gets a line of its own, so the drawer always reads all of
            it (a long one wraps). */}
        <div className="flex min-w-0 flex-wrap items-center gap-x-2">
          <p className="shrink-0 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-black/55">
            Draw this
          </p>
          {/* No vertical padding: the two lines fit the banner's usual
              height, so the paper below keeps its size. */}
          <DifficultyChip
            difficulty={difficulty}
            unrated={unrated}
            showMultiplier={showMultiplier}
            className="py-0!"
          />
        </div>
        <strong
          data-testid="drawer-word"
          className="block break-words text-xl font-bold leading-7 tracking-[-0.02em] sm:text-2xl"
        >
          {term}
        </strong>
        {note ? (
          <p className="[overflow-wrap:anywhere] text-xs font-semibold text-black/60">
            {note}
          </p>
        ) : null}
      </div>
      {definition ? (
        <>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            className="min-h-11 shrink-0 rounded-xl border border-black/10 bg-white px-3 text-xs font-bold"
          >
            {open ? 'Hide' : 'What’s this?'}
          </button>
          {open ? (
            <p
              role="note"
              className="absolute inset-x-3 top-full z-20 mt-1 rounded-xl border border-black/10 bg-white p-3 text-sm leading-6"
            >
              <strong className="font-bold">{term}:</strong> {definition}{' '}
              {packName ? (
                <span className="text-black/50">From {packName}. </span>
              ) : null}
              <span className="text-black/50">Only you can see this.</span>
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  )
}

export interface SolvedBannerProps {
  readonly title: string
  readonly points: number
  readonly breakdown: GuessScoreBreakdown | null
  readonly difficulty: WordDifficulty | null
  /** e.g. a "Watch Team 2" toggle. */
  readonly action?: ReactNode
}

/** Replaces the clue/word banner once the team solves, with the points. */
export function SolvedBanner({
  title,
  points,
  breakdown,
  difficulty,
  action,
}: SolvedBannerProps) {
  return (
    <div
      className={cx(BANNER, 'bg-[#1f9d72] text-white')}
      data-testid="solved-banner"
    >
      <span
        aria-hidden="true"
        className="grid size-9 shrink-0 place-items-center rounded-full border border-black/10 bg-white text-lg font-bold text-[#1f9d72]"
      >
        ✓
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-baseline gap-2">
          <strong className="[overflow-wrap:anywhere] text-lg font-bold">
            {title}
          </strong>
          <span className="shrink-0 font-mono text-lg font-bold tabular-nums text-[#fbf3cf]">
            {signedPoints(points)}
          </span>
        </p>
        {breakdown ? (
          <p className="[overflow-wrap:anywhere] text-xs font-semibold text-white/85">
            {breakdownSentence(breakdown, difficulty)}
          </p>
        ) : null}
      </div>
      {action}
    </div>
  )
}

/**
 * The phase clock inside a one-line banner, only while the top bar has
 * stepped aside for a landscape phone's keyboard (`timerInBanner`).
 */
export function BannerTimer() {
  const { timerInBanner } = usePlayChrome()
  const { view, serverNow } = useRoomSession()
  if (!timerInBanner) return null
  return (
    <Countdown
      deadlineAtMs={view.phaseDeadlineAtMs}
      serverNow={serverNow}
      label={timerLabel(view)}
      className="min-w-0! shrink-0 px-1.5! py-0! text-sm!"
    />
  )
}

/** A plain banner line (showdown intro, waiting states). */
export function NoteBanner({
  children,
  tone = 'plain',
}: {
  readonly children: ReactNode
  readonly tone?: 'plain' | 'dark'
}) {
  const { compactBanner } = usePlayChrome()
  return (
    <div
      className={cx(
        BANNER,
        compactBanner && 'min-h-11 py-1',
        tone === 'dark'
          ? 'bg-[#181713] text-white'
          : 'bg-[#fffdf7] text-[#181713]',
      )}
    >
      {children}
      <BannerTimer />
    </div>
  )
}

/**
 * A secondary banner line (rules, notes) that steps aside while a keyboard
 * squeezes the screen, so the drawing keeps the room.
 */
export function BannerDetail({
  children,
  className,
}: {
  readonly children: ReactNode
  readonly className?: string
}) {
  const { compactBanner } = usePlayChrome()
  if (compactBanner) return null
  return <p className={className}>{children}</p>
}
