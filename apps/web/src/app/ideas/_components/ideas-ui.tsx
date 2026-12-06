'use client'

import type { Idea, IdeaStatus } from '@drawing-games/protocol'
import Link from 'next/link'
import { useState, type ReactNode, type SVGProps } from 'react'

import { ChevronLeftIcon } from '@/app/words/_components/words-ui'
import { BackLink } from '@/components/ui/back-link'
import { cx } from '@/components/ui/cx'
import { STATUS_LABELS, needsMore } from '@/lib/ideas/board'
import { plural } from '@/lib/plural'

export const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35'

export const TEXT_LINK = cx(
  'font-semibold text-ink underline decoration-ink/30 underline-offset-2',
  FOCUS_RING,
)

export const FIELD = cx(
  'w-full rounded-xl border border-ink/15 bg-surface px-3 py-2.5 text-base text-ink placeholder:text-ink/45',
  FOCUS_RING,
)

/** The page frame every idea board screen uses: back link, one action, the page scrolls. */
export function IdeasShell({
  back,
  action,
  children,
  footer,
}: {
  readonly back: { readonly href: string; readonly label: string }
  readonly action?: ReactNode
  readonly children: ReactNode
  readonly footer?: ReactNode
}) {
  return (
    <main className="flex min-h-dvh flex-col bg-paper text-ink">
      <div className="mx-auto w-full max-w-xl flex-1 px-4 pb-10 pt-3">
        <header className="flex items-center justify-between gap-3">
          <BackLink
            href={back.href}
            className={cx(
              'inline-flex min-h-11 items-center gap-1.5 rounded-lg text-[15px] font-semibold text-ink',
              FOCUS_RING,
            )}
          >
            <ChevronLeftIcon className="size-[18px]" />
            {back.label}
          </BackLink>
          {action}
        </header>
        {children}
      </div>
      {footer ? (
        <div className="sticky bottom-0 border-t border-ink/10 bg-paper">
          <div className="mx-auto w-full max-w-xl px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2.5">
            {footer}
          </div>
        </div>
      ) : null}
    </main>
  )
}

export function HeartIcon({
  filled,
  ...props
}: SVGProps<SVGSVGElement> & { readonly filled: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={2}
      strokeLinejoin="round"
      {...props}
    >
      <path d="M12 20s-7-4.35-7-10a4 4 0 0 1 7-2.65A4 4 0 0 1 19 10c0 5.65-7 10-7 10z" />
    </svg>
  )
}

export function CommentIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinejoin="round"
      {...props}
    >
      <path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-4 3v-3H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" />
    </svg>
  )
}

const STATUS_TONES: Readonly<Record<IdeaStatus, string>> = {
  posted: 'bg-ink/[0.07] text-ink/70',
  planned: 'bg-team-a-soft text-team-a-ink',
  building: 'bg-alert-soft text-alert-ink',
  shipped: 'bg-good-soft text-good-ink',
  declined: 'bg-bad-soft text-bad-ink',
}

