'use client'

import { useEffect, useId, useRef } from 'react'

/**
 * On a phone the back button or edge swipe is how people close things. Each
 * open overlay (a sheet, a dialog, the room's leave guard) adds one history
 * entry with the same URL, tagged with that overlay's id in `history.state`.
 * Going back off the entry closes the overlay instead of leaving the page.
 *
 * The tags are a list, so overlays can stack: a dialog opened from a sheet
 * closes first, then the sheet.
 */
const LAYERS_KEY = 'ddLayers'
/** How long the browser gets to finish a back step this file started. */
const OWN_BACK_GRACE_MS = 1000

export function layersOf(state: unknown): readonly string[] {
  if (typeof state !== 'object' || state === null) return []
  const layers = (state as Record<string, unknown>)[LAYERS_KEY]
  return Array.isArray(layers)
    ? layers.filter((layer): layer is string => typeof layer === 'string')
    : []
}

function withLayers(state: unknown, layers: readonly string[]): object {
  // Keep the router's own fields (Next.js reads them on every popstate).
  return { ...((state ?? {}) as Record<string, unknown>), [LAYERS_KEY]: layers }
}

/** Overlays open right now, oldest first. */
const live: string[] = []
/** Back steps this file started that the browser has not finished. */
let ownBacks = 0
let ownBacksDeadline = 0
/** Whether the popstate being handled right now came from `stepBack`. */
let popIsOwn = false
/** Until this time, overlays that close leave their entry for a navigation. */
let leavingUntil = 0
let installed = false

/**
 * A component can unmount and mount again in one moment (React's strict
 * mode, or a screen swapping while the room connects). The first copy's
 * cleanup steps back, the second copy has already pushed its entry, and the
 * step lands on the first copy's entry. That step is not the person pressing
 * Back, so overlays ignore it, and the entry it lands on is retagged with the
 * overlays that are open now.
 */
function install(): void {
  if (installed) return
  installed = true
  window.addEventListener(
    'popstate',
    (event) => {
      if (ownBacks > 0 && Date.now() > ownBacksDeadline) ownBacks = 0
      popIsOwn = ownBacks > 0
      if (!popIsOwn) return
      ownBacks -= 1
      restoreLiveLayers(event.state)
    },
    // Capture listeners on window run before the overlays' own listeners.
    { capture: true },
  )
}

/**
 * After a back step this file started, make the entries from here up match
 * the overlays that are open: drop tags of overlays that are gone, and push
 * an entry for each open overlay the step went below.
 */
function restoreLiveLayers(state: unknown): void {
  const landed = layersOf(state)
  let kept = 0
  while (kept < landed.length && landed[kept] === live[kept]) kept += 1
  if (kept !== landed.length) {
    window.history.replaceState(withLayers(state, live.slice(0, kept)), '')
  }
  for (let depth = kept + 1; depth <= live.length; depth += 1) {
    window.history.pushState(withLayers(state, live.slice(0, depth)), '')
  }
}

function stepBack(): void {
  ownBacks += 1
  ownBacksDeadline = Date.now() + OWN_BACK_GRACE_MS
  window.history.back()
}

/** How long `navigateFromOverlay` keeps closing overlays from stepping back. */
const LEAVING_GRACE_MS = 3000

/**
 * Call right before a navigation that starts while an overlay is open (the
 * Leave room button, Delete in a dialog), and navigate with `router.replace`.
 * Closing an overlay normally steps history back, and the browser does that
 * later, so the step would undo the navigation. For a short while overlays
 * that close leave their entry alone, and the replace takes it over.
 */
export function navigateFromOverlay(): void {
  leavingUntil = Date.now() + LEAVING_GRACE_MS
}

/**
 * While `active`, Back calls `onBack` instead of leaving the page.
 *
 * Without `stay`, one Back closes the overlay and its entry is gone, and
 * closing the overlay any other way removes the entry too, so history never
 * collects dead entries. With `stay`, the entry is put back after each Back,
 * so the page can ask before letting the person go (the room's leave guard).
 */
export function useBackButton(
  active: boolean,
  onBack: () => void,
  options: { readonly stay?: boolean } = {},
): void {
  const id = useId()
  const stay = options.stay ?? false
  const onBackRef = useRef(onBack)
  useEffect(() => {
    onBackRef.current = onBack
  }, [onBack])

  useEffect(() => {
    if (!active) return
    install()
    live.push(id)
    // The new top entry lists every open overlay, not a copy of the old tags:
    // an entry left behind by a remount may carry a tag that is gone.
    window.history.pushState(withLayers(window.history.state, live), '')
    let popped = false
    const onPop = (event: PopStateEvent) => {
      if (popIsOwn || layersOf(event.state).includes(id)) return
      if (stay) {
        window.history.pushState(withLayers(event.state, live), '')
      } else {
        popped = true
      }
      onBackRef.current()
    }
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      const index = live.lastIndexOf(id)
      if (index >= 0) live.splice(index, 1)
      if (popped || Date.now() < leavingUntil) return
      // Only remove the entry while it is still the one on top. After a
      // navigation it is not, and stepping back would undo the navigation.
      if (layersOf(window.history.state).at(-1) === id) stepBack()
    }
  }, [active, id, stay])
}
