import type { ComponentPropsWithRef } from 'react'

import { cx } from './cx'

export type ButtonVariant =
  'primary' | 'secondary' | 'accent' | 'lime' | 'success' | 'dark' | 'ghost'
export type ButtonSize = 'sm' | 'md' | 'lg'

/** Filled buttons: flat color, no outline, a slight darkening on hover. */
const FILLED = 'border-transparent hover:brightness-95 active:brightness-90'

const VARIANT_CLASSES: Readonly<Record<ButtonVariant, string>> = {
  primary: `${FILLED} bg-[#5c4cf2] text-white`,
  secondary:
    'border-black/15 bg-white text-[#181713] hover:bg-black/[0.03] active:bg-black/5',
  accent: `${FILLED} bg-[#ff6b4a] text-[#181713]`,
  lime: `${FILLED} bg-[#fbf3cf] text-[#181713]`,
  success: `${FILLED} bg-[#1f9d72] text-white`,
  dark: `${FILLED} bg-[#181713] text-white`,
  ghost: 'border-transparent bg-transparent text-[#181713] hover:bg-black/5',
}

const SIZE_CLASSES: Readonly<Record<ButtonSize, string>> = {
  sm: 'min-h-11 rounded-lg px-3 text-sm',
  md: 'min-h-11 rounded-lg px-4 text-base',
  lg: 'min-h-12 rounded-xl px-5 text-base',
}

const BASE =
  'inline-flex select-none items-center justify-center gap-2 border font-bold tracking-[-0.01em] transition duration-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#5c4cf2]/35 disabled:pointer-events-none disabled:opacity-45'

/** Class names for anything that should look like a button (e.g. a Link). */
export function buttonClassName(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  extra?: string,
): string {
  return cx(BASE, VARIANT_CLASSES[variant], SIZE_CLASSES[size], extra)
}

export interface ButtonProps extends ComponentPropsWithRef<'button'> {
  readonly variant?: ButtonVariant
  readonly size?: ButtonSize
  /** Stretch to the container width. */
  readonly block?: boolean
  /** Shows a busy state and blocks clicks. */
  readonly loading?: boolean
}

export function Button({
  variant = 'primary',
  size = 'md',
  block = false,
  loading = false,
  className,
  disabled,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClassName(
        variant,
        size,
        cx(block && 'w-full', className),
      )}
      {...rest}
    >
      {loading ? <Spinner /> : null}
      {children}
    </button>
  )
}

export function Spinner({ className }: { readonly className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent',
        className,
      )}
    />
  )
}
