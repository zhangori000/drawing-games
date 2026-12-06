'use client'

import {
  IDEA_LIMITS,
  IDEA_TOPICS,
  type Idea,
  type IdeaTopic,
} from '@drawing-games/protocol'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'

import { ListBox } from '@/app/words/_components/words-ui'
import { useTurnstile } from '@/components/turnstile/use-turnstile'
import { Button } from '@/components/ui/button'
import { useAccount } from '@/lib/account/account-provider'
import { holdForHumanCheck, humanCheckToken } from '@/lib/account/human-check'
import { ideasErrorMessage, postIdea, similarIdeas } from '@/lib/ideas/api'
import { TOPIC_LABELS, canAskForSimilar, draftProblem } from '@/lib/ideas/board'
import { useLikes } from '@/lib/ideas/use-likes'
import { plural } from '@/lib/plural'
import { randomId } from '@/lib/random-id'

import {
  FIELD,
  IdeasShell,
  LikeButton,
  NameSwitch,
  Notice,
  Pill,
  StatusBadge,
} from '../_components/ideas-ui'

const WAIT_AFTER_TYPING_MS = 400
const FORM_ID = 'new-idea-form'

export function NewIdeaClient({
  startingTitle = '',
  startingTopic = 'other',
}: {
  readonly startingTitle?: string
  readonly startingTopic?: IdeaTopic
}) {
  const router = useRouter()
  const account = useAccount()
  const likes = useLikes()
  const [title, setTitle] = useState(startingTitle)
  const [details, setDetails] = useState('')
  const [topic, setTopic] = useState<IdeaTopic>(startingTopic)
  const [showName, setShowName] = useState(false)
  const [similar, setSimilar] = useState<readonly Idea[]>([])
  const [posting, setPosting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ideaId = useRef<string | null>(null)
  const check = useTurnstile('idea')

  const name =
    account.status === 'signed-in'
      ? (account.profile?.displayName ?? account.username)
      : null
  const askable = canAskForSimilar(title)

  useEffect(() => {
    if (!canAskForSimilar(title)) return
    let current = true
    const timer = setTimeout(() => {
      similarIdeas(title, details).then(
        (ideas) => {
          if (current) setSimilar(ideas)
        },
        () => {},
      )
    }, WAIT_AFTER_TYPING_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [title, details])

  const matches = askable ? similar.map(likes.shown) : []
  const problem = draftProblem(title, details)
  const likedOne = matches.some((idea) => idea.likedByMe)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (problem !== null || posting) return
    const held = holdForHumanCheck(check, true)
    if (held !== undefined) {
      setError(held)
      return
    }
    const sent = humanCheckToken(check, true)
    ideaId.current ??= randomId(16)
    setPosting(true)
    setError(null)
    postIdea(
      {
        id: ideaId.current,
        title,
        details,
        topic,
        showName: showName && name !== null,
        ...sent,
      },
      account.token,
    )
      .then(
        (idea) => router.replace(`/ideas/${idea.id}`),
        (failure: unknown) => {
          setError(ideasErrorMessage(failure))
          setPosting(false)
        },
      )
      .finally(() => {
        // A check works once, so a sent one is thrown away either way.
        if (sent.turnstileToken) check.reset()
      })
  }

  return (
    <IdeasShell
      back={{ href: '/ideas', label: 'Cancel' }}
      footer={
        <Button
          type="submit"
          form={FORM_ID}
          size="lg"
          block
          loading={posting}
          disabled={problem !== null}
        >
          Post idea
        </Button>
      }
    >
      <h1 className="pb-3 pt-1 text-2xl font-bold tracking-[-0.03em]">
        New idea
      </h1>
      <form id={FORM_ID} onSubmit={submit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between">
            <label htmlFor="idea-title" className="text-sm font-semibold">
              Title
            </label>
            <span aria-hidden="true" className="font-mono text-xs text-ink/60">
              {title.length}/{IDEA_LIMITS.maxTitleLength}
            </span>
          </div>
          <input
            id="idea-title"
            value={title}
            maxLength={IDEA_LIMITS.maxTitleLength}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="A short name for your idea"
            autoComplete="off"
            enterKeyHint="next"
            className={FIELD}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="idea-details" className="text-sm font-semibold">
            Details
          </label>
          <textarea
            id="idea-details"
            value={details}
            maxLength={IDEA_LIMITS.maxDetailsLength}
            onChange={(event) => setDetails(event.target.value)}
            placeholder="What would it do? When would you use it?"
            rows={4}
            className={FIELD}
          />
        </div>

        <div className="flex flex-col gap-1">
          <span id="idea-topic-label" className="text-sm font-semibold">
            What is it about?
          </span>
          <div
            role="group"
            aria-labelledby="idea-topic-label"
            className="flex flex-wrap gap-x-1.5"
          >
            {IDEA_TOPICS.map((option) => (
              <Pill
                key={option}
                selected={option === topic}
                onClick={() => setTopic(option)}
              >
                {TOPIC_LABELS[option]}
              </Pill>
            ))}
          </div>
        </div>

        {matches.length > 0 ? (
          <section aria-labelledby="similar-title" className="flex flex-col">
            <h2 id="similar-title" className="text-base font-bold">
              Looks like these
            </h2>
            <p className="mb-2 mt-0.5 text-sm leading-5 text-ink/70">
              If one is what you mean, a like there helps more than a second
              post.
            </p>
            <ListBox>
              <ul
                aria-label="Similar ideas"
                className="[&>*+*]:border-t [&>*+*]:border-ink/[0.07]"
              >
                {matches.map((idea) => (
                  <li key={idea.id} className="flex flex-col gap-2 p-3">
                    <span className="break-words text-[15px] font-semibold leading-[1.3]">
                      {idea.title}
                    </span>
                    <span className="flex flex-wrap items-center gap-2 text-[13px] text-ink/70">
                      <StatusBadge status={idea.status} />
                      <span>{plural(idea.likes, 'like')}</span>
                    </span>
                    <span>
                      <LikeButton
                        liked={idea.likedByMe}
                        onToggle={() => likes.toggle(idea)}
                      >
                        {idea.likedByMe ? 'Liked' : 'Like this one instead'}
                      </LikeButton>
                    </span>
                  </li>
                ))}
              </ul>
            </ListBox>
          </section>
        ) : null}
        {likedOne ? (
          <Notice tone="note">
            Liked. If yours is still different, you can post it too.
          </Notice>
        ) : null}
        {likes.error ? <Notice>{likes.error}</Notice> : null}

        <NameSwitch
          name={name}
          showName={showName}
          signInNext="/ideas/new"
          onChange={setShowName}
        />

        {check.widget}
        {error ? <Notice>{error}</Notice> : null}
      </form>
    </IdeasShell>
  )
}
