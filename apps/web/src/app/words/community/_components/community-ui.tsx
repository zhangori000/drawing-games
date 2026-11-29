import type { CommunityTopic } from '@drawing-games/protocol'
import type { ReactNode, SVGProps } from 'react'

import { cx } from '@/components/ui/cx'
import { TOPIC_COLORS, TOPIC_LABELS } from '@/lib/community/topics'

export function TopicTag({ topic }: { readonly topic: CommunityTopic }) {
  const color = TOPIC_COLORS[topic]
  return (
    <span
      className="shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold"
      style={{ background: color.bg, color: color.fg }}
    >
      {TOPIC_LABELS[topic]}
    </span>
  )
}

/** A chip that is picked or not; a picked one always shows a check. */
export function PickChip({
  picked,
  onPick,
  children,
  color,
}: {
  readonly picked: boolean
  readonly onPick: () => void
  readonly children: ReactNode
  readonly color?: { readonly bg: string; readonly fg: string }
}) {
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={onPick}
      style={
        picked && color
          ? {
              background: color.bg,
              color: color.fg,
              boxShadow: `inset 0 0 0 2px ${color.fg}`,
            }
          : undefined
      }
      className={cx(
        'inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35',
        picked
          ? color
            ? ''
            : 'bg-ink text-paper'
          : 'bg-surface text-ink shadow-[inset_0_0_0_1px_rgb(0_0_0/0.14)] hover:bg-ink/[0.03] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.18)]',
      )}
    >
      {picked ? <span aria-hidden="true">✓</span> : null}
      {children}
    </button>
  )
}

export function HeartIcon({
  filled = false,
  ...props
}: SVGProps<SVGSVGElement> & { readonly filled?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z" />
    </svg>
  )
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: {
  readonly checked: boolean
  readonly onChange: (checked: boolean) => void
  readonly label: string
  readonly description?: ReactNode
  readonly disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35 disabled:opacity-55"
    >
      <span className="grid gap-0.5">
        <span className="text-[15px] font-semibold">{label}</span>
        {description ? (
          <span className="text-[13px] leading-5 text-ink/70">
            {description}
          </span>
        ) : null}
      </span>
      <span
        aria-hidden="true"
        className={cx(
          'flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors',
          checked ? 'justify-end bg-accent' : 'justify-start bg-ink/35',
        )}
      >
        <span className="size-6 rounded-full bg-white shadow" />
      </span>
    </button>
  )
}
