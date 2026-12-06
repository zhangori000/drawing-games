'use client'

import {
  IDEA_LIMITS,
  IDEA_STATUSES,
  type Idea,
  type IdeaComment,
  type IdeaStatus,
  type IdeaSuggestion,
  type IdeaSuggestionList,
} from '@drawing-games/protocol'
import { useCallback, useEffect, useState, type FormEvent } from 'react'

import { AdminKeyTooShort } from '@/app/admin/_components/admin-key-too-short'
import { AdminLinks } from '@/app/admin/_components/admin-links'
import {
  ClampedText,
  FIELD,
  IdeasShell,
  LoadingRows,
  Notice,
  Pill,
  StatusBadge,
  TEXT_LINK,
} from '@/app/ideas/_components/ideas-ui'
import { ListBox, SectionLabel } from '@/app/words/_components/words-ui'
import { Button } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'
import {
  forgetAdminKey,
  isAdminKeyTooShort,
  saveAdminKey,
  savedAdminKeyProblem,
  type AdminKeyProblem,
} from '@/lib/admin-key'
import {
  IdeasApiError,
  getComments,
  getIdea,
  getSuggestions,
  ideasErrorMessage,
  listIdeas,
  mergeIdeas,
  postComment,
  setApart,
  setCommentHidden,
  setIdeaHidden,
  setIdeaStatus,
  unmergeIdea,
} from '@/lib/ideas/api'
import {
  STATUS_LABELS,
  STRENGTH_LABELS,
  appendUnique,
  authorLabel,
  commentIsReady,
  withNewComment,
} from '@/lib/ideas/board'
import { plural } from '@/lib/plural'
import { randomId } from '@/lib/random-id'

type Gate =
  | { readonly kind: 'checking' }
  | { readonly kind: 'locked'; readonly problem: AdminKeyProblem | null }
  | { readonly kind: 'failed'; readonly message: string }
  | { readonly kind: 'open'; readonly suggestions: IdeaSuggestionList }

type Tab = 'merge' | 'ideas'

const BACK = { href: '/ideas', label: 'Idea board' }

export function IdeasAdminClient() {
  const [gate, setGate] = useState<Gate>({ kind: 'checking' })
  const [attempt, setAttempt] = useState(0)
  const [tab, setTab] = useState<Tab>('merge')

  useEffect(() => {
    let current = true
    getSuggestions(0).then(
      (suggestions) => {
        if (current) setGate({ kind: 'open', suggestions })
      },
      (error: unknown) => {
        if (!current) return
        setGate(
          error instanceof IdeasApiError && error.status === 404
            ? { kind: 'locked', problem: savedAdminKeyProblem() }
            : { kind: 'failed', message: ideasErrorMessage(error) },
        )
      },
    )
    return () => {
      current = false
    }
  }, [attempt])

  const retry = () => {
    setGate({ kind: 'checking' })
    setAttempt(attempt + 1)
  }

  const forget = () => {
    forgetAdminKey()
    setGate({ kind: 'locked', problem: null })
  }

  const keyAccepted = gate.kind === 'open' || gate.kind === 'failed'

  return (
    <IdeasShell
      back={BACK}
      action={
        <span className="flex items-center gap-3 text-[13px] font-semibold text-ink/70">
          <span className={keyAccepted ? 'hidden sm:inline' : undefined}>
            Only you see this
          </span>
          {keyAccepted ? (
            <button
              type="button"
              onClick={forget}
              className={cx('min-h-11 rounded-lg px-1', TEXT_LINK)}
            >
              Forget key
            </button>
          ) : null}
        </span>
      }
    >
      <AdminLinks current="ideas" />
      {gate.kind === 'checking' ? (
        <div className="pt-3">
          <LoadingRows label="Loading the developer tools" />
        </div>
      ) : gate.kind === 'locked' ? (
        <KeyForm problem={gate.problem} onSaved={retry} />
      ) : gate.kind === 'failed' ? (
        <div className="grid gap-2 pt-3">
          <Notice>{gate.message}</Notice>
          <button
            type="button"
            onClick={retry}
            className={cx('min-h-11 justify-self-start text-sm', TEXT_LINK)}
          >
            Try again
          </button>
        </div>
      ) : (
        <>
          <div
            role="group"
            aria-label="Developer tools"
            className="flex flex-wrap gap-1.5 pt-1"
          >
            <Pill selected={tab === 'merge'} onClick={() => setTab('merge')}>
              Merge suggestions
            </Pill>
            <Pill selected={tab === 'ideas'} onClick={() => setTab('ideas')}>
              Ideas
            </Pill>
          </div>
          {tab === 'merge' ? (
            <MergeQueue first={gate.suggestions} />
          ) : (
            <IdeaManager />
          )}
        </>
      )}
    </IdeasShell>
  )
}

