'use client'

import { useState } from 'react'

import {
  formatChangeDate,
  showAllLabel,
  visibleChanges,
  type NextChange,
  type ShippedChange,
} from './changelog'
import { ROWS_CLASS, Tag } from './pitch-parts'

export interface ChangelogListProps {
  readonly next: readonly NextChange[]
  /** Newest first. */
  readonly shipped: readonly ShippedChange[]
  readonly shownAtFirst: number
}

/** What is being built, then what shipped: the first few, with "Show all N". */
export function ChangelogList({
  next,
  shipped,
  shownAtFirst,
}: ChangelogListProps) {
  const [showAll, setShowAll] = useState(false)
  const visible = visibleChanges(shipped, showAll, shownAtFirst)

  return (
    <>
      <ul aria-label="Changes" className={ROWS_CLASS}>
        {next.map((change) => (
          <ChangeRow
            key={change.id}
            title={change.title}
            detail={change.detail}
          >
            <Tag tone="plain">Next</Tag>
          </ChangeRow>
        ))}
        {visible.map((change) => (
          <ChangeRow
            key={change.id}
            title={change.title}
            detail={change.detail}
          >
            <Tag tone="green">
              <time dateTime={change.date}>
                {formatChangeDate(change.date)}
              </time>
            </Tag>
          </ChangeRow>
        ))}
      </ul>
      {shipped.length > shownAtFirst ? (
        <button
          type="button"
          aria-expanded={showAll}
          onClick={() => setShowAll((value) => !value)}
          className="inline-flex min-h-11 items-center self-start rounded-lg text-sm font-bold underline underline-offset-4 hover:text-ink/75 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35"
        >
          {showAllLabel(shipped.length, showAll)}
        </button>
      ) : null}
    </>
  )
}

function ChangeRow({
  title,
  detail,
  children,
}: {
  readonly title: string
  readonly detail: string
  readonly children: React.ReactNode
}) {
  return (
    <li className="flex flex-col gap-0.5 py-2.5">
      <span className="flex items-start justify-between gap-2">
        <span className="text-sm font-semibold leading-5">{title}</span>
        {children}
      </span>
      <span className="text-[13px] leading-5 text-ink/65">{detail}</span>
    </li>
  )
}
