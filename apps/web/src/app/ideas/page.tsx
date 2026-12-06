import { IDEA_TOPICS } from '@drawing-games/protocol'
import type { Metadata } from 'next'

import { IdeaBoardClient } from './idea-board-client'

export const metadata: Metadata = {
  title: 'Idea board',
  description: 'Ideas from players for Dual Draw. Like the ones you want too.',
}

/** `?topic=stats` opens the board filtered to one topic, as the stats poll link does. */
export default async function IdeaBoardPage({
  searchParams,
}: {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const raw = (await searchParams).topic
  const wanted = Array.isArray(raw) ? raw[0] : raw
  const topic = IDEA_TOPICS.find((option) => option === wanted)
  return <IdeaBoardClient startingTopics={topic ? [topic] : []} />
}
