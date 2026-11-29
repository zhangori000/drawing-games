'use client'

import {
  IDEA_LIMITS,
  type Idea,
  type IdeaComment,
  type IdeaMerged,
  type IdeaStatusChange,
} from '@drawing-games/protocol'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'

import { ListBox, SectionLabel } from '@/app/words/_components/words-ui'
import { Button } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'
import { Modal } from '@/components/ui/modal'
import { useAccount } from '@/lib/account/account-provider'
import {
  IdeasApiError,
  deleteComment,
  deleteIdea,
  getComments,
  getIdea,
  ideasErrorMessage,
  postComment,
} from '@/lib/ideas/api'
import {
  ANONYMOUS_PLAYER,
  DEVELOPER_BADGE,
  TIMELINE_LABELS,
  TOPIC_LABELS,
  appendUnique,
  authorLabel,
  commentIsReady,
  ideaDate,
  latestNote,
  likesNote,
  withNewComment,
} from '@/lib/ideas/board'
import { useLikes } from '@/lib/ideas/use-likes'
import { plural } from '@/lib/plural'
import { randomId } from '@/lib/random-id'
import { useNow } from '@/lib/use-now'

import {
  ClampedText,
  FIELD,
  IdeasShell,
  LikeButton,
  LoadingRows,
  Notice,
  StatusBadge,
  TEXT_LINK,
} from '../_components/ideas-ui'

interface Shown {
  readonly idea: Idea
  readonly ownLikes: number
  readonly history: readonly IdeaStatusChange[]
  readonly merged: readonly IdeaMerged[]
  readonly comments: readonly IdeaComment[]
  readonly commentsTotal: number
  readonly nextOffset: number | null
}

type Load =
  | { readonly kind: 'loading' }
  | { readonly kind: 'missing' }
  | { readonly kind: 'failed'; readonly message: string }
  | { readonly kind: 'shown'; readonly shown: Shown }

const HOUR_MS = 60 * 60 * 1000
const BACK = { href: '/ideas', label: 'Idea board' }

export function IdeaDetailClient({ ideaId }: { readonly ideaId: string }) {
  const router = useRouter()
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    getIdea(ideaId).then(
      (found) => {
        if (!current) return
        if ('movedTo' in found) {
          router.replace(`/ideas/${found.movedTo}`)
          return
        }
        setLoad({
          kind: 'shown',
          shown: {
            idea: found.idea,
            ownLikes: found.ownLikes,
            history: found.history,
            merged: found.merged,
            comments: found.comments.comments,
            commentsTotal: found.comments.total,
            nextOffset: found.comments.nextOffset,
          },
        })
      },
      (error: unknown) => {
        if (!current) return
        setLoad(
          error instanceof IdeasApiError && error.status === 404
            ? { kind: 'missing' }
            : { kind: 'failed', message: ideasErrorMessage(error) },
        )
      },
    )
    return () => {
      current = false
    }
  }, [ideaId, attempt, router])

  if (load.kind === 'shown') {
    return (
      <IdeaView
        shown={load.shown}
        onChange={(change) =>
          setLoad((now) =>
            now.kind === 'shown'
              ? { kind: 'shown', shown: change(now.shown) }
              : now,
          )
        }
      />
    )
  }

  return (
    <IdeasShell back={BACK}>
      <div className="pt-3">
        {load.kind === 'loading' ? (
          <LoadingRows label="Loading the idea" />
        ) : load.kind === 'missing' ? (
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-bold tracking-[-0.03em]">
              This idea is gone
            </h1>
            <p className="text-sm leading-5 text-ink/70">
              It was taken down, or the link is wrong.{' '}
              <Link href="/ideas" className={TEXT_LINK}>
                See the idea board
              </Link>
              .
            </p>
          </div>
        ) : (
          <div className="grid gap-2">
            <Notice>{load.message}</Notice>
            <button
              type="button"
              onClick={() => {
                setLoad({ kind: 'loading' })
                setAttempt(attempt + 1)
              }}
              className={cx('min-h-11 justify-self-start text-sm', TEXT_LINK)}
            >
              Try again
            </button>
          </div>
        )}
      </div>
    </IdeasShell>
  )
}

