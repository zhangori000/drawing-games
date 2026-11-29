import {
  IDEA_LIMITS,
  IDEA_TOPICS,
  type IdeaTopic,
} from '@drawing-games/protocol'
import type { Metadata } from 'next'

import { NewIdeaClient } from './new-idea-client'

export const metadata: Metadata = {
  title: 'New idea · Idea board',
  description: 'Post an idea for Dual Draw.',
}

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? ''
}

/** The homepage's idea box sends what the player typed as `title` and `topic`. */
export default async function NewIdeaPage({
  searchParams,
}: {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const title = first(params.title).trim().slice(0, IDEA_LIMITS.maxTitleLength)
  const topic = IDEA_TOPICS.find((option) => option === first(params.topic))
  return (
    <NewIdeaClient
      startingTitle={title}
      startingTopic={(topic ?? 'other') satisfies IdeaTopic}
    />
  )
}
