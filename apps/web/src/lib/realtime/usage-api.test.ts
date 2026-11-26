import type { UsageNote, UsageToday } from '@drawing-games/protocol'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { getUsageToday } from './usage-api'

const USAGE_TODAY: UsageToday = {
  day: '2026-11-25',
  resetsAtMs: 1795651200000,
  matchesLeft: 6,
  limitedBy: 'doRequests',
  matchesToday: 2,
  matchesMeasured: 9,
  socketMessages: 24800,
  socketMessagesPerRequest: 1,
  used: {
    rowsWritten: 9100,
    rowsRead: 101000,
    doRequests: 25300,
    workerRequests: 310,
    gbSeconds: 192.0,
  },
  limits: {
    rowsWritten: 100000,
    rowsRead: 5000000,
    doRequests: 100000,
    workerRequests: 100000,
    gbSeconds: 13000,
  },
  perMatch: {
    rowsWritten: 4480,
    rowsRead: 50100,
    doRequests: 12330,
    workerRequests: 150,
    gbSeconds: 96.2,
  },
}

const USAGE_NOTE: UsageNote = {
  matchesLeft: USAGE_TODAY.matchesLeft,
  resetsAtMs: USAGE_TODAY.resetsAtMs,
}

function answerWith(response: Response | Error) {
  const fetchMock = vi.fn<typeof fetch>(async () => {
    if (response instanceof Error) throw response
    return response
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_REALTIME_URL', 'https://rt.example.test/')
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('getUsageToday', () => {
  test('returns only matchesLeft and resetsAtMs from a good answer', async () => {
    answerWith(json(USAGE_TODAY))
    await expect(getUsageToday()).resolves.toStrictEqual(USAGE_NOTE)
  })

  test.each([
    ['a body with an extra key', json({ ...USAGE_TODAY, extra: 1 })],
    [
      'a body whose other fields changed',
      json({ ...USAGE_TODAY, limitedBy: 'cpuMs', used: null }),
    ],
    [
      'a body without the fields the page does not read',
      json({ matchesLeft: 6, resetsAtMs: USAGE_TODAY.resetsAtMs }),
    ],
  ])('reads the two fields from %s', async (_name, response) => {
    answerWith(response)
    await expect(getUsageToday()).resolves.toStrictEqual(USAGE_NOTE)
  })

  test('asks the realtime /usage route for JSON and passes the signal', async () => {
    const fetchMock = answerWith(json(USAGE_TODAY))
    const controller = new AbortController()
    await getUsageToday(controller.signal)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] ?? []
    expect(url).toBe('https://rt.example.test/usage')
    expect(init?.headers).toEqual({ Accept: 'application/json' })
    expect(init?.signal).toBe(controller.signal)
  })

  test('lets the browser honor the route’s max-age', async () => {
    const fetchMock = answerWith(json(USAGE_TODAY))
    await getUsageToday()

    const [, init] = fetchMock.mock.calls[0] ?? []
    expect(init).not.toHaveProperty('cache')
  })

  test.each([
    ['a 429', json({ error: 'slow down', code: 'RATE_LIMITED' }, 429)],
    ['a 503', json({ error: 'Usage is not available right now.' }, 503)],
    ['a 200 that is not JSON', new Response('<html>1027</html>')],
    ['a body with a negative count', json({ ...USAGE_TODAY, matchesLeft: -1 })],
    [
      'a body with a fractional count',
      json({ ...USAGE_TODAY, matchesLeft: 1.5 }),
    ],
    ['a body with a count as text', json({ ...USAGE_TODAY, matchesLeft: '6' })],
    [
      'a body without matchesLeft',
      json({ ...USAGE_TODAY, matchesLeft: undefined }),
    ],
    [
      'a body without resetsAtMs',
      json({ ...USAGE_TODAY, resetsAtMs: undefined }),
    ],
    [
      'a body with a null resetsAtMs',
      json({ ...USAGE_TODAY, resetsAtMs: null }),
    ],
    ['an empty object', json({})],
    ['null', json(null)],
  ])('treats %s as unknown', async (_name, response) => {
    answerWith(response)
    await expect(getUsageToday()).resolves.toBeNull()
  })

  test('treats a network error as unknown', async () => {
    answerWith(new TypeError('Failed to fetch'))
    await expect(getUsageToday()).resolves.toBeNull()
  })

  test('treats an aborted request as unknown', async () => {
    answerWith(new DOMException('The operation was aborted.', 'AbortError'))
    await expect(getUsageToday()).resolves.toBeNull()
  })

  test('treats a realtime URL that cannot be derived as unknown', async () => {
    vi.stubEnv('NEXT_PUBLIC_REALTIME_URL', '')
    vi.stubGlobal('window', undefined)
    const fetchMock = answerWith(json(USAGE_TODAY))
    await expect(getUsageToday()).resolves.toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
