import { describe, expect, test, vi } from 'vitest'

import { freePlanNote, type FreePlanNoteCopy } from './free-plan-note'

const RESETS_AT_MS = 1795651200000

function lineOf(copy: FreePlanNoteCopy): string {
  return `${copy.before}${copy.linkText}${copy.after}`
}

function formatTimeNeverCalled(): string {
  throw new Error('formatTime should not be called')
}

describe('freePlanNote', () => {
  test.each([
    [2, 'about 2 more matches today'],
    [6, 'about 6 more matches today'],
    [140, 'about 140 more matches today'],
  ])('with %i matches left says %j', (matchesLeft, phrase) => {
    const copy = freePlanNote(
      { matchesLeft, resetsAtMs: RESETS_AT_MS },
      formatTimeNeverCalled,
    )
    expect(lineOf(copy)).toBe(
      `Honest truth: I run Dual Draw on a free plan, so there’s room for ${phrase}. Coffee money keeps it free. Love y’all.`,
    )
  })

  test('with 1 match left says “1 more match”', () => {
    const copy = freePlanNote(
      { matchesLeft: 1, resetsAtMs: RESETS_AT_MS },
      formatTimeNeverCalled,
    )
    expect(lineOf(copy)).toBe(
      'Honest truth: I run Dual Draw on a free plan, so there’s room for about 1 more match today. Coffee money keeps it free. Love y’all.',
    )
  })

  test('with 0 matches left names the reset time', () => {
    const formatTime = vi.fn(() => '4:00 PM')
    const copy = freePlanNote(
      { matchesLeft: 0, resetsAtMs: RESETS_AT_MS },
      formatTime,
    )
    expect(formatTime).toHaveBeenCalledExactlyOnceWith(RESETS_AT_MS)
    expect(lineOf(copy)).toBe(
      'Honest truth: I run Dual Draw on a free plan, and today’s free matches look used up until 4:00 PM. Coffee money keeps it free. Love y’all.',
    )
  })

  test('when usage is unknown says only the free plan', () => {
    const copy = freePlanNote(null, formatTimeNeverCalled)
    expect(lineOf(copy)).toBe(
      'Honest truth: I run Dual Draw on a free plan. Coffee money keeps it free. Love y’all.',
    )
  })

  test.each([
    null,
    { matchesLeft: 0, resetsAtMs: RESETS_AT_MS },
    { matchesLeft: 3, resetsAtMs: RESETS_AT_MS },
  ])('keeps “Coffee money” as its own piece for %j', (usage) => {
    const copy = freePlanNote(usage, () => '4:00 PM')
    expect(copy.linkText).toBe('Coffee money')
    expect(copy.before.endsWith(' ')).toBe(true)
    expect(copy.after).toBe(' keeps it free. Love y’all.')
  })
})
