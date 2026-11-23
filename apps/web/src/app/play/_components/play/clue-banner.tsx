'use client'

import type { HintView, WordDifficulty } from '@drawing-games/game-core'

import { useCountdown } from '@/components/ui/countdown'
import { cx } from '@/components/ui/cx'

import { describePattern, patternWords, revealState } from '../../_lib/clue'
import { useRoomSession } from '../room-session'
import { DifficultyChip } from '../shared/difficulty-chip'
import { BannerTimer } from './banners'
import { usePlayChrome } from './play-layout'

export interface ClueBannerProps {
  readonly drawerName: string
  readonly difficulty: WordDifficulty | null
  readonly category: string | null
  readonly pattern: string | null
  readonly letterCount: number | null
  readonly hint: HintView
  readonly solved: boolean
  readonly guessing: boolean
  /** Replaces "Cleo is drawing", e.g. "Cleo lost connection". */
  readonly drawerNotice?: string | null
}

/**
 * What a guesser knows about their word: category, stake, and the letter
 * pattern once shown or revealed — plus the team's reveal vote. While a
 * keyboard is up on a phone it collapses to one 44 px line so the drawing
 * keeps the room.
 */
export function ClueBanner({
  drawerName,
  difficulty,
  category,
  pattern,
  letterCount,
  hint,
  solved,
  guessing,
  drawerNotice = null,
}: ClueBannerProps) {
  const { serverNow } = useRoomSession()
  const { secondsLeft } = useCountdown(hint.unlocksAtMs, serverNow)
  const reveal = revealState({
    hint,
    secondsUntilUnlock: secondsLeft,
    solved,
    guessing,
  })
  const { compactBanner } = usePlayChrome()

  if (compactBanner) {
    return (
      <div
        data-testid="clue-banner"
        data-compact=""
        // This line only shows while a keyboard is up: a tap on it (the
        // reveal vote, even while it is still locked, or a chip) must not
        // take focus from the guess input and close the phone keyboard.
        onPointerDown={(event) => event.preventDefault()}
        // One 44 px line when everything fits; a long pattern or category
        // wraps onto a second line rather than being cut short.
        className="flex min-h-11 shrink-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 border-b border-black/10 bg-[#fffdf7] px-2 py-0.5"
      >
        <p
          className="flex flex-auto flex-wrap items-baseline gap-x-1"
          data-testid="word-pattern"
        >
          {pattern ? (
            <span
              className="flex flex-wrap items-baseline gap-x-1"
              aria-label={`The word: ${describePattern(pattern)}`}
            >
              <span className="flex flex-wrap gap-x-2 font-mono text-base font-bold tracking-[0.2em]">
                {patternWords(pattern).map((word, index) => (
                  <span key={index}>{word}</span>
                ))}
              </span>
              <span className="shrink-0 text-[11px] font-bold text-black/50">
                {letterCount}
              </span>
            </span>
          ) : (
            <span className="text-sm font-bold">
              <span aria-hidden="true" className="font-mono">
                ?{' '}
              </span>
              letters
            </span>
          )}
        </p>
        {category ? (
          <span className="shrink-0 whitespace-nowrap rounded-full border border-black/10 bg-white px-1.5 text-[11px] font-bold leading-5">
            {category}
          </span>
        ) : null}
        {difficulty ? (
          <DifficultyChip difficulty={difficulty} showMultiplier size="xs" />
        ) : null}
        <RevealButton reveal={reveal} hint={hint} compact />
        <BannerTimer />
      </div>
    )
  }

  return (
    <div
      data-testid="clue-banner"
      className="flex min-h-[3.75rem] shrink-0 flex-col justify-center gap-1 border-b border-black/10 bg-[#fffdf7] px-3 py-1.5"
    >
      <div className="flex min-w-0 items-center gap-2">
        <p className="min-w-0 flex-1" data-testid="word-pattern">
          {pattern ? (
            // Each word of the pattern stays whole; a long answer wraps
            // between words instead of running off the banner.
            <span
              className="flex flex-wrap items-baseline gap-x-5 font-mono text-lg font-bold tracking-[0.08em]"
              aria-label={`The word: ${describePattern(pattern)}`}
            >
              {pattern
                .trim()
                .split(/\s{2,}/)
                .map((word, index) => (
                  <span key={index} className="whitespace-pre">
                    {word}
                  </span>
                ))}
              <span className="text-xs font-bold tracking-normal text-black/50">
                {letterCount}
              </span>
            </span>
          ) : (
            <span className="text-base font-bold">
              <span aria-hidden="true" className="font-mono">
                ?{' '}
              </span>
              letters
            </span>
          )}
        </p>
        <RevealButton reveal={reveal} hint={hint} />
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
        {category ? (
          <span className="shrink-0 rounded-full border border-black/10 bg-white px-2 py-0.5 font-bold">
            {category}
          </span>
        ) : null}
        {difficulty ? (
          <DifficultyChip difficulty={difficulty} showMultiplier />
        ) : null}
        {drawerNotice ? (
          <span
            data-testid="drawer-notice"
            className="min-w-0 [overflow-wrap:anywhere] rounded-lg bg-[#ffd9cf] px-2 py-0.5 font-bold text-[#181713]"
          >
            {drawerNotice}
          </span>
        ) : (
          <span className="min-w-0 [overflow-wrap:anywhere] font-semibold text-black/55">
            {drawerName} is drawing
          </span>
        )}
      </div>
    </div>
  )
}

function RevealButton({
  reveal,
  hint,
  compact = false,
}: {
  readonly reveal: ReturnType<typeof revealState>
  readonly hint: HintView
  /** Shorter label for the one-line banner. */
  readonly compact?: boolean
}) {
  const { actions, pending } = useRoomSession()
  if (reveal.kind === 'revealed' || reveal.kind === 'never') return null
  if (reveal.kind === 'closed' && hint.votesFor === 0) return null

  const locked = reveal.kind === 'locked'
  const voted = reveal.kind === 'open' && reveal.voted
  const disabled = reveal.kind !== 'open' || pending.has('hint')
  const cost = hint.cost > 0 ? ` −${hint.cost}` : ''
  // The one-line banner drops words sighted users can infer; screen
  // readers still hear the full label.
  const extra = (text: string) =>
    compact ? <span className="sr-only">{text}</span> : text
  const label = locked ? (
    <>
      Reveal{extra(' letters')} in {reveal.secondsLeft}s
    </>
  ) : voted ? (
    <>
      Voted{extra(' to reveal')}
      {cost}
    </>
  ) : (
    <>
      Reveal{extra(' letters')}
      {cost}
    </>
  )
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={voted}
      // Like Send: a tap never takes focus from the guess input, so a phone
      // keyboard stays up mid-guess. Enter and Space still press it.
      onPointerDown={(event) => event.preventDefault()}
      onClick={() => void pending.run('hint', () => actions.voteHint(!voted))}
      className={cx(
        'inline-flex shrink-0 items-center rounded-xl border border-black/10 font-bold transition disabled:cursor-not-allowed',
        compact
          ? 'min-h-10 gap-1 px-1.5 text-[11px]'
          : 'min-h-11 gap-1.5 px-2.5 text-xs',
        voted ? 'bg-[#fbf3cf]' : 'bg-white',
        !disabled &&
          'active:translate-x-px active:translate-y-px active:shadow-none',
        disabled && 'opacity-60',
      )}
    >
      <span>{label}</span>
      <span className="rounded-md bg-black/10 px-1 font-mono tabular-nums">
        <span className="sr-only">votes </span>
        {hint.votesFor}/{hint.votesNeeded}
      </span>
    </button>
  )
}
