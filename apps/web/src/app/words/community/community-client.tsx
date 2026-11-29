'use client'

import {
  COMMUNITY_SORTS,
  COMMUNITY_TOPICS,
  type CommunityPackSummary,
  type CommunitySort,
  type CommunityTopic,
} from '@drawing-games/protocol'
import Link from 'next/link'
import { useEffect, useId, useState } from 'react'

import {
  CommunityError,
  listCommunityPacks,
  type CommunitySearch,
} from '@/lib/community/api'
import {
  SORT_LABELS,
  TOPIC_COLORS,
  TOPIC_LABELS,
  makerLabel,
  sortNote,
} from '@/lib/community/topics'
import { useNow } from '@/lib/use-now'

import {
  ListBox,
  SearchIcon,
  WordsShell,
  plural,
} from '../_components/words-ui'
import { HeartIcon, PickChip, TopicTag } from './_components/community-ui'

const SEARCH_DELAY_MS = 250

interface Results {
  readonly key: string
  readonly packs: readonly CommunityPackSummary[]
  readonly total: number
  readonly nextOffset: number | null
}

type Load =
  | { readonly state: 'loading' }
  | { readonly state: 'error'; readonly message: string }
  | { readonly state: 'ready' }

export function CommunityClient() {
  const searchId = useId()
  const sortId = useId()
  const [typed, setTyped] = useState('')
  const [query, setQuery] = useState('')
  const [topics, setTopics] = useState<readonly CommunityTopic[]>([])
  const [withDefinitions, setWithDefinitions] = useState(false)
  const [kidFriendly, setKidFriendly] = useState(false)
  const [sort, setSort] = useState<CommunitySort>('played')
  const [results, setResults] = useState<Results | null>(null)
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [loadingMore, setLoadingMore] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const nowMs = useNow(60_000)

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(typed), SEARCH_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [typed])

  const key = JSON.stringify([
    query,
    topics,
    withDefinitions,
    kidFriendly,
    sort,
  ])

  useEffect(() => {
    const controller = new AbortController()
    const search: CommunitySearch = {
      query,
      topics,
      sort,
      withDefinitions,
      kidFriendly,
      offset: 0,
    }
    listCommunityPacks(search, controller.signal)
      .then((list) => {
        setResults({ key, ...list })
        setLoad({ state: 'ready' })
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return
        setLoad({
          state: 'error',
          message:
            caught instanceof CommunityError
              ? caught.message
              : 'Could not load community word packs.',
        })
      })
    return () => controller.abort()
    // `key` stands for every search input above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt])

  const showMore = async () => {
    if (results === null || results.nextOffset === null || loadingMore) return
    setLoadingMore(true)
    try {
      const list = await listCommunityPacks({
        query,
        topics,
        sort,
        withDefinitions,
        kidFriendly,
        offset: results.nextOffset,
      })
      setResults((current) =>
        current === null || current.key !== key
          ? current
          : {
              key,
              total: list.total,
              nextOffset: list.nextOffset,
              packs: [
                ...current.packs,
                ...list.packs.filter(
                  (pack) => !current.packs.some((had) => had.id === pack.id),
                ),
              ],
            },
      )
    } catch {
      // The button stays, so the player can simply try again.
    } finally {
      setLoadingMore(false)
    }
  }

  const toggleTopic = (topic: CommunityTopic) =>
    setTopics((current) =>
      current.includes(topic)
        ? current.filter((entry) => entry !== topic)
        : [...current, topic],
    )

  const stale = results !== null && results.key !== key
  const filtered =
    query.trim() !== '' || topics.length > 0 || withDefinitions || kidFriendly

  return (
    <WordsShell back={{ href: '/words', label: 'My words' }}>
      <h1 className="mt-1 text-[32px] font-bold tracking-[-0.03em]">
        Community word packs
      </h1>
      <p className="mt-1 text-sm leading-6 text-ink/70">
        Word packs other players shared. Play one as it is, or save a copy and
        change it.
      </p>

      <div className="mt-4">
        <label htmlFor={searchId} className="sr-only">
          Search community word packs
        </label>
        <div className="flex h-11 items-center gap-2 rounded-xl bg-ink/[0.06] px-3">
          <SearchIcon className="size-[18px] text-ink/70" />
          <input
            id={searchId}
            type="search"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder="Search community word packs"
            maxLength={60}
            className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-ink/45"
          />
        </div>
      </div>

      <div
        role="group"
        aria-label="Topics"
        className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]"
      >
        {COMMUNITY_TOPICS.map((topic) => (
          <PickChip
            key={topic}
            picked={topics.includes(topic)}
            onPick={() => toggleTopic(topic)}
            color={TOPIC_COLORS[topic]}
          >
            {TOPIC_LABELS[topic]}
          </PickChip>
        ))}
      </div>
      <div
        role="group"
        aria-label="More filters"
        className="mt-2 flex flex-wrap gap-2"
      >
        <PickChip
          picked={withDefinitions}
          onPick={() => setWithDefinitions((value) => !value)}
        >
          With definitions
        </PickChip>
        <PickChip
          picked={kidFriendly}
          onPick={() => setKidFriendly((value) => !value)}
        >
          Kid-friendly
        </PickChip>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <p aria-live="polite" className="text-[13px] text-ink/70">
          {results === null
            ? ' '
            : `${plural(results.total, 'word pack')}${stale ? ' · searching…' : ''}`}
        </p>
        <div className="flex items-center gap-2">
          <label htmlFor={sortId} className="text-sm font-semibold text-ink/70">
            Sort
          </label>
          <select
            id={sortId}
            value={sort}
            onChange={(event) => setSort(event.target.value as CommunitySort)}
            className="h-11 rounded-lg border border-ink/15 bg-surface px-2 text-[15px] outline-none focus:ring-4 focus:ring-accent/25"
          >
            {COMMUNITY_SORTS.map((value) => (
              <option key={value} value={value}>
                {SORT_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {load.state === 'error' ? (
        <div
          role="alert"
          className="mt-3 rounded-[14px] border border-ink/10 bg-bad-soft px-4 py-3 text-sm leading-6 text-bad-ink"
        >
          {load.message}{' '}
          <button
            type="button"
            onClick={() => {
              setLoad({ state: 'loading' })
              setAttempt((value) => value + 1)
            }}
            className="font-bold underline underline-offset-2"
          >
            Try again
          </button>
        </div>
      ) : results === null ? (
        <p className="mt-6 text-sm text-ink/70">Loading word packs…</p>
      ) : results.packs.length === 0 ? (
        <div className="mt-3 rounded-[14px] border border-dashed border-ink/15 bg-surface px-4 py-6 text-center">
          <p className="text-[15px] font-semibold">
            {filtered
              ? 'No word packs match that yet'
              : 'No one has shared a word pack yet'}
          </p>
          <p className="mx-auto mt-1 max-w-xs text-sm leading-6 text-ink/70">
            {filtered ? 'Try a shorter search, or share ' : 'Share '}
            <Link
              href="/words"
              className="font-semibold text-accent underline underline-offset-2"
            >
              one of your own from My words
            </Link>
            .
          </p>
        </div>
      ) : (
        <ListBox className="mt-3">
          {results.packs.map((pack) => (
            <PackRow key={pack.id} pack={pack} sort={sort} nowMs={nowMs} />
          ))}
          {results.nextOffset !== null ? (
            <button
              type="button"
              onClick={showMore}
              disabled={loadingMore}
              className="flex min-h-12 w-full items-center justify-center px-3.5 text-[15px] font-semibold text-accent hover:bg-ink/[0.02] disabled:opacity-60"
            >
              {loadingMore
                ? 'Loading…'
                : `Show more (${results.total - results.packs.length} left)`}
            </button>
          ) : null}
        </ListBox>
      )}
    </WordsShell>
  )
}

function PackRow({
  pack,
  sort,
  nowMs,
}: {
  readonly pack: CommunityPackSummary
  readonly sort: CommunitySort
  readonly nowMs: number
}) {
  const note = sortNote(pack, sort, nowMs)
  return (
    <Link
      href={`/words/community/${pack.id}`}
      className="block px-3.5 py-3 hover:bg-ink/[0.02]"
    >
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-base font-semibold [overflow-wrap:anywhere]">
          {pack.title}
        </span>
        {pack.topics.map((topic) => (
          <TopicTag key={topic} topic={topic} />
        ))}
      </span>
      {pack.description ? (
        <span className="mt-0.5 line-clamp-2 block text-sm leading-5 text-ink/75">
          {pack.description}
        </span>
      ) : null}
      <span className="mt-1 flex flex-wrap items-center gap-x-2 text-[13px] text-ink/70">
        <span>{makerLabel(pack.maker)}</span>
        {note ? <span>· {note}</span> : null}
      </span>
      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-ink/70">
        <span>{plural(pack.wordCount, 'word')}</span>
        <span>· {plural(pack.plays, 'play')}</span>
        <span className="inline-flex items-center gap-1">
          · <HeartIcon className="size-3.5" />
          {pack.likes}
          <span className="sr-only"> likes</span>
        </span>
      </span>
    </Link>
  )
}
