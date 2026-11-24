'use client'

import { useEffect, useState } from 'react'

import { getRoomInfo, type RoomInfo } from './rooms-api'

export const ROOM_INFO_POLL_MS = 3_000

export const ROOM_INFO_POLL_AFTER_FAILURE_MS = 10_000

export function roomInfoPollDelayMs(failed: boolean): number {
  return failed ? ROOM_INFO_POLL_AFTER_FAILURE_MS : ROOM_INFO_POLL_MS
}

export function useRoomInfo(roomCode: string): RoomInfo | null {
  const [info, setInfo] = useState<RoomInfo | null>(null)

  useEffect(() => {
    let cancelled = false
    let inFlight = false
    let timer: ReturnType<typeof setTimeout> | null = null

    const visible = () => document.visibilityState !== 'hidden'

    const schedule = (delayMs: number) => {
      if (cancelled || !visible()) return
      timer = setTimeout(() => {
        timer = null
        void poll()
      }, delayMs)
    }

    const poll = async () => {
      if (cancelled || inFlight) return
      inFlight = true
      let failed = false
      try {
        const next = await getRoomInfo(roomCode)
        if (!cancelled) setInfo(next)
      } catch {
        failed = true
      } finally {
        inFlight = false
      }
      schedule(roomInfoPollDelayMs(failed))
    }

    const onVisibilityChange = () => {
      if (visible() && timer === null && !inFlight) void poll()
    }

    void poll()
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      cancelled = true
      if (timer !== null) clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [roomCode])

  return info
}
