import type { ComponentPropsWithRef, ReactNode } from 'react'

import { cx } from './cx'

export interface IconButtonProps extends Omit<
  ComponentPropsWithRef<'button'>,
  'children'
> {
  readonly label: string
  readonly children: ReactNode
  readonly pressed?: boolean
  readonly tone?: 'plain' | 'solid'
}

export function IconButton({
  label,
  children,
  pressed,
  tone = 'plain',
  className,
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={cx(
        'grid size-11 shrink-0 select-none place-items-center rounded-xl border-2 transition duration-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35 disabled:pointer-events-none disabled:opacity-35',
        tone === 'solid'
          ? 'border-ink bg-surface active:translate-x-px active:translate-y-px'
          : 'border-transparent bg-ink/5 hover:bg-ink/10 active:scale-95',
        'aria-pressed:border-ink aria-pressed:bg-surface',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}
