import type { MouseEvent, ReactNode } from 'react'

import { cx } from '@/components/ui/cx'

/**
 * One source of words (game packs, public packs, my packs, this room's words).
 * Each opens on its own so a host only sees the source they are working with.
 */
export function WordGroup({
  icon,
  title,
  summary,
  badge,
  control,
  testId,
  defaultOpen = false,
  disabled = false,
  children,
}: {
  readonly icon: string
  readonly title: string
  readonly summary: ReactNode
  readonly badge?: string
  /** A switch for the whole group, shown on the row so it works closed. */
  readonly control?: ReactNode
  readonly testId?: string
  readonly defaultOpen?: boolean
  readonly disabled?: boolean
  readonly children: ReactNode
}) {
  return (
    <details
      data-testid={testId}
      open={defaultOpen || undefined}
      className={cx(
        'group rounded-xl border border-ink/10 bg-surface',
        disabled && 'opacity-75',
      )}
    >
      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 rounded-xl px-3 py-2.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35 [&::-webkit-details-marker]:hidden">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-lg bg-ink/5 text-lg"
        >
          {icon}
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="flex flex-wrap items-center gap-2 text-base font-bold">
            {title}
            {badge ? (
              <span className="rounded-full bg-ink/5 px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.06em] text-ink/55">
                {badge}
              </span>
            ) : null}
          </span>
          <span className="text-sm leading-5 text-ink/55">{summary}</span>
        </span>
        {control}
        <span
          aria-hidden="true"
          className="shrink-0 text-xl text-ink/45 transition-transform group-open:rotate-180"
        >
          ⌄
        </span>
      </summary>
      <div className="grid gap-3 border-t border-ink/10 px-3 py-3">
        {children}
      </div>
    </details>
  )
}

/**
 * An on/off switch that sits on a word group's row. Tapping it changes the
 * setting without opening or closing the group.
 */
export function GroupSwitch({
  label,
  checked,
  disabled = false,
  onChange,
  testId,
}: {
  readonly label: string
  readonly checked: boolean
  readonly disabled?: boolean
  readonly onChange: (checked: boolean) => void
  readonly testId?: string
}) {
  const press = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    if (!disabled) onChange(!checked)
  }
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-disabled={disabled || undefined}
      data-testid={testId}
      onClick={press}
      className={cx(
        'grid min-h-11 shrink-0 place-items-center rounded-xl px-1 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35',
        disabled ? 'cursor-not-allowed' : 'cursor-pointer',
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          'relative h-7 w-12 rounded-full border border-ink/10 transition-colors',
          checked ? 'bg-good' : 'bg-line',
          disabled && 'opacity-50',
        )}
      >
        <span
          className={cx(
            'absolute top-0.5 size-5 rounded-full border border-ink/10 bg-surface transition-[left]',
            checked ? 'left-[calc(100%-1.375rem)]' : 'left-0.5',
          )}
        />
      </span>
    </button>
  )
}
