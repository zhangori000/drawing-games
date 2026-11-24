'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'

import { cx } from '../ui/cx'
import { isEditableElement } from './editable'

export interface GameViewportState {
  readonly keyboardOpen: boolean
  readonly inAppKeyboard: boolean
  readonly keyboardShown: boolean
  readonly height: number
  readonly width: number
  readonly keyboardIndependentLayoutHeight: number
}

interface MeasuredViewport {
  readonly keyboardOpen: boolean
  readonly height: number
  readonly width: number
  readonly keyboardIndependentLayoutHeight: number
}

const GameViewportContext = createContext<GameViewportState>({
  keyboardOpen: false,
  inAppKeyboard: false,
  keyboardShown: false,
  height: 0,
  width: 0,
  keyboardIndependentLayoutHeight: 0,
})

const InAppKeyboardContext = createContext<() => () => void>(() => () => {})

export function useGameViewport(): GameViewportState {
  return useContext(GameViewportContext)
}

export function useInAppKeyboard(shown: boolean): void {
  const register = useContext(InAppKeyboardContext)
  useLayoutEffect(() => {
    if (!shown) return
    return register()
  }, [shown, register])
}

const KEYBOARD_OPEN_BELOW_HEIGHT_SHARE = 0.8
const DOUBLE_TAP_MS = 300
const INTERACTIVE_SELECTOR =
  'button, a, input, textarea, select, label, summary, canvas, [role="button"], [contenteditable="true"]'

export interface GameViewportProps {
  readonly children: ReactNode
  readonly className?: string
}

const PAGE_ZOOMED_ABOVE_SCALE = 1.01

export function GameViewport({ children, className }: GameViewportProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [measured, setMeasured] = useState<MeasuredViewport>({
    keyboardOpen: false,
    height: 0,
    width: 0,
    keyboardIndependentLayoutHeight: 0,
  })
  const [inAppKeyboards, setInAppKeyboards] = useState(0)
  const registerInAppKeyboard = useCallback(() => {
    setInAppKeyboards((count) => count + 1)
    return () => setInAppKeyboards((count) => Math.max(0, count - 1))
  }, [])
  const state = useMemo<GameViewportState>(
    () => ({
      keyboardOpen: measured.keyboardOpen,
      inAppKeyboard: inAppKeyboards > 0,
      keyboardShown: measured.keyboardOpen || inAppKeyboards > 0,
      height: measured.height,
      width: measured.width,
      keyboardIndependentLayoutHeight: measured.keyboardIndependentLayoutHeight,
    }),
    [measured, inAppKeyboards],
  )

  useVisualViewportPin(rootRef, setMeasured)
  useDocumentScrollLock()
  useZoomGuards(rootRef)

  return (
    <GameViewportContext value={state}>
      <InAppKeyboardContext value={registerInAppKeyboard}>
        <div
          ref={rootRef}
          data-game-viewport=""
          data-keyboard-open={state.keyboardOpen || undefined}
          data-keyboard-shown={state.keyboardShown || undefined}
          className={cx(
            'fixed inset-x-0 top-0 flex h-dvh flex-col overflow-hidden bg-[#f5f0e8] text-[#181713] will-change-transform',
            className,
          )}
          style={{
            touchAction: 'pan-x pan-y',
            overscrollBehavior: 'none',
            paddingTop: 'env(safe-area-inset-top)',
            paddingRight: 'env(safe-area-inset-right)',
            paddingBottom: 'env(safe-area-inset-bottom)',
            paddingLeft: 'env(safe-area-inset-left)',
          }}
        >
          {children}
        </div>
      </InAppKeyboardContext>
    </GameViewportContext>
  )
}