function KeyForm({
  problem,
  onSaved,
}: {
  readonly problem: AdminKeyProblem | null
  readonly onSaved: () => void
}) {
  const [key, setKey] = useState('')
  const [tooShort, setTooShort] = useState(false)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (key.trim().length === 0) return
    if (isAdminKeyTooShort(key)) {
      setTooShort(true)
      return
    }
    saveAdminKey(key)
    setKey('')
    onSaved()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 pt-2">
      <h1 className="text-2xl font-bold tracking-[-0.03em]">Developer key</h1>
      <p className="text-sm leading-5 text-ink/70">
        This page is for the person who builds Dual Draw. The key is kept in
        this browser only, for 30 days.
      </p>
      {tooShort || problem === 'too-short' ? (
        <AdminKeyTooShort />
      ) : problem === 'wrong' ? (
        <Notice>That key did not work.</Notice>
      ) : null}
      <label htmlFor="admin-key" className="text-sm font-semibold">
        Key
      </label>
      <input
        id="admin-key"
        type="password"
        value={key}
        onChange={(event) => setKey(event.target.value)}
        autoComplete="off"
        className={FIELD}
      />
      <Button type="submit" disabled={key.trim().length === 0}>
        Open
      </Button>
    </form>
  )
}

type Undo =
  | {
      readonly kind: 'merged'
      readonly kept: Idea
      readonly merged: Idea
      readonly mergedId: string
    }
  | { readonly kind: 'apart'; readonly a: Idea; readonly b: Idea }

function MergeQueue({ first }: { readonly first: IdeaSuggestionList }) {
  const [list, setList] = useState(first)
  const [undo, setUndo] = useState<Undo | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  /** Runs one change, then reads the suggestions again from the top. */
  function change(action: () => Promise<Undo | null>) {
    if (busy) return
    setBusy(true)
    setError(null)
    action()
      .then(async (next) => {
        setUndo(next)
        setList(await getSuggestions(0))
      })
      .catch((failure: unknown) => setError(ideasErrorMessage(failure)))
      .finally(() => setBusy(false))
  }

  function merge(pair: IdeaSuggestion) {
    change(async () => {
      const result = await mergeIdeas(pair.keep.id, pair.merge.id)
      const keptFirst = result.keptId === pair.keep.id
      return {
        kind: 'merged',
        kept: keptFirst ? pair.keep : pair.merge,
        merged: keptFirst ? pair.merge : pair.keep,
        mergedId: result.mergedId,
      }
    })
  }

  function keepApart(pair: IdeaSuggestion) {
    change(async () => {
      await setApart(pair.keep.id, pair.merge.id, true)
      return { kind: 'apart', a: pair.keep, b: pair.merge }
    })
  }

  function undoLast() {
    if (undo === null) return
    change(async () => {
      if (undo.kind === 'merged') await unmergeIdea(undo.mergedId)
      else await setApart(undo.a.id, undo.b.id, false)
      return null
    })
  }

  function showMore() {
    if (list.nextOffset === null || busy) return
    setBusy(true)
    getSuggestions(list.nextOffset)
      .then(
        (more) =>
          setList((shown) => ({
            pairs: [...shown.pairs, ...more.pairs],
            total: more.total,
            nextOffset: more.nextOffset,
          })),
        (failure: unknown) => setError(ideasErrorMessage(failure)),
      )
      .finally(() => setBusy(false))
  }

  return (
    <section className="flex flex-col gap-3 pt-2">
      <div>
        <p className="text-[13px] text-ink/70">
          {plural(list.total, 'suggestion')}
        </p>
        <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em]">
          Merge suggestions
        </h1>
        <p className="mt-1 text-sm leading-5 text-ink/70">
          Pairs of ideas that look alike. Merge keeps the one with more likes
          and adds the other one’s likes and comments to it.
        </p>
      </div>

      {undo !== null ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl bg-note px-3 py-1.5 text-sm leading-5"
        >
          <span className="min-w-0 break-words">
            {undo.kind === 'merged'
              ? `Merged “${undo.merged.title}” into “${undo.kept.title}”.`
              : `Kept “${undo.a.title}” and “${undo.b.title}” apart.`}
          </span>
          <button
            type="button"
            onClick={undoLast}
            disabled={busy}
            className={cx('min-h-11 shrink-0 rounded-lg px-1', TEXT_LINK)}
          >
            Undo
          </button>
        </div>
      ) : null}
      {error ? <Notice>{error}</Notice> : null}

      {list.pairs.length === 0 ? (
        <div className="flex flex-col gap-1 rounded-[14px] border border-ink/[0.08] bg-surface px-3.5 py-[18px]">
          <span className="text-[15px] font-semibold">
            No suggestions right now
          </span>
          <span className="text-sm leading-5 text-ink/70">
            New pairs show up here when two ideas start to look alike.
          </span>
        </div>
      ) : (
        <ul aria-label="Suggested pairs" className="flex flex-col gap-3">
          {list.pairs.map((pair) => (
            <li key={`${pair.keep.id}-${pair.merge.id}`}>
              <ListBox>
                <div className="flex items-center justify-between gap-3 px-3.5 py-2 text-[13px]">
                  <span className="font-semibold">
                    These two look like the same idea
                  </span>
                  <span className="shrink-0 rounded-full bg-ink/[0.07] px-2 py-0.5 text-[11px] font-bold text-ink/70">
                    {STRENGTH_LABELS[pair.strength]}
                  </span>
                </div>
                <PairIdea idea={pair.keep} />
                <PairIdea idea={pair.merge} />
                <div className="flex gap-2 p-2.5">
                  <Button
                    className="flex-1"
                    disabled={busy}
                    onClick={() => merge(pair)}
                  >
                    Merge
                  </Button>
                  <Button
                    variant="secondary"
                    className="flex-1"
                    disabled={busy}
                    onClick={() => keepApart(pair)}
                  >
                    Not the same
                  </Button>
                </div>
              </ListBox>
            </li>
          ))}
        </ul>
      )}

      {list.nextOffset !== null ? (
        <Button variant="secondary" disabled={busy} onClick={showMore}>
          Show more ({list.total - list.pairs.length} left)
        </Button>
      ) : null}
    </section>
  )
}

