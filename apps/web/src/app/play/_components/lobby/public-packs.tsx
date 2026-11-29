'use client'

import type {
  CommunityPack,
  CommunityPackSummary,
} from '@drawing-games/protocol'
import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'

import { cx } from '@/components/ui/cx'
import {
  CommunityError,
  countCommunityPlay,
  getCommunityPack,
  listCommunityPacks,
} from '@/lib/community/api'
import { makerLabel } from '@/lib/community/topics'
import { plural } from '@/lib/plural'
import type { WordPack } from '@/lib/word-packs'

import { CUSTOM_WORD_LIMITS } from '../../_lib/custom-words'
import type { SettingsDraft } from '../../_lib/use-settings-draft'
import {
  addPackToList,
  customWordKeys,
  packInList,
  removePackFromList,
} from '../../_lib/word-pack-toggle'

const SEARCH_DELAY_MS = 250
const RESULTS_SHOWN = 5

/** A shared pack in the shape the room's word list already knows how to add. */
export function asRoomPack(pack: CommunityPack): WordPack {
  return {
    id: `community:${pack.id}`,
    name: pack.title,
    folderId: null,
    createdAt: pack.createdAt,
    updatedAt: pack.updatedAt,
    words: pack.words.map((word) => ({
      term: word.term,
      definition: word.definition,
      difficulty: null,
    })),
  }
}

/** The pack id in `?pack=…`, set when a player taps "Play in a room" on a shared pack. */
export function packIdFromSearch(search: string): string | null {
  const id = new URLSearchParams(search).get('pack') ?? ''
  return /^[A-Za-z0-9_-]{8,32}$/.test(id) ? id : null
}

/**
 * Packs other players shared: the host searches them and puts one into this
 * room's words with one tap.
 */
export function PublicPacks({
  draft,
  editable,
}: {
  readonly draft: SettingsDraft
  readonly editable: boolean
}) {
  const searchId = useId()
  const saved = draft.settings.customWords
  const [typed, setTyped] = useState('')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<
    readonly CommunityPackSummary[] | null
  >(null)
  const [failed, setFailed] = useState(false)
  const [loaded, setLoaded] = useState<ReadonlyMap<string, WordPack>>(new Map())
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const savedRef = useRef(saved)
  useEffect(() => {
    savedRef.current = saved
  }, [saved])

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(typed), SEARCH_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [typed])

  useEffect(() => {
    if (!editable) return
    const controller = new AbortController()
    listCommunityPacks(
      {
        query,
        topics: [],
        sort: 'played',
        withDefinitions: false,
        kidFriendly: false,
        offset: 0,
      },
      controller.signal,
    )
      .then((list) => {
        setResults(list.packs.slice(0, RESULTS_SHOWN))
        setFailed(false)
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [query, editable])

  const add = async (packId: string) => {
    if (busy !== null) return
    setBusy(packId)
    setNote(null)
    try {
      const pack = asRoomPack(await getCommunityPack(packId))
      const result = addPackToList(savedRef.current, pack)
      draft.update({ customWords: result.words })
      void draft.flush()
      void countCommunityPlay(packId)
      setLoaded((current) => new Map(current).set(packId, pack))
      setNote(
        [
          `Added ${plural(result.added, 'word')} from “${pack.name}”.`,
          result.notAdded > 0
            ? `${plural(result.notAdded, 'word')} did not fit: a room holds ${CUSTOM_WORD_LIMITS.maxCount} custom words.`
            : null,
          result.shortened
            ? 'Some definitions were shortened so the list fits.'
            : null,
        ]
          .filter(Boolean)
          .join(' '),
      )
    } catch (caught) {
      setNote(
        caught instanceof CommunityError
          ? caught.message
          : 'Could not add that pack.',
      )
    } finally {
      setBusy(null)
    }
  }

  const remove = (packId: string) => {
    const pack = loaded.get(packId)
    if (pack === undefined) return
    draft.update({ customWords: removePackFromList(saved, pack, []) })
    void draft.flush()
    setNote(`Took out “${pack.name}”.`)
  }

  if (!editable) {
    return (
      <p className="text-sm leading-6 text-ink/60">
        The host can add word packs other players shared.
      </p>
    )
  }

  const keys = customWordKeys(saved)

  return (
    <div className="grid gap-2" data-testid="public-pack-search">
      <label htmlFor={searchId} className="sr-only">
        Search community word packs
      </label>
      <input
        id={searchId}
        type="search"
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        placeholder="Search, like “kitchen” or “cell parts”"
        maxLength={60}
        autoComplete="off"
        className="min-h-12 rounded-xl border border-ink/15 bg-surface px-3 text-base outline-none placeholder:text-ink/35 focus:ring-4 focus:ring-accent/25"
      />
      {failed ? (
        <p role="alert" className="text-sm leading-6 text-bad-ink">
          Could not reach community word packs. Check your connection.
        </p>
      ) : results === null ? (
        <p className="text-sm text-ink/60">Loading…</p>
      ) : results.length === 0 ? (
        <p className="text-sm leading-6 text-ink/60">
          {query.trim() === ''
            ? 'No one has shared a word pack yet.'
            : 'No shared pack matches that.'}
        </p>
      ) : (
        <ul className="grid gap-1">
          {results.map((pack) => {
            const mine = loaded.get(pack.id)
            const on =
              mine !== undefined && packInList(mine, keys).state !== 'off'
            return (
              <li
                key={pack.id}
                className="flex min-h-14 items-center gap-2 rounded-lg px-1"
              >
                <span className="grid min-w-0 flex-1">
                  <span className="truncate text-[15px] font-semibold">
                    {pack.title}
                  </span>
                  <span className="truncate text-[13px] text-ink/60">
                    {plural(pack.wordCount, 'word')} ·{' '}
                    {plural(pack.plays, 'play')} · {makerLabel(pack.maker)}
                  </span>
                </span>
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={
                    on ? `Take out ${pack.title}` : `Add ${pack.title}`
                  }
                  disabled={busy !== null}
                  onClick={() => (on ? remove(pack.id) : void add(pack.id))}
                  className={cx(
                    'inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full border px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35 disabled:opacity-50',
                    on
                      ? 'border-ink bg-ink text-paper'
                      : 'border-ink/15 bg-surface text-ink hover:bg-ink/[0.03]',
                  )}
                >
                  {busy === pack.id ? (
                    'Adding…'
                  ) : on ? (
                    <>
                      <span aria-hidden="true">✓</span> Added
                    </>
                  ) : (
                    'Add'
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <p aria-live="polite" className="text-xs leading-5 text-ink/60">
        {note}
      </p>
      <Link
        href="/words/community"
        target="_blank"
        rel="noopener"
        className="inline-flex min-h-11 items-center justify-self-start text-sm font-semibold text-accent underline-offset-2 hover:underline"
      >
        Browse all community word packs
        <span className="sr-only"> (opens in a new tab)</span>
      </Link>
    </div>
  )
}
