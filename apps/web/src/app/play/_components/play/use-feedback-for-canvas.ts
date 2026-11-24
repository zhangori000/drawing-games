'use client'

import { feedbackForCanvas } from '@/lib/realtime/room-client'
import type { GuessFeedback } from '@/lib/realtime/use-room'

import { useRoomSession } from '../room-session'

export function useFeedbackForCanvas(
  canvasId: string | null,
): GuessFeedback | null {
  return feedbackForCanvas(useRoomSession().lastFeedback, canvasId)
}
