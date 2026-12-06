import type { ReactNode, SVGProps } from 'react'

import { BackLink } from '@/components/ui/back-link'
import { cx } from '@/components/ui/cx'
import type { FolderColor } from '@/lib/word-packs'

export const FOLDER_COLOR_STYLES: Readonly<
  Record<
    FolderColor,
    { readonly bg: string; readonly fg: string; readonly label: string }
  >
> = {
  blue: { bg: '#dfe9ff', fg: '#1d3f8f', label: 'Blue' },
  green: { bg: '#d8f3e7', fg: '#0d5c41', label: 'Green' },
  peach: { bg: '#ffe1d6', fg: '#8a2e12', label: 'Peach' },
  yellow: { bg: '#fbf3cf', fg: '#6b5200', label: 'Yellow' },
  lilac: { bg: '#ece9ff', fg: '#3b2fc2', label: 'Lilac' },
}

export function WordsShell({
  back,
  children,
  footer,
}: {
  readonly back: { readonly href: string; readonly label: string }
  readonly children: ReactNode
  readonly footer?: ReactNode
}) {
  return (
    <main className="flex min-h-dvh flex-col bg-paper text-ink">
      <div className="mx-auto w-full max-w-xl flex-1 px-4 pb-28 pt-3">
        <BackLink
          href={back.href}
          className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-ink"
        >
          <ChevronLeftIcon className="size-[18px]" />
          {back.label}
        </BackLink>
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

export function FolderMark({
  color,
  size = 'md',
}: {
  readonly color: FolderColor
  readonly size?: 'sm' | 'md' | 'lg'
}) {
  const style = FOLDER_COLOR_STYLES[color]
  return (
    <span
      aria-hidden="true"
      className={cx(
        'grid shrink-0 place-items-center',
        size === 'sm' && 'size-6 rounded-md',
        size === 'md' && 'size-9 rounded-[9px]',
        size === 'lg' && 'size-11 rounded-xl',
      )}
      style={{ background: style.bg, color: style.fg }}
    >
      <FolderIcon className={size === 'sm' ? 'size-3.5' : 'size-[18px]'} />
    </span>
  )
}

export function ListBox({
  children,
  className,
}: {
  readonly children: ReactNode
  readonly className?: string
}) {
  return (
    <div
      className={cx(
        'overflow-hidden rounded-[14px] border border-ink/[0.08] bg-surface [&>*+*]:border-t [&>*+*]:border-ink/[0.07]',
        className,
      )}
    >
      {children}
    </div>
  )
}

export function SectionLabel({
  children,
  aside,
}: {
  readonly children: ReactNode
  readonly aside?: ReactNode
}) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-3">
      <h2 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-ink/70">
        {children}
      </h2>
      {aside ? <span className="text-[13px] text-ink/70">{aside}</span> : null}
    </div>
  )
}

type IconProps = SVGProps<SVGSVGElement>

function Svg({
  children,
  ...props
}: IconProps & { readonly children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      {children}
    </svg>
  )
}

export function FolderIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </Svg>
  )
}

export function NewFolderIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <path d="M12 11v5M9.5 13.5h5" />
    </Svg>
  )
}

export function PlusIcon(props: IconProps) {
  return (
    <Svg strokeWidth={2.2} {...props}>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  )
}

export function ChevronLeftIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M15 18l-6-6 6-6" />
    </Svg>
  )
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M9 6l6 6-6 6" />
    </Svg>
  )
}

export function SearchIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </Svg>
  )
}

export function ClipboardIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="8" y="3" width="8" height="4" rx="1" />
      <path d="M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
    </Svg>
  )
}

export function PencilIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
      <path d="M13.5 6.5l4 4" />
    </Svg>
  )
}

export function MoreIcon(props: IconProps) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" {...props}>
      <circle cx="5" cy="12" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="19" cy="12" r="1.8" />
    </svg>
  )
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`
}
