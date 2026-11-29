/**
 * Topics a player can attach to an idea from the homepage. The idea board
 * reads the slug from the `topic` query parameter of /ideas/new.
 */
export const IDEA_TOPICS = [
  { slug: 'words', label: 'Words' },
  { slug: 'drawing', label: 'Drawing' },
  { slug: 'modes', label: 'Game modes' },
  { slug: 'other', label: 'Something else' },
] as const

export type IdeaTopicSlug = (typeof IDEA_TOPICS)[number]['slug']

export const IDEA_TITLE_MAX_LENGTH = 80

/** Where the homepage box sends a player: the new-idea page, with what they typed. */
export function newIdeaHref(
  title: string,
  topic: IdeaTopicSlug | null,
): string {
  const params = new URLSearchParams()
  const trimmed = title.trim().slice(0, IDEA_TITLE_MAX_LENGTH)
  if (trimmed) params.set('title', trimmed)
  if (topic) params.set('topic', topic)
  const query = params.toString()
  return query ? `/ideas/new?${query}` : '/ideas/new'
}