function useVisualViewportPin(
  rootRef: RefObject<HTMLDivElement | null>,
  setState: (update: (previous: MeasuredViewport) => MeasuredViewport) => void,
): void {
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const viewport = window.visualViewport
    let baselineWidth = window.innerWidth
    let keyboardClosedHeight = 0
    let frame = 0

    const measure = () => {
      frame = 0
      if ((viewport?.scale ?? 1) > PAGE_ZOOMED_ABOVE_SCALE) return
      const height = Math.round(viewport?.height ?? window.innerHeight)
      const offsetTop = Math.round(viewport?.offsetTop ?? 0)
      root.style.height = `${height}px`
      root.style.transform = offsetTop
        ? `translate3d(0, ${offsetTop}px, 0)`
        : ''

      const editable = isEditableElement(document.activeElement)
      const width = window.innerWidth
      if (width !== baselineWidth) {
        baselineWidth = width
        keyboardClosedHeight = height
      } else if (!editable) {
        keyboardClosedHeight = height
      } else {
        keyboardClosedHeight = Math.max(keyboardClosedHeight, height)
      }
      const keyboardOpen =
        editable &&
        height < keyboardClosedHeight * KEYBOARD_OPEN_BELOW_HEIGHT_SHARE
      const keyboardIndependentLayoutHeight = keyboardOpen
        ? keyboardClosedHeight
        : height

      setState((previous) =>
        previous.height === height &&
        previous.keyboardOpen === keyboardOpen &&
        previous.width === width &&
        previous.keyboardIndependentLayoutHeight ===
          keyboardIndependentLayoutHeight
          ? previous
          : { height, keyboardOpen, width, keyboardIndependentLayoutHeight },
      )
    }
    const schedule = () => {
      if (frame === 0) frame = window.requestAnimationFrame(measure)
    }

    schedule()
    viewport?.addEventListener('resize', schedule)
    viewport?.addEventListener('scroll', schedule)
    window.addEventListener('resize', schedule)
    document.addEventListener('focusin', schedule)
    document.addEventListener('focusout', schedule)
    return () => {
      if (frame !== 0) window.cancelAnimationFrame(frame)
      viewport?.removeEventListener('resize', schedule)
      viewport?.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      document.removeEventListener('focusin', schedule)
      document.removeEventListener('focusout', schedule)
    }
  }, [rootRef, setState])
}

function useDocumentScrollLock(): void {
  useEffect(() => {
    const targets = [document.documentElement, document.body]
    const previous = targets.map((element) => ({
      overflow: element.style.overflow,
      overscrollBehavior: element.style.overscrollBehavior,
    }))
    for (const element of targets) {
      element.style.overflow = 'hidden'
      element.style.overscrollBehavior = 'none'
    }
    return () => {
      targets.forEach((element, index) => {
        element.style.overflow = previous[index]?.overflow ?? ''
        element.style.overscrollBehavior =
          previous[index]?.overscrollBehavior ?? ''
      })
    }
  }, [])
}

function useZoomGuards(rootRef: RefObject<HTMLDivElement | null>): void {
  useEffect(() => {
    const root = rootRef.current
    if (!root) return

    const cancelGesture = (event: Event) => {
      if (event.target instanceof Node && root.contains(event.target)) {
        event.preventDefault()
      }
    }

    let lastTouchEndAt = 0
    const guardDoubleTap = (event: TouchEvent) => {
      const now = event.timeStamp
      const target = event.target
      const interactive =
        target instanceof Element && target.closest(INTERACTIVE_SELECTOR)
      if (!interactive && now - lastTouchEndAt < DOUBLE_TAP_MS) {
        event.preventDefault()
      }
      lastTouchEndAt = now
    }

    const gestureEvents = ['gesturestart', 'gesturechange', 'gestureend']
    for (const name of gestureEvents) {
      document.addEventListener(name, cancelGesture, { passive: false })
    }
    root.addEventListener('touchend', guardDoubleTap, { passive: false })
    return () => {
      for (const name of gestureEvents) {
        document.removeEventListener(name, cancelGesture)
      }
      root.removeEventListener('touchend', guardDoubleTap)
    }
  }, [rootRef])
}