function PairIdea({ idea }: { readonly idea: Idea }) {
  return (
    <div className="flex flex-col gap-1 px-3.5 py-2.5">
      <span className="break-words text-[15px] font-semibold leading-[1.3]">
        {idea.title}
      </span>
      {idea.details ? (
        <ClampedText
          text={idea.details}
          className="text-sm leading-5 text-ink/70"
        />
      ) : null}
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink/70">
        <StatusBadge status={idea.status} />
        <span>{plural(idea.likes, 'like')}</span>
        <span>{plural(idea.comments, 'comment')}</span>
      </span>
    </div>
  )
}

interface IdeaPages {
  readonly ideas: readonly Idea[]
  readonly total: number
  readonly nextOffset: number | null
}

function IdeaManager() {
  const [pages, setPages] = useState<IdeaPages | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let current = true
    listIdeas({ sort: 'new', everything: true }).then(
      (list) => {
        if (current) setPages(list)
      },
      (failure: unknown) => {
        if (current) setError(ideasErrorMessage(failure))
      },
    )
    return () => {
      current = false
    }
  }, [])

  function showMore() {
    if (pages === null || pages.nextOffset === null || busy) return
    setBusy(true)
    listIdeas({ sort: 'new', everything: true, offset: pages.nextOffset })
      .then(
        (more) =>
          setPages((shown) =>
            shown === null
              ? more
              : {
                  ideas: appendUnique(shown.ideas, more.ideas),
                  total: more.total,
                  nextOffset: more.nextOffset,
                },
          ),
        (failure: unknown) => setError(ideasErrorMessage(failure)),
      )
      .finally(() => setBusy(false))
  }

  const replace = useCallback((idea: Idea) => {
    setPages((shown) =>
      shown === null
        ? shown
        : {
            ...shown,
            ideas: shown.ideas.map((old) => (old.id === idea.id ? idea : old)),
          },
    )
  }, [])

  return (
    <section className="flex flex-col gap-3 pt-2">
      <div>
        <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em]">
          Ideas
        </h1>
        <p className="mt-1 text-sm leading-5 text-ink/70">
          Newest first, hidden ones included. Open one to set its status, reply
          or hide it.
        </p>
      </div>
      {error ? <Notice>{error}</Notice> : null}
      {pages === null ? (
        error ? null : (
          <LoadingRows label="Loading ideas" />
        )
      ) : (
        <ListBox>
          {pages.ideas.length === 0 ? (
            <p className="px-3.5 py-[18px] text-sm text-ink/70">
              No ideas yet.
            </p>
          ) : null}
          {pages.ideas.map((idea) => (
            <div key={idea.id} className="flex flex-col">
              <button
                type="button"
                aria-expanded={editing === idea.id}
                onClick={() => setEditing(editing === idea.id ? null : idea.id)}
                className="flex min-h-14 flex-col gap-1 px-3.5 py-2.5 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-accent/35"
              >
                <span className="break-words text-[15px] font-semibold leading-[1.3]">
                  {idea.title}
                </span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink/70">
                  <StatusBadge status={idea.status} />
                  {idea.hidden ? (
                    <span className="font-semibold text-bad-ink">Hidden</span>
                  ) : null}
                  <span>{plural(idea.likes, 'like')}</span>
                  <span>{plural(idea.comments, 'comment')}</span>
                  <span>{authorLabel(idea.author)}</span>
                </span>
              </button>
              {editing === idea.id ? (
                <IdeaEditor idea={idea} onChanged={replace} />
              ) : null}
            </div>
          ))}
          {pages.nextOffset !== null ? (
            <button
              type="button"
              onClick={showMore}
              disabled={busy}
              className="min-h-12 w-full text-sm font-semibold text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-accent/35 disabled:opacity-50"
            >
              Show more ({pages.total - pages.ideas.length} left)
            </button>
          ) : null}
        </ListBox>
      )}
    </section>
  )
}

