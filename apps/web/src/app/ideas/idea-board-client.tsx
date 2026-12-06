'use client'

import { IDEA_TOPICS, type Idea, type IdeaTopic } from '@drawing-games/protocol'
import Link from 'next/link'
import { useEffect, useState } from 'react'

import {
  ListBox,
  PlusIcon,
  SectionLabel,
} from '@/app/words/_components/words-ui'
import { buttonClassName } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'
import { ideasErrorMessage, listIdeas } from '@/lib/ideas/api'
import {
  BOARD_VIEWS,
  TOPIC_LABELS,
  appendUnique,
  authorLabel,
  boardView,
  type BoardViewId,
} from '@/lib/ideas/board'
import { useLikes, type Likes } from '@/lib/ideas/use-likes'
import { plural } from '@/lib/plural'

import {
  ClampedText,
  CommentIcon,
  FOCUS_RING,
  IdeasShell,
  LikeCount,
  LoadingRows,
  Notice,
  Pill,
  StatusBadge,
  TEXT_LINK,
  TopicChip,
} from './_components/ideas-ui'

interface LoadedList {
  readonly key: string
  readonly ideas: readonly Idea[]
  readonly total: number
  readonly nextOffset: number | null
}

interface LoadProblem {
  readonly key: string
  readonly message: string
}

