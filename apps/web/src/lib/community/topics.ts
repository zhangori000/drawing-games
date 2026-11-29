import type {
  CommunityPackSummary,
  CommunitySort,
  CommunityTopic,
} from '@drawing-games/protocol'

export const TOPIC_LABELS: Readonly<Record<CommunityTopic, string>> = {
  school: 'School',
  books: 'Books',
  languages: 'Languages',
  'game-night': 'Game night',
  fun: 'Fun',
}

/** Soft chip colors that read the same on the light and the dark theme. */
export const TOPIC_COLORS: Readonly<
  Record<CommunityTopic, { readonly bg: string; readonly fg: string }>
> = {
  school: { bg: '#dfe9ff', fg: '#1d3f8f' },
  books: { bg: '#ffe1d6', fg: '#8a2e12' },
  languages: { bg: '#fbf3cf', fg: '#6b5200' },
  'game-night': { bg: '#ece9ff', fg: '#2a1f99' },
  fun: { bg: '#d8f3e7', fg: '#0d5c41' },
}

export const SORT_LABELS: Readonly<Record<CommunitySort, string>> = {
  played: 'Most played',
  new: 'Newest',
  liked: 'Most liked',
  trending: 'Trending this week',
}

const DAY_MS = 24 * 60 * 60 * 1000

export function addedAgo(createdAt: number, nowMs: number): string {
  const days = Math.max(0, Math.floor((nowMs - createdAt) / DAY_MS))
  if (days === 0) return 'added today'
  if (days === 1) return 'added yesterday'
  if (days < 7) return `added ${days} days ago`
  if (days < 30) {
    const weeks = Math.round(days / 7)
    return `added ${weeks} ${weeks === 1 ? 'week' : 'weeks'} ago`
  }
  const months = Math.round(days / 30)
  return `added ${months} ${months === 1 ? 'month' : 'months'} ago`
}

/** The extra fact a row shows, which depends on how the list is sorted. */
export function sortNote(
  pack: Pick<CommunityPackSummary, 'createdAt' | 'playsThisWeek'>,
  sort: CommunitySort,
  nowMs: number,
): string | null {
  if (sort === 'new') return addedAgo(pack.createdAt, nowMs)
  if (sort === 'trending') {
    return pack.playsThisWeek === 1
      ? '1 play this week'
      : `${pack.playsThisWeek} plays this week`
  }
  return null
}

export function makerLabel(maker: string | null): string {
  return maker ?? 'Anonymous player'
}

export function shortDate(ms: number): string {
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })
}
