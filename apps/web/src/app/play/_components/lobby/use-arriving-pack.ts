'use client'

import {
  frenzyPool,
  frenzyWordsNeeded,
  roundModesOf,
  type RoomSettings,
} from '@drawing-games/game-core'
import { useEffect, useRef, useState } from 'react'

import {
  CommunityError,
  countCommunityPlay,
  getCommunityPack,
} from '@/lib/community/api'
import { plural } from '@/lib/plural'

import { CUSTOM_WORD_LIMITS } from '../../_lib/custom-words'
import { minimumCustomWordsForOnly } from '../../_lib/settings-options'
import type { SettingsDraft } from '../../_lib/use-settings-draft'
import { addPackToList } from '../../_lib/word-pack-toggle'
import { asRoomPack, packIdFromSearch } from './public-packs'

/**
 * A host who tapped "Play in a room" on a shared pack lands here with
 * `?pack=…`. This puts that pack's words into the room once, and, when the
 * room had no words of its own and the pack is big enough, plays only them.
 * Returns a sentence saying what happened, or null.
 */
export function useArrivingPack(
  draft: SettingsDraft,
  isHost: boolean,
): string | null {
  const [note, setNote] = useState<string | null>(null)
  const handled = useRef(false)
  const draftRef = useRef(draft)
  useEffect(() => {
    draftRef.current = draft
  }, [draft])

  useEffect(() => {
    if (!isHost) return
    const timer = window.setTimeout(() => {
      if (handled.current) return
      handled.current = true
      const packId = packIdFromSearch(window.location.search)
      if (packId === null) return
      const url = new URL(window.location.href)
      url.searchParams.delete('pack')
      window.history.replaceState(window.history.state, '', url)
      void (async () => {
        try {
          const pack = asRoomPack(await getCommunityPack(packId))
          const current = draftRef.current
          const before = current.settings.customWords
          const result = addPackToList(before, pack)
          const onlyThese =
            before.length === 0 &&
            result.words.length >=
              minimumCustomWordsForOnly(current.settings.wordChoiceCount)
          const next: RoomSettings = {
            ...current.settings,
            customWords: [...result.words],
            ...(onlyThese ? { customWordsMode: 'only' as const } : {}),
          }
          // Frenzy needs a large pool of words, and a short pack played on
          // its own cannot fill it. Mix then plays Normal rounds by itself;
          // a room set to Frenzy alone would refuse to start, so it moves
          // to Normal.
          const modes = roundModesOf(next)
          const normalOnly =
            onlyThese &&
            modes.includes('frenzy') &&
            frenzyPool(next).length < frenzyWordsNeeded(next)
          const frenzyAlone = normalOnly && modes.length === 1
          current.update({
            customWords: result.words,
            ...(onlyThese ? { customWordsMode: 'only' as const } : {}),
            ...(frenzyAlone ? { roundModes: ['normal'] as const } : {}),
          })
          void current.flush()
          void countCommunityPlay(packId)
          setNote(
            [
              `Added ${plural(result.added, 'word')} from “${pack.name}”.`,
              result.notAdded > 0
                ? `${plural(result.notAdded, 'word')} did not fit: a room holds ${CUSTOM_WORD_LIMITS.maxCount} custom words.`
                : null,
              normalOnly
                ? 'This room plays only these words, in Normal rounds: Frenzy needs more words than this pack has.'
                : onlyThese
                  ? 'This room plays only these words.'
                  : 'They are mixed in with the other words.',
            ]
              .filter(Boolean)
              .join(' '),
          )
        } catch (caught) {
          setNote(
            caught instanceof CommunityError
              ? caught.message
              : 'Could not add that word pack. You can add it in settings.',
          )
        }
      })()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [isHost])

  return note
}