export function IdeaBoardClient({
  startingTopics = [],
}: {
  readonly startingTopics?: readonly IdeaTopic[]
}) {
  const [viewId, setViewId] = useState<BoardViewId>('top')
  const [topics, setTopics] = useState<readonly IdeaTopic[]>(startingTopics)
  const [loaded, setLoaded] = useState<LoadedList | null>(null)
  const [problem, setProblem] = useState<LoadProblem | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [loadingMore, setLoadingMore] = useState(false)
  const likes = useLikes()

  const view = boardView(viewId)
  const key = `${viewId}|${topics.join(',')}|${attempt}`

  useEffect(() => {
    let current = true
    const { sort, statuses } = boardView(viewId)
    listIdeas({ sort, statuses, topics }).then(
      (list) => {
        if (current) setLoaded({ key, ...list })
      },
      (error: unknown) => {
        if (current) setProblem({ key, message: ideasErrorMessage(error) })
      },
    )
    return () => {
      current = false
    }
  }, [key, viewId, topics])

  const list = loaded?.key === key ? loaded : null
  const failure = problem?.key === key ? problem.message : null

  function toggleTopic(topic: IdeaTopic) {
    setTopics(
      topics.includes(topic)
        ? topics.filter((picked) => picked !== topic)
        : IDEA_TOPICS.filter(
            (known) => known === topic || topics.includes(known),
          ),
    )
  }

  function showMore() {
    if (list === null || list.nextOffset === null || loadingMore) return
    setLoadingMore(true)
    listIdeas({
      sort: view.sort,
      statuses: view.statuses,
      topics,
      offset: list.nextOffset,
    })
      .then(
        (more) =>
          setLoaded((shown) =>
            shown?.key === key
              ? {
                  key,
                  ideas: appendUnique(shown.ideas, more.ideas),
                  total: more.total,
                  nextOffset: more.nextOffset,
                }
              : shown,
          ),
        (error: unknown) =>
          setProblem({ key, message: ideasErrorMessage(error) }),
      )
      .finally(() => setLoadingMore(false))
  }

  return (
    <IdeasShell
      back={{ href: '/', label: 'Home' }}
      action={
        <Link href="/ideas/new" className={buttonClassName('primary', 'md')}>
          <PlusIcon className="size-[18px]" />
          Post an idea
        </Link>
      }
    >
      <div className="pb-2.5 pt-1">
        <h1 className="text-[32px] font-bold leading-tight tracking-[-0.03em]">
          Idea board
        </h1>
        <p className="mt-1 text-sm leading-[1.45] text-ink/70">
          Ideas from players. Like the ones you want too.
        </p>
      </div>

      <div className="flex flex-col gap-0.5">
        <div
          role="group"
          aria-label="Sort ideas"
          className="flex flex-wrap gap-1.5"
        >
          {BOARD_VIEWS.map((option) => (
            <Pill
              key={option.id}
              selected={option.id === viewId}
              onClick={() => setViewId(option.id)}
            >
              {option.label}
            </Pill>
          ))}
        </div>
        <div
          role="group"
          aria-label="Filter by topic"
          className="flex flex-wrap gap-1.5"
        >
          {IDEA_TOPICS.map((topic) => (
            <TopicChip
              key={topic}
              selected={topics.includes(topic)}
              onClick={() => toggleTopic(topic)}
            >
              {TOPIC_LABELS[topic]}
            </TopicChip>
          ))}
        </div>
      </div>

      <div className="mt-3">
        <SectionLabel
          aside={list === null ? undefined : plural(list.total, 'idea')}
        >
          {view.heading}
        </SectionLabel>
      </div>

      {likes.error ? (
        <div className="mb-2">
          <Notice>{likes.error}</Notice>
        </div>
      ) : null}

      {failure !== null && list === null ? (
        <div className="grid gap-2">
          <Notice>{failure}</Notice>
          <button
            type="button"
            onClick={() => setAttempt(attempt + 1)}
            className={cx('min-h-11 self-start rounded-lg text-sm', TEXT_LINK)}
          >
            Try again
          </button>
        </div>
      ) : list === null ? (
        <LoadingRows label="Loading ideas" />
      ) : (
        <ListBox>
          {list.ideas.length === 0 ? (
            <div className="flex flex-col gap-1 px-3.5 py-[18px]">
              <span className="text-[15px] font-semibold">
                No ideas here yet
              </span>
              <span className="text-sm leading-[1.45] text-ink/70">
                Try another topic, or{' '}
                <Link href="/ideas/new" className={TEXT_LINK}>
                  post the first one
                </Link>
                .
              </span>
            </div>
          ) : (
            <ol
              aria-label="Ideas"
              className="[&>*+*]:border-t [&>*+*]:border-ink/[0.07]"
            >
              {list.ideas.map((idea) => (
                <IdeaRow key={idea.id} idea={likes.shown(idea)} likes={likes} />
              ))}
            </ol>
          )}
          {list.nextOffset !== null ? (
            <button
              type="button"
              onClick={showMore}
              disabled={loadingMore}
              className={cx(
                'min-h-12 w-full text-sm font-semibold text-ink disabled:opacity-50',
                FOCUS_RING,
              )}
            >
              {loadingMore
                ? 'Loading…'
                : `Show more (${list.total - list.ideas.length} left)`}
            </button>
          ) : null}
        </ListBox>
      )}
      {failure !== null && list !== null ? (
        <div className="mt-2">
          <Notice>{failure}</Notice>
        </div>
      ) : null}
    </IdeasShell>
  )
}

function IdeaRow({
  idea,
  likes,
}: {
  readonly idea: Idea
  readonly likes: Likes
}) {
  return (
    <li className="flex items-start gap-3 py-3 pl-3 pr-3.5">
      <LikeCount idea={idea} onToggle={() => likes.toggle(idea)} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Link
          href={`/ideas/${idea.id}`}
          className={cx(
            'break-words rounded text-base font-semibold leading-[1.3] text-ink',
            FOCUS_RING,
          )}
        >
          {idea.title}
        </Link>
        {idea.details ? (
          <ClampedText
            text={idea.details}
            className="text-sm leading-5 text-ink/70"
          />
        ) : null}
        <div className="flex min-h-7 flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-ink/70">
          <StatusBadge status={idea.status} />
          <span>{idea.mine ? 'You' : authorLabel(idea.author)}</span>
          <span className="inline-flex items-center gap-1">
            <CommentIcon className="size-3.5" />
            {idea.comments}
            <span className="sr-only">
              {idea.comments === 1 ? 'comment' : 'comments'}
            </span>
          </span>
        </div>
      </div>
    </li>
  )
}
