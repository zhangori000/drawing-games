import {
  IDEA_LIMITS,
  cleanIdeaText,
  cleanIdeaTitle,
  type Idea,
  type IdeaComment,
  type IdeaMatchStrength,
  type IdeaSort,
  type IdeaStatus,
  type IdeaStatusChange,
  type IdeaTopic,
} from '@drawing-games/protocol'

/** Words and small rules the idea board pages share. No browser APIs here. */

export const STATUS_LABELS: Readonly<Record<IdeaStatus, string>> = {
  posted: 'Open',
  planned: 'Planned',
  building: 'Building',
  shipped: 'Shipped',
  declined: 'Not planned',
}

/** The same statuses as steps on an idea's timeline. */
export const TIMELINE_LABELS: Readonly<Record<IdeaStatus, string>> = {
  ...STATUS_LABELS,
  posted: 'Posted',
}

export const TOPIC_LABELS: Readonly<Record<IdeaTopic, string>> = {
  words: 'Words',
  drawing: 'Drawing',
  rooms: 'Rooms and teams',
  modes: 'Game modes',
  accounts: 'Accounts',
  stats: 'Stats',
  other: 'Other',
}

export const STRENGTH_LABELS: Readonly<Record<IdeaMatchStrength, string>> = {
  strong: 'Strong match',
  likely: 'Likely match',
  maybe: 'Maybe',
}

export const ANONYMOUS_PLAYER = 'Anonymous player'
export const DEVELOPER_BADGE = 'Builds Dual Draw'

export interface BoardView {
  readonly id: 'top' | 'new' | 'planned' | 'shipped'
  readonly label: string
  readonly heading: string
  readonly sort: IdeaSort
  readonly statuses: readonly IdeaStatus[]
}

export const BOARD_VIEWS: readonly BoardView[] = [
  {
    id: 'top',
    label: 'Top',
    heading: 'Most liked',
    sort: 'liked',
    statuses: [],
  },
  { id: 'new', label: 'New', heading: 'Newest', sort: 'new', statuses: [] },
  {
    id: 'planned',
    label: 'Planned',
    heading: 'Planned or being built',
    sort: 'liked',
    statuses: ['planned', 'building'],
  },
  {
    id: 'shipped',
    label: 'Shipped',
    heading: 'Shipped',
    sort: 'new',
    statuses: ['shipped'],
  },
]

export type BoardViewId = BoardView['id']

export function boardView(id: BoardViewId): BoardView {
  return (
    BOARD_VIEWS.find((view) => view.id === id) ?? (BOARD_VIEWS[0] as BoardView)
  )
}

export function authorLabel(author: string | null): string {
  return author ?? ANONYMOUS_PLAYER
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

/** "Oct 30", with the year only when it is not this year. */
export function ideaDate(atMs: number, nowMs: number): string {
  const at = new Date(atMs)
  const day = `${MONTHS[at.getMonth()]} ${at.getDate()}`
  return at.getFullYear() === new Date(nowMs).getFullYear()
    ? day
    : `${day}, ${at.getFullYear()}`
}

const CHARACTERS_THAT_FIT_ON_TWO_PHONE_LINES = 76

/** Whether text needs a "more" button once it is clamped to two lines. */
export function needsMore(text: string): boolean {
  return (
    text.length > CHARACTERS_THAT_FIT_ON_TWO_PHONE_LINES || text.includes('\n')
  )
}

/** The developer's latest note: the one on the newest step of the timeline. */
export function latestNote(history: readonly IdeaStatusChange[]): string {
  return history.at(-1)?.note ?? ''
}

export function likesNote(
  total: number,
  ownLikes: number,
  mergedIdeas: number,
): string | null {
  if (mergedIdeas === 0) return null
  const merged =
    mergedIdeas === 1 ? '1 merged idea' : `${mergedIdeas} merged ideas`
  return `${ownLikes} on this idea, ${total} counting ${merged}`
}

export type DraftProblem = 'title-short' | 'title-long' | 'details-long'

export function draftProblem(
  title: string,
  details: string,
): DraftProblem | null {
  const cleanTitle = cleanIdeaTitle(title)
  if (cleanTitle.length < IDEA_LIMITS.minTitleLength) return 'title-short'
  if (cleanTitle.length > IDEA_LIMITS.maxTitleLength) return 'title-long'
  if (cleanIdeaText(details).length > IDEA_LIMITS.maxDetailsLength) {
    return 'details-long'
  }
  return null
}

export function commentIsReady(text: string): boolean {
  const clean = cleanIdeaText(text)
  return (
    clean.length >= IDEA_LIMITS.minCommentLength &&
    clean.length <= IDEA_LIMITS.maxCommentLength
  )
}

export function canAskForSimilar(title: string): boolean {
  return cleanIdeaTitle(title).length >= IDEA_LIMITS.minDraftLengthForSimilar
}

/** A like as the page shows it before the server has answered. */
export function withLikeToggled<T extends Pick<Idea, 'likes' | 'likedByMe'>>(
  idea: T,
  liked: boolean,
): T {
  if (idea.likedByMe === liked) return idea
  return {
    ...idea,
    likedByMe: liked,
    likes: Math.max(0, idea.likes + (liked ? 1 : -1)),
  }
}

/** Adds a page of results to the ones already shown, skipping repeats. */
export function appendUnique<T extends { readonly id: string }>(
  shown: readonly T[],
  more: readonly T[],
): T[] {
  const ids = new Set(shown.map((item) => item.id))
  return [...shown, ...more.filter((item) => !ids.has(item.id))]
}

/** Where a new comment goes: the developer's replies stay on top. */
export function withNewComment(
  comments: readonly IdeaComment[],
  added: IdeaComment,
): IdeaComment[] {
  const rest = comments.filter((comment) => comment.id !== added.id)
  if (added.developer) return [added, ...rest]
  const firstPlayerComment = rest.findIndex((comment) => !comment.developer)
  const at = firstPlayerComment === -1 ? rest.length : firstPlayerComment
  return [...rest.slice(0, at), added, ...rest.slice(at)]
}
