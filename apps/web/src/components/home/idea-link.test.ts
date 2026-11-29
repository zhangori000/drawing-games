import { describe, expect, test } from 'vitest'

import { IDEA_TITLE_MAX_LENGTH, newIdeaHref } from './idea-link'

describe('newIdeaHref', () => {
  test('carries the title', () => {
    expect(newIdeaHref('Pause the timer', null)).toBe(
      '/ideas/new?title=Pause+the+timer',
    )
  })

  test('adds the topic when one is picked', () => {
    expect(newIdeaHref('More colors', 'drawing')).toBe(
      '/ideas/new?title=More+colors&topic=drawing',
    )
  })

  test('escapes characters that would break the link', () => {
    const href = newIdeaHref('Words & packs? 100%', null)
    expect(
      new URL(href, 'https://example.test').searchParams.get('title'),
    ).toBe('Words & packs? 100%')
  })

  test('trims spaces and caps the length', () => {
    expect(newIdeaHref('   hi   ', null)).toBe('/ideas/new?title=hi')
    const long = newIdeaHref('x'.repeat(200), null)
    expect(
      new URL(long, 'https://example.test').searchParams.get('title'),
    ).toHaveLength(IDEA_TITLE_MAX_LENGTH)
  })

  test('opens the empty form when nothing was typed', () => {
    expect(newIdeaHref('   ', null)).toBe('/ideas/new')
    expect(newIdeaHref('', 'other')).toBe('/ideas/new?topic=other')
  })
})
