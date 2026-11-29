import Link from 'next/link'
import type { ReactNode } from 'react'

import { buttonClassName } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'

export const QUIET_LINK_CLASS =
  'inline-flex min-h-11 items-center self-center rounded-lg px-2 text-sm font-bold text-ink underline underline-offset-4 hover:text-ink/75 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35'

export const ROWS_CLASS =
  'm-0 list-none divide-y divide-line border-y border-line p-0'

export function Eyebrow({ children }: { readonly children: ReactNode }) {
  return (
    <p className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-ink/65">
      {children}
    </p>
  )
}

/** The big line on a card's first slide. */
export function PitchTitle({
  id,
  children,
}: {
  readonly id?: string
  readonly children: ReactNode
}) {
  return (
    <h2
      id={id}
      className="text-[1.7rem] font-bold leading-[1.15] tracking-[-0.03em]"
    >
      {children}
    </h2>
  )
}

export function SlideTitle({ children }: { readonly children: ReactNode }) {
  return (
    <h3 className="text-2xl font-bold leading-tight tracking-[-0.02em]">
      {children}
    </h3>
  )
}

export function SlideText({ children }: { readonly children: ReactNode }) {
  return <p className="text-[15px] leading-6 text-ink/65">{children}</p>
}

export function PrimaryLink({
  href,
  className,
  children,
}: {
  readonly href: string
  readonly className?: string
  readonly children: ReactNode
}) {
  return (
    <Link
      href={href}
      className={buttonClassName('primary', 'lg', cx('w-full', className))}
    >
      {children}
    </Link>
  )
}

/** "Swipe to see a round": tells a phone player the card moves sideways. */
export function SwipeHint({ children }: { readonly children: ReactNode }) {
  return (
    <p className="mt-auto flex items-center gap-1.5 pt-1 text-sm font-semibold text-ink/65">
      {children}
      <svg
        aria-hidden="true"
        focusable="false"
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      >
        <path d="M9 6l6 6-6 6" />
      </svg>
    </p>
  )
}

export function TeamName({ team }: { readonly team: 1 | 2 }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-bold">
      <span
        aria-hidden="true"
        className={cx(
          'size-2.5 rounded-full',
          team === 1 ? 'bg-team-a' : 'bg-team-b',
        )}
      />
      Team {team}
    </span>
  )
}

export type TagTone = 'blue' | 'green' | 'yellow' | 'red' | 'plain'

const TAG_TONES: Readonly<Record<TagTone, string>> = {
  blue: 'bg-team-a-soft text-team-a-ink',
  green: 'bg-good-soft text-good-ink',
  yellow: 'bg-alert-soft text-alert-ink',
  red: 'bg-bad-soft text-bad-ink',
  plain: 'bg-sunk text-ink/75',
}

export function Tag({
  tone,
  size = 'sm',
  children,
}: {
  readonly tone: TagTone
  readonly size?: 'sm' | 'md'
  readonly children: ReactNode
}) {
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center rounded-full font-bold',
        size === 'sm' ? 'h-5.5 px-2 text-[11px]' : 'h-7.5 px-2.5 text-[13px]',
        TAG_TONES[tone],
      )}
    >
      {children}
    </span>
  )
}
