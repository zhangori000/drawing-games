import { TEAM_NAMES, type TeamId } from '@drawing-games/game-core'

import { cx } from './cx'

/** Theme tokens from globals.css, so one file holds the palette. */
export const TEAM_COLORS: Readonly<Record<TeamId, string>> = {
  A: 'var(--team-a)',
  B: 'var(--team-b)',
}

/** A pale wash of each team color for panels and rows. */
export const TEAM_SOFT_COLORS: Readonly<Record<TeamId, string>> = {
  A: 'var(--team-a-soft)',
  B: 'var(--team-b-soft)',
}

/** Each team's color dark enough to read as text on the page, in both themes. */
export const TEAM_INK_COLORS: Readonly<Record<TeamId, string>> = {
  A: 'var(--team-a-ink)',
  B: 'var(--team-b-ink)',
}

export const TEAM_SYMBOLS: Readonly<Record<TeamId, string>> = {
  A: '①',
  B: '②',
}

export interface TeamBadgeProps {
  readonly team: TeamId
  /** The team's live name from the room view; falls back to the default. */
  readonly name?: string
  readonly size?: 'sm' | 'md'
  readonly suffix?: string
  readonly className?: string
}

export function TeamBadge({
  team,
  name,
  size = 'md',
  suffix,
  className,
}: TeamBadgeProps) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-bold text-on-team',
        size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm',
        className,
      )}
      style={{ backgroundColor: TEAM_COLORS[team] }}
    >
      <span aria-hidden="true">{TEAM_SYMBOLS[team]}</span>
      {name ?? TEAM_NAMES[team]}
      {suffix ? <span className="font-mono tabular-nums">{suffix}</span> : null}
    </span>
  )
}
