'use client'

import { useState } from 'react'

import type { GuessFeedback } from '@/lib/realtime/use-room'

import { useRoomSession } from '../room-session'

export function useFreshFeedback(): GuessFeedback | null {
  const { lastFeedback } = useRoomSession()
  const [baselineId] = useState(() => lastFeedback?.id ?? 0)
  return lastFeedback && lastFeedback.id > baselineId ? lastFeedback : null
}