export function StatusBadge({ status }: { readonly status: IdeaStatus }) {
  return (
    <span
      className={cx(
        'inline-flex h-[22px] items-center rounded-full px-2 text-[11px] font-bold',
        STATUS_TONES[status],
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  )
}

const LIKED = 'bg-note text-ink ring-2 ring-inset ring-ink/70'
const NOT_LIKED = 'bg-surface text-ink ring-1 ring-inset ring-ink/15'

/** The tall like button at the left of a row: a heart over the count. */
export function LikeCount({
  idea,
  onToggle,
}: {
  readonly idea: Idea
  readonly onToggle: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={idea.likedByMe}
      aria-label={`Like “${idea.title}”, ${plural(idea.likes, 'like')}`}
      onClick={onToggle}
      className={cx(
        'flex h-14 w-12 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl',
        idea.likedByMe ? LIKED : NOT_LIKED,
        FOCUS_RING,
      )}
    >
      <HeartIcon filled={idea.likedByMe} className="size-[18px]" />
      <span className="font-mono text-[13px] font-semibold">{idea.likes}</span>
    </button>
  )
}

/** A like button with words on it, for places with room. */
export function LikeButton({
  liked,
  onToggle,
  children,
}: {
  readonly liked: boolean
  readonly onToggle: () => void
  readonly children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={liked}
      onClick={onToggle}
      className={cx(
        'inline-flex min-h-11 items-center gap-2 rounded-xl px-3.5 text-[15px] font-semibold',
        liked ? LIKED : NOT_LIKED,
        FOCUS_RING,
      )}
    >
      <HeartIcon filled={liked} className="size-[18px]" />
      {children}
    </button>
  )
}

/** Long text, two lines at first, with "more" and "less". */
export function ClampedText({
  text,
  className,
}: {
  readonly text: string
  readonly className?: string
}) {
  const [open, setOpen] = useState(false)
  const long = needsMore(text)
  return (
    <>
      <p
        className={cx(
          'whitespace-pre-line break-words',
          long && !open && 'line-clamp-2',
          className,
        )}
      >
        {text}
      </p>
      {long ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className={cx(
            '-my-2.5 min-h-11 self-start rounded-lg text-[13px]',
            TEXT_LINK,
          )}
        >
          {open ? 'less' : 'more'}
        </button>
      ) : null}
    </>
  )
}

export function Pill({
  selected,
  onClick,
  children,
}: {
  readonly selected: boolean
  readonly onClick: () => void
  readonly children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cx('group min-h-11 rounded-full', FOCUS_RING)}
    >
      <span
        className={cx(
          'inline-flex h-[34px] items-center rounded-full px-3.5 text-sm font-semibold',
          selected
            ? 'bg-ink text-paper'
            : 'bg-surface text-ink ring-1 ring-inset ring-ink/15',
        )}
      >
        {children}
      </span>
    </button>
  )
}

/** A chip for picking several things at once: each picked one shows a check. */
export function TopicChip({
  selected,
  onClick,
  children,
}: {
  readonly selected: boolean
  readonly onClick: () => void
  readonly children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cx('min-h-11 rounded-[10px]', FOCUS_RING)}
    >
      <span
        className={cx(
          'inline-flex h-[34px] items-center gap-1 rounded-[10px] px-3 text-sm font-medium',
          selected
            ? 'bg-note text-ink ring-2 ring-inset ring-ink/70'
            : 'text-ink ring-1 ring-inset ring-ink/15',
        )}
      >
        {selected ? <span aria-hidden="true">✓</span> : null}
        {children}
      </span>
    </button>
  )
}

/** "Post as: Anonymous player" with the "Show my username" switch. */
export function NameSwitch({
  name,
  showName,
  signInNext,
  onChange,
}: {
  readonly name: string | null
  readonly showName: boolean
  /** Where to come back to after signing in. */
  readonly signInNext: string
  readonly onChange: (showName: boolean) => void
}) {
  const on = showName && name !== null
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="truncate text-[15px] font-semibold">
          Post as: {on ? name : 'Anonymous player'}
        </p>
        {name === null ? (
          <p className="text-[13px] text-ink/65">
            <Link
              href={`/account?next=${encodeURIComponent(signInNext)}`}
              className={TEXT_LINK}
            >
              Sign in
            </Link>{' '}
            to show your username.
          </p>
        ) : (
          <p id="show-name-label" className="text-[13px] text-ink/65">
            Show my username
          </p>
        )}
      </div>
      {name === null ? null : (
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby="show-name-label"
          onClick={() => onChange(!on)}
          className={cx(
            'flex h-11 w-[52px] shrink-0 items-center rounded-full',
            FOCUS_RING,
          )}
        >
          <span
            className={cx(
              'flex h-[30px] w-[52px] items-center rounded-full p-[3px] transition-colors',
              on ? 'justify-end bg-ink' : 'justify-start bg-ink/35',
            )}
          >
            <span className="size-6 rounded-full bg-surface" />
          </span>
        </button>
      )}
    </div>
  )
}

export function Notice({
  tone = 'bad',
  children,
}: {
  readonly tone?: 'bad' | 'note'
  readonly children: ReactNode
}) {
  return (
    <p
      role={tone === 'bad' ? 'alert' : 'status'}
      className={cx(
        'rounded-xl px-3 py-2.5 text-sm leading-5',
        tone === 'bad' ? 'bg-bad-soft text-bad-ink' : 'bg-note text-ink',
      )}
    >
      {children}
    </p>
  )
}

export function LoadingRows({ label }: { readonly label: string }) {
  return (
    <div aria-busy="true" aria-label={label} className="grid gap-2">
      <div className="h-20 animate-pulse rounded-[14px] bg-ink/10" />
      <div className="h-20 animate-pulse rounded-[14px] bg-ink/5" />
    </div>
  )
}
