'use client'

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'

import { cx } from '@/components/ui/cx'

import {
  clampIndex,
  indexAfterKey,
  indexFromScroll,
  slideLabel,
} from './carousel-math'

const GoToSlideContext = createContext<(index: number) => void>(() => {})

const ROUND_BUTTON_CLASS =
  'grid size-11 shrink-0 place-items-center rounded-full border transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35 aria-disabled:cursor-not-allowed aria-disabled:opacity-35'

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export interface CarouselProps {
  /** Names the card for screen readers, for example "Use it for studying". */
  readonly label: string
  readonly slides: readonly ReactNode[]
}

/**
 * One homepage card: slides side by side in a scroll-snap row. A finger
 * swipes it; the arrows, the dots and the arrow keys move it one slide at a
 * time. It never moves on its own.
 */
export function Carousel({ label, slides }: CarouselProps) {
  const scroller = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const count = slides.length

  const goTo = useCallback(
    (next: number) => {
      const row = scroller.current
      if (!row) return
      row.scrollTo({
        left: clampIndex(next, count) * row.clientWidth,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      })
    },
    [count],
  )

  const onScroll = () => {
    const row = scroller.current
    if (!row) return
    setIndex(indexFromScroll(row.scrollLeft, row.clientWidth, count))
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    const next = indexAfterKey(event.key, index, count)
    if (next === null) return
    event.preventDefault()
    goTo(next)
  }

  const atStart = index === 0
  const atEnd = index === count - 1

  return (
    <section
      aria-roledescription="carousel"
      aria-label={label}
      className="overflow-hidden rounded-2xl border border-line bg-surface"
    >
      <GoToSlideContext.Provider value={goTo}>
        <div
          ref={scroller}
          tabIndex={0}
          aria-label={`${label}: slides. Use the left and right arrow keys.`}
          role="group"
          onScroll={onScroll}
          onKeyDown={onKeyDown}
          className="relative flex snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent [&::-webkit-scrollbar]:hidden"
        >
          {slides.map((slide, position) => (
            <div
              key={position}
              role="group"
              aria-roledescription="slide"
              aria-label={slideLabel(position, count)}
              className="flex w-full min-w-0 shrink-0 snap-start snap-always flex-col gap-3 p-4"
            >
              {slide}
            </div>
          ))}
        </div>
      </GoToSlideContext.Provider>

      <div className="flex items-center justify-between gap-1 border-t border-line px-3 py-2">
        <button
          type="button"
          aria-label="Previous slide"
          aria-disabled={atStart}
          onClick={() => goTo(index - 1)}
          className={cx(
            ROUND_BUTTON_CLASS,
            'border-ink/15 bg-surface text-ink hover:bg-ink/5',
          )}
        >
          <Chevron direction="left" />
        </button>
        <div className="flex min-w-0 flex-1 items-center justify-center">
          {slides.map((_, position) => {
            const current = position === index
            return (
              <button
                key={position}
                type="button"
                aria-label={`Slide ${slideLabel(position, count)}`}
                aria-current={current ? 'true' : undefined}
                onClick={() => goTo(position)}
                className="group grid h-11 min-w-6 max-w-11 flex-1 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35"
              >
                <span
                  className={cx(
                    'block h-1.5 rounded-full transition-[width,background-color] duration-200',
                    current
                      ? 'w-4.5 bg-accent'
                      : 'w-1.5 bg-ink/50 group-hover:bg-ink/70',
                  )}
                />
              </button>
            )
          })}
        </div>
        <button
          type="button"
          aria-label="Next slide"
          aria-disabled={atEnd}
          onClick={() => goTo(index + 1)}
          className={cx(
            ROUND_BUTTON_CLASS,
            'border-transparent bg-accent text-on-accent hover:brightness-95',
          )}
        >
          <Chevron direction="right" />
        </button>
      </div>
    </section>
  )
}

export interface GoToSlideButtonProps {
  /** The slide to show, counted from 0. */
  readonly slide: number
  readonly className?: string
  readonly children: ReactNode
}

/** A button inside a slide that moves its own card to another slide. */
export function GoToSlideButton({
  slide,
  className,
  children,
}: GoToSlideButtonProps) {
  const goTo = useContext(GoToSlideContext)
  return (
    <button type="button" onClick={() => goTo(slide)} className={className}>
      {children}
    </button>
  )
}

function Chevron({ direction }: { readonly direction: 'left' | 'right' }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={direction === 'left' ? 'M15 18l-6-6 6-6' : 'M9 6l6 6-6 6'} />
    </svg>
  )
}
