import type { WordDifficulty } from '@drawing-games/game-core'

import { cx } from '@/components/ui/cx'
import { DIFFICULTY_LABELS } from '@/lib/difficulty-labels'

import {
  UNRATED_LABEL,
  difficultyMultiplierLabel,
  multipliesScore,
} from '../../_lib/format'

const STYLES: Readonly<Record<WordDifficulty, string>> = {
  easy: 'bg-[#d8f3e7] text-[#0d5c41]',
  medium: 'bg-[#fff0bf] text-[#6b4a00]',
  hard: 'bg-[#ffd9e8] text-[#8f1046]',
}

const UNRATED_STYLE = 'bg-white text-[#181713]'

const FILLED_PIPS_BY_DIFFICULTY: Readonly<Record<WordDifficulty, number>> = {
  easy: 1,
  medium: 2,
  hard: 3,
}

export interface DifficultyChipProps {
  readonly difficulty: WordDifficulty
  readonly showMultiplier?: boolean
  readonly size?: 'xs' | 'sm' | 'md'
  readonly unrated?: boolean
  readonly className?: string
}

export function DifficultyChip({
  difficulty,
  showMultiplier = false,
  size = 'sm',
  unrated = false,
  className,
}: DifficultyChipProps) {
  const multiplier =
    showMultiplier && multipliesScore(difficulty)
      ? difficultyMultiplierLabel(difficulty)
      : null
  const label = unrated ? UNRATED_LABEL : DIFFICULTY_LABELS[difficulty]
  const style = unrated ? UNRATED_STYLE : STYLES[difficulty]
  if (size === 'xs') {
    return (
      <span
        className={cx(
          'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-black/10 px-1.5 text-[11px] font-bold leading-5',
          style,
          className,
        )}
      >
        {unrated ? null : <Pips difficulty={difficulty} />}
        <span className="sr-only">
          {label}
          {multiplier ? `, points ${multiplier}` : ''}
        </span>
        <span aria-hidden="true">
          {multiplier ? (
            <span className="font-mono tabular-nums">{multiplier}</span>
          ) : (
            label
          )}
        </span>
      </span>
    )
  }
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-black/10 font-bold',
        size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm',
        style,
        className,
      )}
    >
      {unrated ? null : <Pips difficulty={difficulty} />}
      {label}
      {multiplier ? (
        <span className="font-mono tabular-nums">{multiplier}</span>
      ) : null}
    </span>
  )
}

function Pips({ difficulty }: { readonly difficulty: WordDifficulty }) {
  return (
    <span aria-hidden="true" className="flex gap-0.5">
      {[1, 2, 3].map((pip) => (
        <span
          key={pip}
          className={cx(
            'block size-1.5 rounded-full',
            pip <= FILLED_PIPS_BY_DIFFICULTY[difficulty]
              ? 'bg-current'
              : 'bg-current opacity-20',
          )}
        />
      ))}
    </span>
  )
}
