'use client'

import { useCallback, useMemo, useRef, useState } from 'react'

export interface Pending {
  has(key: string): boolean
  readonly any: boolean
  run(key: string, task: () => Promise<unknown>): Promise<boolean>
}

export function usePending(): Pending {
  const inFlight = useRef(new Set<string>())
  const [keys, setKeys] = useState<readonly string[]>([])

  const run = useCallback(async (key: string, task: () => Promise<unknown>) => {
    if (inFlight.current.has(key)) return false
    inFlight.current.add(key)
    setKeys([...inFlight.current])
    try {
      await task()
      return true
    } catch {
      return false
    } finally {
      inFlight.current.delete(key)
      setKeys([...inFlight.current])
    }
  }, [])

  return useMemo(
    () => ({
      has: (key: string) => keys.includes(key),
      any: keys.length > 0,
      run,
    }),
    [keys, run],
  )
}
