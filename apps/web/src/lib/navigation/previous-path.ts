'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'

import { isRecord, readJson, writeJson } from '../browser-storage'

/**
 * Remembers the page before this one in this tab, so an on-page back link can
 * act like the browser's Back when it points at that page. Without this, a
 * back link pushes a new entry, and the browser's Back then returns to the
 * page the person just left, in a loop.
 */
const KEY = 'dd-route-trail'

interface Trail {
  readonly previous: string | null
  readonly current: string
}

function readTrail(): Trail | null {
  const value = readJson('session', KEY)
  if (!isRecord(value) || typeof value.current !== 'string') return null
  return {
    current: value.current,
    previous: typeof value.previous === 'string' ? value.previous : null,
  }
}

export function previousPath(): string | null {
  return readTrail()?.previous ?? null
}

/** Mounted once for the whole site; records each new pathname. */
export function useRouteTrail(): void {
  const pathname = usePathname()
  useEffect(() => {
    const trail = readTrail()
    if (trail?.current === pathname) return
    writeJson('session', KEY, {
      previous: trail?.current ?? null,
      current: pathname,
    } satisfies Trail)
  }, [pathname])
}
