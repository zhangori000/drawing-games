'use client'

import type { Idea } from '@drawing-games/protocol'
import { useCallback, useState } from 'react'

import { ideasErrorMessage, setLike } from './api'
import { withLikeToggled } from './board'

type LikeState = Pick<Idea, 'likes' | 'likedByMe'>

export interface Likes {
  /** The idea with this browser's latest like on it. */
  readonly shown: <T extends Idea>(idea: T) => T
  readonly toggle: (idea: Idea) => void
  readonly error: string | null
}

/**
 * Likes for a page of ideas. A tap shows at once; the server's count replaces
 * it when the answer arrives, and a refused like is put back.
 */
export function useLikes(): Likes {
  const [changed, setChanged] = useState<Readonly<Record<string, LikeState>>>(
    {},
  )
  const [error, setError] = useState<string | null>(null)

  const shown = useCallback(
    <T extends Idea>(idea: T): T => {
      const state = changed[idea.id]
      return state ? { ...idea, ...state } : idea
    },
    [changed],
  )

  const toggle = useCallback(
    (idea: Idea) => {
      const before: LikeState = changed[idea.id] ?? idea
      const after = withLikeToggled(before, !before.likedByMe)
      const remember = (state: LikeState) =>
        setChanged((current) => ({
          ...current,
          [idea.id]: { likes: state.likes, likedByMe: state.likedByMe },
        }))
      remember(after)
      setError(null)
      setLike(idea.id, after.likedByMe).then(remember, (problem: unknown) => {
        remember(before)
        setError(ideasErrorMessage(problem))
      })
    },
    [changed],
  )

  return { shown, toggle, error }
}
