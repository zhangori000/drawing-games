import { cx } from './cx'

/**
 * A drawn back arrow. The "←" text glyph sits on the font's baseline, so it
 * never centers in a round button; an SVG is centered exactly.
 */
export function BackArrow({ className }: { readonly className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cx('block size-5', className)}
    >
      <path d="M19 12H5" />
      <path d="M11 6l-6 6 6 6" />
    </svg>
  )
}
