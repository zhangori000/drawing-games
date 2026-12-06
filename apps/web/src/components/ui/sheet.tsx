'use client'

import { useEffect, useId, useRef, type ReactNode } from 'react'

import { cx } from './cx'
import { BackArrow } from './back-arrow'
import { useBackButton } from '@/lib/navigation/back-button'

/**
 * A page-sized dialog: full screen on a phone, a tall centered panel on a
 * laptop. The header keeps the title and Done in reach while the body scrolls.
 */
export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  testId,
}: {
  readonly open: boolean
  readonly onClose: () => void
  readonly title: string
  readonly subtitle?: ReactNode
  readonly children: ReactNode
  readonly testId?: string
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  // On a phone the sheet looks like its own page, so Back closes it.
  useBackButton(open, onClose)

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      data-testid={testId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      className={cx(
        'm-0 h-dvh max-h-none w-full max-w-none bg-paper p-0 text-ink backdrop:bg-black/45',
        'sm:m-auto sm:h-[min(52rem,calc(100dvh-3rem))] sm:w-[min(100%-2rem,40rem)] sm:rounded-2xl sm:border sm:border-ink/10',
      )}
    >
      {open ? (
        <div className="flex h-full min-h-0 flex-col">
          <header className="flex shrink-0 items-center gap-2 border-b border-ink/10 bg-surface py-2 pl-2 pr-4 pt-[max(0.5rem,env(safe-area-inset-top))]">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              title="Back"
              className="grid size-11 shrink-0 place-items-center rounded-xl text-ink hover:bg-ink/5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35"
            >
              <BackArrow />
            </button>
            <div className="min-w-0 flex-1">
              <h2
                id={titleId}
                className="truncate text-lg font-bold tracking-[-0.02em]"
              >
                {title}
              </h2>
              {subtitle ? (
                <p className="truncate text-xs font-semibold text-ink/55">
                  {subtitle}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 rounded-xl bg-ink px-4 text-sm font-bold text-paper focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35"
            >
              Done
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
            {children}
          </div>
        </div>
      ) : null}
    </dialog>
  )
}
