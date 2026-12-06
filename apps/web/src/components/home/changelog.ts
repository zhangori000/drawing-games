/**
 * The public changelog on the homepage. Every shipped entry is a real commit
 * on this repository, dated with `git log --date=short`. Add an entry when a
 * change a player can notice is committed; never list work that is not in.
 */
export interface ShippedChange {
  readonly id: string
  /** The commit date, as YYYY-MM-DD. */
  readonly date: string
  readonly title: string
  readonly detail: string
}

export interface NextChange {
  readonly id: string
  readonly title: string
  readonly detail: string
}

export const SHIPPED_CHANGES: readonly ShippedChange[] = [
  {
    id: 'community-word-packs',
    date: '2026-11-29',
    title: 'Community word packs',
    detail: 'Share a word pack, and play the ones other people shared.',
  },
  {
    id: 'idea-board',
    date: '2026-11-29',
    title: 'Idea board',
    detail: 'Send an idea, like the ones you want, and see what gets built.',
  },
  {
    id: 'dark-theme',
    date: '2026-11-27',
    title: 'Dark theme',
    detail: 'Switch between light and dark.',
  },
  {
    id: 'custom-colors',
    date: '2026-11-27',
    title: 'Any color you want',
    detail: 'A color wheel in the drawing tools, plus colors you saved.',
  },
  {
    id: 'hand-over-host',
    date: '2026-11-27',
    title: 'Hand the host role to someone else',
    detail: 'The host can pass the room to another player.',
  },
  {
    id: 'my-words',
    date: '2026-11-26',
    title: 'My words',
    detail: 'Your own word packs, with definitions, in folders.',
  },
  {
    id: 'frenzy',
    date: '2026-11-26',
    title: 'Frenzy rounds',
    detail: 'Three drawings at once, easy words, as many as you can.',
  },
  {
    id: 'study-brands',
    date: '2026-11-26',
    title: 'Study and Brands word packs',
    detail: 'Off until you turn them on in the lobby.',
  },
  {
    id: 'difficulty-scoring',
    date: '2026-11-23',
    title: 'Harder words score more',
    detail: 'A hard word is worth one and a half times an easy one.',
  },
  {
    id: 'calmer-phone',
    date: '2026-11-23',
    title: 'Calmer phone screens',
    detail: 'Joining takes two short steps, with fewer buttons.',
  },
  {
    id: 'word-bank',
    date: '2026-11-23',
    title: 'Three times as many words',
    detail: 'The game kept running out of words.',
  },
  {
    id: 'shared-word',
    date: '2026-11-23',
    title: 'One shared word for both teams',
    detail: 'Race the other team on the same word.',
  },
  {
    id: 'forfeit',
    date: '2026-11-22',
    title: 'Forfeit any time',
    detail: 'A team can vote to give up the match.',
  },
  {
    id: 'short-rounds',
    date: '2026-11-22',
    title: 'Short drawing times',
    detail: 'Quicker rounds when you want them.',
  },
  {
    id: 'join-rosters',
    date: '2026-11-22',
    title: "See who's on each team before you join",
    detail: 'The join screen shows both teams as they fill up.',
  },
]

export const NEXT_CHANGES: readonly NextChange[] = [
  {
    id: 'my-words-sync',
    title: 'My words on every device',
    detail: 'Sign in, and your word packs come with you.',
  },
]

export const CHANGES_SHOWN_AT_FIRST = 5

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
] as const

/** '2026-11-27' becomes 'Nov 27'. Reads the text, so no time zone can shift it. */
export function formatChangeDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  const month = match ? MONTHS[Number(match[2]) - 1] : undefined
  if (!match || !month) return date
  return `${month} ${Number(match[3])}`
}

/** Newest first; changes from the same day keep the order they were written in. */
export function newestFirst(
  changes: readonly ShippedChange[],
): readonly ShippedChange[] {
  return changes
    .map((change, position) => ({ change, position }))
    .sort(
      (a, b) =>
        b.change.date.localeCompare(a.change.date) || a.position - b.position,
    )
    .map(({ change }) => change)
}

/** What is still to come: anything already shipped drops off the list. */
export function stillNext(
  next: readonly NextChange[],
  shipped: readonly ShippedChange[],
): readonly NextChange[] {
  const shippedIds = new Set(shipped.map((change) => change.id))
  return next.filter((change) => !shippedIds.has(change.id))
}

export function visibleChanges(
  changes: readonly ShippedChange[],
  showAll: boolean,
  limit: number = CHANGES_SHOWN_AT_FIRST,
): readonly ShippedChange[] {
  return showAll ? changes : changes.slice(0, Math.max(0, limit))
}

export function showAllLabel(total: number, showAll: boolean): string {
  return showAll ? 'Show fewer' : `Show all ${total} changes`
}
