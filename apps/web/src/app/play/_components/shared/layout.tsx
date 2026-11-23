import type { ReactNode } from 'react'

import { cx } from '@/components/ui/cx'

/**
 * A region that scrolls inside the fixed play viewport. The document itself
 * never scrolls; overscroll stays contained so it cannot chain to the page.
 */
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

/**
 * Phone layout, in one place. On a phone the bars and every section run
 * edge to edge, whatever sits straight on the page keeps one 16 px margin,
 * and nothing is boxed inside another box: stacked margins, borders and
 * paddings are what make a small screen feel cramped. From 640 px up a
 * screen is a centered column of rounded cards.
 */
export const PAGE_CLASS =
  'mx-auto grid w-full max-w-5xl gap-2 py-3 sm:gap-4 sm:px-3 sm:py-6'
/** For text and controls that sit straight on the page. */
export const INSET_CLASS = 'px-4 sm:px-1'
/** A full-width band on a phone, a rounded card from 640 px up. */
export const SECTION_CLASS =
  'border-y border-black/10 bg-[#fffdf7] sm:rounded-xl sm:border'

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

/** Small mono uppercase label above a heading or group. */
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
        'font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-black/55',
        className,
      )}
    >
      {children}
    </p>
  )
}
