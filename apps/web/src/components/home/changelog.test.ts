import { describe, expect, test } from 'vitest'

import {
  CHANGES_SHOWN_AT_FIRST,
  NEXT_CHANGES,
  SHIPPED_CHANGES,
  formatChangeDate,
  newestFirst,
  showAllLabel,
  stillNext,
  visibleChanges,
  type ShippedChange,
} from './changelog'

function change(id: string, date: string): ShippedChange {
  return { id, date, title: id, detail: '' }
}

describe('formatChangeDate', () => {
  test.each([
    ['2026-11-27', 'Nov 27'],
    ['2026-11-03', 'Nov 3'],
    ['2026-01-31', 'Jan 31'],
  ])('%s reads %s', (date, expected) => {
    expect(formatChangeDate(date)).toBe(expected)
  })

  test('leaves text it cannot read as it is', () => {
    expect(formatChangeDate('soon')).toBe('soon')
    expect(formatChangeDate('2026-13-01')).toBe('2026-13-01')
  })
})

describe('newestFirst', () => {
  test('sorts by date and keeps same-day order', () => {
    const sorted = newestFirst([
      change('old', '2026-11-22'),
      change('new-a', '2026-11-27'),
      change('mid', '2026-11-23'),
      change('new-b', '2026-11-27'),
    ])
    expect(sorted.map((item) => item.id)).toEqual([
      'new-a',
      'new-b',
      'mid',
      'old',
    ])
  })

  test('does not change the list it was given', () => {
    const input = [change('a', '2026-11-01'), change('b', '2026-11-02')]
    newestFirst(input)
    expect(input.map((item) => item.id)).toEqual(['a', 'b'])
  })
})

describe('stillNext', () => {
  test('drops anything that already shipped', () => {
    const next = [
      { id: 'community-word-packs', title: 'Community word packs', detail: '' },
      { id: 'idea-board', title: 'Idea board', detail: '' },
    ]
    const left = stillNext(next, [change('idea-board', '2026-12-01')])
    expect(left.map((item) => item.id)).toEqual(['community-word-packs'])
  })

  test('keeps everything when nothing on it shipped', () => {
    expect(stillNext(NEXT_CHANGES, SHIPPED_CHANGES)).toEqual(NEXT_CHANGES)
  })
})

describe('visibleChanges', () => {
  const five = ['a', 'b', 'c', 'd', 'e'].map((id) => change(id, '2026-11-20'))

  test('shows the first few until asked for all', () => {
    expect(visibleChanges(five, false, 2).map((item) => item.id)).toEqual([
      'a',
      'b',
    ])
    expect(visibleChanges(five, true, 2)).toHaveLength(5)
  })

  test('uses the homepage limit by default', () => {
    expect(visibleChanges(SHIPPED_CHANGES, false)).toHaveLength(
      CHANGES_SHOWN_AT_FIRST,
    )
  })
})

describe('showAllLabel', () => {
  test('names how many there are', () => {
    expect(showAllLabel(13, false)).toBe('Show all 13 changes')
    expect(showAllLabel(13, true)).toBe('Show fewer')
  })
})

describe('the changelog itself', () => {
  test('is written newest first with real dates and unique ids', () => {
    expect(newestFirst(SHIPPED_CHANGES)).toEqual(SHIPPED_CHANGES)
    for (const item of SHIPPED_CHANGES) {
      expect(item.date).toMatch(/^2026-\d{2}-\d{2}$/)
    }
    const ids = [...SHIPPED_CHANGES, ...NEXT_CHANGES].map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  test('lists community word packs and the idea board as shipped, not next', () => {
    const shipped = SHIPPED_CHANGES.map((item) => item.id)
    expect(shipped).toContain('community-word-packs')
    expect(shipped).toContain('idea-board')
    expect(NEXT_CHANGES.map((item) => item.id)).toEqual(['my-words-sync'])
  })
})
