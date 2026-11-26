import type { ReactNode } from 'react'

import { cx } from '@/components/ui/cx'

export function SettingsSection({
  title,
  summary,
  summaryExtra,
  testId,
  className,
  children,
}: {
  readonly title: string
  readonly summary: ReactNode
  readonly summaryExtra?: ReactNode
  readonly testId?: string
  readonly className?: string
  readonly children: ReactNode
}) {
  return (
    <details
      data-settings-section=""
      data-testid={testId}
      className="group border-t border-black/10 first:border-t-0"
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[#5c4cf2]/35 [&::-webkit-details-marker]:hidden">
        <span className="grid min-w-0 gap-0.5">
          <span className="text-base font-bold">{title}</span>
          <span className="text-sm leading-5 text-black/55">
            {summary}
            {summaryExtra}
          </span>
        </span>
        <span
          aria-hidden="true"
          className="shrink-0 text-xl text-black/45 transition-transform group-open:rotate-180"
        >
          ⌄
        </span>
      </summary>
      <div className={cx('border-t border-black/10 px-4 py-3', className)}>
        {children}
      </div>
    </details>
  )
}
