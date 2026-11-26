import type { UsageToday } from '@drawing-games/protocol'

import { plural } from './plural'

export type FreePlanUsage = Pick<UsageToday, 'matchesLeft' | 'resetsAtMs'>

export interface FreePlanNoteCopy {
  readonly before: string
  readonly linkText: string
  readonly after: string
}

const OPENING = 'Honest truth: I run Dual Draw on a free plan'

export function freePlanNote(
  usage: FreePlanUsage | null,
  formatTime: (ms: number) => string,
): FreePlanNoteCopy {
  return {
    before: openingOf(usage, formatTime),
    linkText: 'Coffee money',
    after: ' keeps it free. Love y’all.',
  }
}

function openingOf(
  usage: FreePlanUsage | null,
  formatTime: (ms: number) => string,
): string {
  if (usage === null) return `${OPENING}. `
  if (usage.matchesLeft === 0) {
    return `${OPENING}, and today’s free matches look used up until ${formatTime(usage.resetsAtMs)}. `
  }
  const matches = plural(usage.matchesLeft, 'more match', 'more matches')
  return `${OPENING}, so there’s room for about ${matches} today. `
}