function IdeaView({
  shown,
  onChange,
}: {
  readonly shown: Shown
  readonly onChange: (change: (shown: Shown) => Shown) => void
}) {
  const router = useRouter()
  const likes = useLikes()
  const now = useNow(HOUR_MS)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const idea = likes.shown(shown.idea)
  const ownLikes = Math.max(0, shown.ownLikes + (idea.likes - shown.idea.likes))
  const note = latestNote(shown.history)
  const mergedNote = likesNote(idea.likes, ownLikes, shown.merged.length)

  function removeIdea() {
    setDeleting(true)
    deleteIdea(idea.id).then(
      () => router.replace('/ideas'),
      (failure: unknown) => {
        setError(ideasErrorMessage(failure))
        setDeleting(false)
        setConfirmDelete(false)
      },
    )
  }

  function showMoreComments() {
    if (shown.nextOffset === null || loadingMore) return
    setLoadingMore(true)
    getComments(idea.id, shown.nextOffset)
      .then(
        (more) =>
          onChange((before) => ({
            ...before,
            comments: appendUnique(before.comments, more.comments),
            commentsTotal: more.total,
            nextOffset: more.nextOffset,
          })),
        (failure: unknown) => setError(ideasErrorMessage(failure)),
      )
      .finally(() => setLoadingMore(false))
  }

  function removeComment(comment: IdeaComment) {
    deleteComment(idea.id, comment.id).then(
      () =>
        onChange((before) => ({
          ...before,
          comments: before.comments.filter((kept) => kept.id !== comment.id),
          commentsTotal: Math.max(0, before.commentsTotal - 1),
        })),
      (failure: unknown) => setError(ideasErrorMessage(failure)),
    )
  }

  return (
    <IdeasShell back={BACK}>
      <article className="flex flex-col gap-5 pt-1">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink/70">
            <StatusBadge status={idea.status} />
            <span>{TOPIC_LABELS[idea.topic]}</span>
          </div>
          <h1 className="break-words text-[26px] font-bold leading-[1.15] tracking-[-0.03em]">
            {idea.title}
          </h1>
          <p className="text-[13px] text-ink/70">
            {idea.mine ? 'You' : authorLabel(idea.author)} · posted{' '}
            {ideaDate(idea.createdAt, now)}
          </p>
          {idea.details ? (
            <p className="whitespace-pre-line break-words text-[15px] leading-[1.5]">
              {idea.details}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
            <LikeButton
              liked={idea.likedByMe}
              onToggle={() => likes.toggle(idea)}
            >
              {idea.likedByMe ? 'Liked' : 'Like'} · {idea.likes}
            </LikeButton>
            {mergedNote ? (
              <span className="text-[13px] text-ink/70">{mergedNote}</span>
            ) : null}
          </div>
          {likes.error ? <Notice>{likes.error}</Notice> : null}
          {error ? <Notice>{error}</Notice> : null}
        </div>

        <section aria-labelledby="status-title">
          <SectionLabel>
            <span id="status-title">Status</span>
          </SectionLabel>
          <div className="rounded-[14px] border border-ink/[0.08] bg-surface px-3.5 py-3">
            <ol aria-label="Status history" className="flex flex-col">
              {shown.history.map((step, index) => {
                const last = index === shown.history.length - 1
                return (
                  <li
                    key={`${step.status}-${step.at}-${index}`}
                    className="flex items-stretch gap-3 text-[15px]"
                  >
                    <span
                      aria-hidden="true"
                      className="flex w-3 flex-col items-center"
                    >
                      <span
                        className={cx(
                          'mt-1.5 size-3 shrink-0 rounded-full',
                          last ? 'bg-ink' : 'bg-ink/30',
                        )}
                      />
                      {last ? null : (
                        <span className="w-0.5 flex-1 bg-ink/15" />
                      )}
                    </span>
                    <span
                      className={cx(
                        'flex-1 pb-2.5',
                        last ? 'font-semibold' : 'text-ink/70',
                      )}
                    >
                      {TIMELINE_LABELS[step.status]}
                    </span>
                    <span className="text-[13px] leading-6 text-ink/70">
                      {ideaDate(step.at, now)}
                    </span>
                  </li>
                )
              })}
            </ol>
            {note ? (
              <p className="whitespace-pre-line break-words border-t border-ink/[0.07] pt-2.5 text-sm leading-5">
                {note}
              </p>
            ) : null}
          </div>
        </section>

        {shown.merged.length > 0 ? (
          <section aria-labelledby="merged-title">
            <SectionLabel>
              <span id="merged-title">Merged into this idea</span>
            </SectionLabel>
            <p className="mb-2 text-sm leading-5 text-ink/70">
              We merged these because they ask for the same thing. Their likes
              count toward the total.
            </p>
            <ListBox>
              <ul
                aria-label="Merged ideas"
                className="[&>*+*]:border-t [&>*+*]:border-ink/[0.07]"
              >
                {shown.merged.map((other) => (
                  <li
                    key={other.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="break-words text-[15px] font-semibold leading-[1.3]">
                        {other.title}
                      </span>
                      <span className="text-[13px] text-ink/70">
                        {authorLabel(other.author)} ·{' '}
                        {ideaDate(other.createdAt, now)}
                      </span>
                    </span>
                    <span className="shrink-0 text-[13px] text-ink/70">
                      {plural(other.likes, 'like')}
                    </span>
                  </li>
                ))}
              </ul>
            </ListBox>
          </section>
        ) : null}

        <section id="comments" aria-labelledby="comments-title">
          <SectionLabel>
            <span id="comments-title">Comments · {shown.commentsTotal}</span>
          </SectionLabel>
          {shown.comments.length > 0 ? (
            <ListBox className="mb-3">
              <ul
                aria-label="Comments"
                className="[&>*+*]:border-t [&>*+*]:border-ink/[0.07]"
              >
                {shown.comments.map((comment) => (
                  <li
                    key={comment.id}
                    className="flex flex-col gap-1 px-3.5 py-2.5"
                  >
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink/70">
                      <span className="font-semibold text-ink">
                        {comment.developer
                          ? 'The developer'
                          : comment.mine
                            ? 'You'
                            : authorLabel(comment.author)}
                      </span>
                      {comment.developer ? (
                        <span className="inline-flex h-[22px] items-center rounded-full bg-note px-2 text-[11px] font-bold text-ink">
                          {DEVELOPER_BADGE}
                        </span>
                      ) : null}
                      <span>{ideaDate(comment.createdAt, now)}</span>
                      {comment.mine ? (
                        <button
                          type="button"
                          onClick={() => removeComment(comment)}
                          className={cx(
                            '-my-2.5 ml-auto min-h-11 rounded-lg',
                            TEXT_LINK,
                          )}
                        >
                          Delete
                        </button>
                      ) : null}
                    </span>
                    <ClampedText
                      text={comment.text}
                      className="text-sm leading-5"
                    />
                  </li>
                ))}
              </ul>
              {shown.nextOffset !== null ? (
                <button
                  type="button"
                  onClick={showMoreComments}
                  disabled={loadingMore}
                  className="min-h-12 w-full text-sm font-semibold text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35 disabled:opacity-50"
                >
                  {loadingMore
                    ? 'Loading…'
                    : `Show more (${shown.commentsTotal - shown.comments.length} left)`}
                </button>
              ) : null}
            </ListBox>
          ) : null}

          <CommentForm
            ideaId={idea.id}
            onPosted={(comment) =>
              onChange((before) => ({
                ...before,
                comments: withNewComment(before.comments, comment),
                commentsTotal: before.commentsTotal + 1,
              }))
            }
          />
        </section>

        {idea.mine ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className={cx('min-h-11 self-start rounded-lg text-sm', TEXT_LINK)}
          >
            Delete my idea
          </button>
        ) : null}
      </article>

      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this idea?"
        description="Its likes and comments go with it. This can’t be undone."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              Keep it
            </Button>
            <Button variant="dark" loading={deleting} onClick={removeIdea}>
              Delete
            </Button>
          </>
        }
      />
    </IdeasShell>
  )
}

function CommentForm({
  ideaId,
  onPosted,
}: {
  readonly ideaId: string
  readonly onPosted: (comment: IdeaComment) => void
}) {
  const account = useAccount()
  const [text, setText] = useState('')
  const [showName, setShowName] = useState(false)
  const [posting, setPosting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const commentId = useRef<string | null>(null)

  const name =
    account.status === 'signed-in'
      ? (account.profile?.displayName ?? account.username)
      : null
  const named = showName && name !== null

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!commentIsReady(text) || posting) return
    commentId.current ??= randomId(16)
    setPosting(true)
    setError(null)
    postComment(
      ideaId,
      { id: commentId.current, text, showName: named },
      account.token,
    ).then(
      (comment) => {
        commentId.current = null
        setText('')
        setPosting(false)
        onPosted(comment)
      },
      (failure: unknown) => {
        setError(ideasErrorMessage(failure))
        setPosting(false)
      },
    )
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <label htmlFor="comment-text" className="text-sm font-semibold">
        Add a comment
      </label>
      <textarea
        id="comment-text"
        value={text}
        maxLength={IDEA_LIMITS.maxCommentLength}
        onChange={(event) => setText(event.target.value)}
        placeholder="Be kind. Anyone can read this."
        rows={3}
        className={FIELD}
      />
      {error ? <Notice>{error}</Notice> : null}
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 flex-col text-[13px] text-ink/70">
          <span className="truncate">
            Posting as {named ? name : ANONYMOUS_PLAYER}
          </span>
          {name === null ? (
            <Link
              href={`/account?next=${encodeURIComponent(`/ideas/${ideaId}`)}`}
              className={cx('-my-2.5 min-h-11 content-center', TEXT_LINK)}
            >
              Sign in to show your username
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setShowName(!named)}
              className={cx('-my-2.5 min-h-11 self-start text-left', TEXT_LINK)}
            >
              {named ? 'Post anonymously instead' : 'Show my username instead'}
            </button>
          )}
        </span>
        <Button
          type="submit"
          loading={posting}
          disabled={!commentIsReady(text)}
        >
          Post
        </Button>
      </div>
    </form>
  )
}