interface EditorComments {
  readonly comments: readonly IdeaComment[]
  readonly total: number
  readonly nextOffset: number | null
}

/** The controls for one idea, shown only on the row that is open. */
function IdeaEditor({
  idea,
  onChanged,
}: {
  readonly idea: Idea
  readonly onChanged: (idea: Idea) => void
}) {
  const [status, setStatus] = useState<IdeaStatus>(idea.status)
  const [note, setNote] = useState<string | null>(null)
  const [reply, setReply] = useState('')
  const [comments, setComments] = useState<EditorComments | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{
    readonly tone: 'bad' | 'note'
    readonly text: string
  } | null>(null)

  useEffect(() => {
    let current = true
    getIdea(idea.id, true).then(
      (found) => {
        if (!current || 'movedTo' in found) return
        setNote((typed) => typed ?? found.history.at(-1)?.note ?? '')
        setComments(found.comments)
      },
      (failure: unknown) => {
        if (current) {
          setMessage({ tone: 'bad', text: ideasErrorMessage(failure) })
        }
      },
    )
    return () => {
      current = false
    }
  }, [idea.id])

  function run(action: () => Promise<string>) {
    if (busy) return
    setBusy(true)
    setMessage(null)
    action()
      .then(
        (text) => setMessage({ tone: 'note', text }),
        (failure: unknown) =>
          setMessage({ tone: 'bad', text: ideasErrorMessage(failure) }),
      )
      .finally(() => setBusy(false))
  }

  function saveStatus(event: FormEvent) {
    event.preventDefault()
    run(async () => {
      await setIdeaStatus(idea.id, status, note ?? '')
      onChanged({ ...idea, status })
      return 'Status saved.'
    })
  }

  function toggleHidden() {
    run(async () => {
      await setIdeaHidden(idea.id, !idea.hidden)
      onChanged({ ...idea, hidden: !idea.hidden })
      return idea.hidden
        ? 'The idea is back on the board.'
        : 'The idea is hidden.'
    })
  }

  function sendReply(event: FormEvent) {
    event.preventDefault()
    if (!commentIsReady(reply)) return
    run(async () => {
      const posted = await postComment(
        idea.id,
        { id: randomId(16), text: reply, showName: false, asDeveloper: true },
        null,
      )
      setReply('')
      setComments((shown) =>
        shown === null
          ? shown
          : {
              ...shown,
              comments: withNewComment(shown.comments, posted),
              total: shown.total + 1,
            },
      )
      onChanged({ ...idea, comments: idea.comments + 1 })
      return 'Reply posted.'
    })
  }

  function toggleComment(comment: IdeaComment) {
    run(async () => {
      await setCommentHidden(idea.id, comment.id, !comment.hidden)
      setComments((shown) =>
        shown === null
          ? shown
          : {
              ...shown,
              comments: shown.comments.map((old) =>
                old.id === comment.id ? { ...old, hidden: !old.hidden } : old,
              ),
            },
      )
      onChanged({
        ...idea,
        comments: Math.max(0, idea.comments + (comment.hidden ? 1 : -1)),
      })
      return comment.hidden ? 'The comment is back.' : 'The comment is hidden.'
    })
  }

  function moreComments() {
    if (comments === null || comments.nextOffset === null) return
    const offset = comments.nextOffset
    run(async () => {
      const more = await getComments(idea.id, offset, true)
      setComments((shown) =>
        shown === null
          ? more
          : {
              comments: appendUnique(shown.comments, more.comments),
              total: more.total,
              nextOffset: more.nextOffset,
            },
      )
      return 'More comments loaded.'
    })
  }

  return (
    <div className="flex flex-col gap-4 border-t border-ink/[0.07] bg-ink/[0.02] px-3.5 py-3">
      {idea.details ? (
        <p className="whitespace-pre-line break-words text-sm leading-5 text-ink/70">
          {idea.details}
        </p>
      ) : null}
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}

      <form onSubmit={saveStatus} className="flex flex-col gap-2">
        <SectionLabel>Status</SectionLabel>
        <div
          role="group"
          aria-label="Status"
          className="flex flex-wrap gap-x-1.5"
        >
          {IDEA_STATUSES.map((option) => (
            <Pill
              key={option}
              selected={option === status}
              onClick={() => setStatus(option)}
            >
              {STATUS_LABELS[option]}
            </Pill>
          ))}
        </div>
        <label htmlFor={`note-${idea.id}`} className="text-sm font-semibold">
          Note players see under the status
        </label>
        <textarea
          id={`note-${idea.id}`}
          value={note ?? ''}
          maxLength={IDEA_LIMITS.maxNoteLength}
          onChange={(event) => setNote(event.target.value)}
          rows={2}
          className={FIELD}
        />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            Save status
          </Button>
          <Button variant="secondary" disabled={busy} onClick={toggleHidden}>
            {idea.hidden ? 'Show idea' : 'Hide idea'}
          </Button>
        </div>
      </form>

      <form onSubmit={sendReply} className="flex flex-col gap-2">
        <label htmlFor={`reply-${idea.id}`} className="text-sm font-semibold">
          Reply as the developer
        </label>
        <textarea
          id={`reply-${idea.id}`}
          value={reply}
          maxLength={IDEA_LIMITS.maxCommentLength}
          onChange={(event) => setReply(event.target.value)}
          rows={2}
          className={FIELD}
        />
        <Button
          type="submit"
          variant="secondary"
          className="self-start"
          disabled={busy || !commentIsReady(reply)}
        >
          Post reply
        </Button>
      </form>

      {comments !== null && comments.comments.length > 0 ? (
        <div className="flex flex-col">
          <SectionLabel aside={plural(comments.total, 'comment')}>
            Comments
          </SectionLabel>
          <ul className="flex flex-col [&>*+*]:border-t [&>*+*]:border-ink/[0.07]">
            {comments.comments.map((comment) => (
              <li key={comment.id} className="flex flex-col gap-1 py-2">
                <span className="flex flex-wrap items-center gap-x-2 text-[13px] text-ink/70">
                  <span className="font-semibold text-ink">
                    {comment.developer
                      ? 'The developer'
                      : authorLabel(comment.author)}
                  </span>
                  {comment.hidden ? (
                    <span className="font-semibold text-bad-ink">Hidden</span>
                  ) : null}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => toggleComment(comment)}
                    className={cx(
                      '-my-2.5 ml-auto min-h-11 rounded-lg',
                      TEXT_LINK,
                    )}
                  >
                    {comment.hidden ? 'Show' : 'Hide'}
                  </button>
                </span>
                <p className="whitespace-pre-line break-words text-sm leading-5">
                  {comment.text}
                </p>
              </li>
            ))}
          </ul>
          {comments.nextOffset !== null ? (
            <button
              type="button"
              disabled={busy}
              onClick={moreComments}
              className={cx('min-h-11 self-start text-sm', TEXT_LINK)}
            >
              Show more comments
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
