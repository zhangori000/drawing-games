'use client'

import { useRouter } from 'next/navigation'
import { useId, useState, type FormEvent } from 'react'

import { Chip } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

import {
  IDEA_TITLE_MAX_LENGTH,
  IDEA_TOPICS,
  newIdeaHref,
  type IdeaTopicSlug,
} from './idea-link'

/**
 * The homepage feedback box. It keeps nothing itself: it hands what the
 * player typed to the idea board's new-idea page, where they finish and post.
 */
export function IdeaBox() {
  const router = useRouter()
  const titleId = useId()
  const [title, setTitle] = useState('')
  const [topic, setTopic] = useState<IdeaTopicSlug | null>(null)

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    router.push(newIdeaHref(title, topic))
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label
          htmlFor={titleId}
          className="text-[13px] font-semibold text-ink/65"
        >
          Your idea
        </label>
        <input
          id={titleId}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={IDEA_TITLE_MAX_LENGTH}
          autoComplete="off"
          enterKeyHint="go"
          placeholder="Let me pause the timer"
          className="h-12 w-full rounded-xl border border-ink/20 bg-paper px-3 text-base text-ink placeholder:text-ink/60 focus-visible:border-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35"
        />
      </div>
      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className="mb-1.5 p-0 text-[13px] font-semibold text-ink/65">
          What it’s about (you can skip this)
        </legend>
        <div className="flex flex-wrap gap-1.5">
          {IDEA_TOPICS.map((option) => {
            const picked = topic === option.slug
            return (
              <Chip
                key={option.slug}
                selected={picked}
                onClick={() => setTopic(picked ? null : option.slug)}
                className="px-3"
              >
                {picked ? <span aria-hidden="true">✓</span> : null}
                {option.label}
              </Chip>
            )
          })}
        </div>
      </fieldset>
      <Button type="submit" size="lg" block className="mt-auto">
        Send it to the idea board
      </Button>
    </form>
  )
}
