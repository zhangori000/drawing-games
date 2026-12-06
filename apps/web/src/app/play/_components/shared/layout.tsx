import type { ReactNode } from 'react'

import { cx } from '@/components/ui/cx'

export function ScrollPane({
  children,
  className,
  label,
}: {
  readonly children: ReactNode
  readonly className?: string
  readonly label?: string
}) {
  return (
    <div
      aria-label={label}
      role={label ? 'region' : undefined}
      className={cx(
        'min-h-0 flex-1 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]',
        className,
      )}
    >
      {children}
    </div>
  )
}

export const PAGE_CLASS =
  'mx-auto grid w-full max-w-5xl gap-2 py-3 sm:gap-4 sm:px-3 sm:py-6'
export const INSET_CLASS = 'px-4 sm:px-1'
/** A flat lobby card: the surface color alone sets it apart, no outline. */
export const LOBBY_CARD_CLASS = 'bg-surface sm:rounded-2xl'
export const SECTION_CLASS =
  'border-y border-ink/10 bg-surface sm:rounded-xl sm:border'

export function Card({
  children,
  className,
  as: Tag = 'section',
  labelledBy,
}: {
  readonly children: ReactNode
  readonly className?: string
  readonly as?: 'section' | 'div' | 'article'
  readonly labelledBy?: string
}) {
  return (
    <Tag
      aria-labelledby={labelledBy}
      className={cx(SECTION_CLASS, 'px-4 py-3 sm:p-3', className)}
    >
      {children}
    </Tag>
  )
}

export function Eyebrow({
  children,
  className,
}: {
  readonly children: ReactNode
  readonly className?: string
}) {
  return (
    <p
      className={cx(
        'font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-ink/55',
        className,
      )}
    >
      {children}
    </p>
  )
}
