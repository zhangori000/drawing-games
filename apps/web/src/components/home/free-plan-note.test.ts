import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { FreePlanNote } from './free-plan-note'

const UNKNOWN_LINE =
  'Honest truth: I run Dual Draw on a free plan. Coffee money keeps it free. Love y’all.'

function firstPaint(): string {
  return renderToString(createElement(FreePlanNote))
}

function textOf(html: string): string {
  return html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '')
}

let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>

beforeEach(() => {
  fetchMock = vi.fn<typeof fetch>(() => new Promise<Response>(() => {}))
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('NEXT_PUBLIC_DONATION_URL', '')
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('FreePlanNote first paint', () => {
  test('shows the unknown line before /usage answers', () => {
    expect(textOf(firstPaint())).toBe(UNKNOWN_LINE)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('holds three lines on phones and two from sm up', () => {
    const classes = /<p class="([^"]*)"/.exec(firstPaint())?.[1].split(' ')
    expect(classes).toEqual(expect.arrayContaining(['min-h-18', 'sm:min-h-12']))
  })

  test('links Coffee money when a donation URL is set', () => {
    vi.stubEnv('NEXT_PUBLIC_DONATION_URL', 'https://ko-fi.com/example')
    const html = firstPaint()
    expect(textOf(html)).toBe(UNKNOWN_LINE)
    expect(html).toContain(
      '<a href="https://ko-fi.com/example" target="_blank" rel="noopener noreferrer"',
    )
  })
})
