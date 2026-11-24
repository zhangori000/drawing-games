'use client'

import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react'

const WAIT_FOR_CLICK_AFTER_POINTER_UP_MS = 80
const IGNORE_LATE_CLICK_AFTER_FALLBACK_MS = 1000

export interface PressKeepingFocusHandlers {
  readonly onPointerDown: (event: PointerEvent<HTMLElement>) => void
  readonly onPointerUp: (event: PointerEvent<HTMLElement>) => void
  readonly onPointerCancel: () => void
  readonly onClick: (event: MouseEvent<HTMLElement>) => void
}

function releasedOverItsTarget(event: PointerEvent<HTMLElement>): boolean {
  const { left, right, top, bottom } =
    event.currentTarget.getBoundingClientRect()
  return (
    event.clientX >= left &&
    event.clientX <= right &&
    event.clientY >= top &&
    event.clientY <= bottom
  )
}

export function usePressKeepingFocus(
  onPress: () => void,
): PressKeepingFocusHandlers {
  const latestOnPress = useRef(onPress)
  useEffect(() => {
    latestOnPress.current = onPress
  })
  const fallbackTimer = useRef<number | null>(null)
  const ranFromFallbackAt = useRef<number | null>(null)

  const cancelFallback = () => {
    if (fallbackTimer.current === null) return
    window.clearTimeout(fallbackTimer.current)
    fallbackTimer.current = null
  }
  useEffect(() => cancelFallback, [])

  return {
    onPointerDown: (event) => event.preventDefault(),
    onPointerUp: (event) => {
      if (event.button > 0 || !releasedOverItsTarget(event)) return
      cancelFallback()
      fallbackTimer.current = window.setTimeout(() => {
        fallbackTimer.current = null
        ranFromFallbackAt.current = performance.now()
        latestOnPress.current()
      }, WAIT_FOR_CLICK_AFTER_POINTER_UP_MS)
    },
    onPointerCancel: cancelFallback,
    onClick: (event) => {
      event.preventDefault()
      cancelFallback()
      const ranAt = ranFromFallbackAt.current
      ranFromFallbackAt.current = null
      const alreadyRanForThisPress =
        ranAt !== null &&
        performance.now() - ranAt < IGNORE_LATE_CLICK_AFTER_FALLBACK_MS
      if (!alreadyRanForThisPress) latestOnPress.current()
    },
  }
}
