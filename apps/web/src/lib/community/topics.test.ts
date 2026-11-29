import { describe, expect, it } from 'vitest'

import { communitySearchParams } from './api'
import { addedAgo, makerLabel, sortNote } from './topics'

const DAY = 24 * 60 * 60 * 1000
const NOW = Date.UTC(2026, 10, 28)

describe('community pack labels', () => {
  it('says how long ago a pack was added', () => {
    expect(addedAgo(NOW - 3 * 60 * 60 * 1000, NOW)).toBe('added today')
    expect(addedAgo(NOW - DAY, NOW)).toBe('added yesterday')
    expect(addedAgo(NOW - 3 * DAY, NOW)).toBe('added 3 days ago')
    expect(addedAgo(NOW - 8 * DAY, NOW)).toBe('added 1 week ago')
    expect(addedAgo(NOW - 20 * DAY, NOW)).toBe('added 3 weeks ago')
    expect(addedAgo(NOW - 65 * DAY, NOW)).toBe('added 2 months ago')
  })

  it('shows a different fact for each sort', () => {
    const pack = { createdAt: NOW - DAY, playsThisWeek: 1 }
    expect(sortNote(pack, 'played', NOW)).toBeNull()
    expect(sortNote(pack, 'liked', NOW)).toBeNull()
    expect(sortNote(pack, 'new', NOW)).toBe('added yesterday')
    expect(sortNote(pack, 'trending', NOW)).toBe('1 play this week')
    expect(sortNote({ ...pack, playsThisWeek: 12 }, 'trending', NOW)).toBe(
      '12 plays this week',
    )
  })

  it('calls a maker with no name an anonymous player', () => {
    expect(makerLabel(null)).toBe('Anonymous player')
    expect(makerLabel('mira.k')).toBe('mira.k')
  })
})

describe('community search address', () => {
  it('leaves out everything that is at its default', () => {
    expect(
      communitySearchParams({
        query: '  ',
        topics: [],
        sort: 'played',
        withDefinitions: false,
        kidFriendly: false,
        offset: 0,
      }),
    ).toBe('')
  })

  it('writes the search, topics, filters and page', () => {
    expect(
      communitySearchParams({
        query: ' cell parts ',
        topics: ['school', 'books'],
        sort: 'trending',
        withDefinitions: true,
        kidFriendly: true,
        offset: 12,
      }),
    ).toBe(
      '?q=cell+parts&topics=school%2Cbooks&sort=trending&defs=1&kid=1&offset=12',
    )
  })
})
