import { WRITES_PAUSED_MESSAGE } from '@drawing-games/protocol'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
  type Mock,
} from 'vitest'

import { saveAdminKey } from '../admin-key'
import { installMemoryStorage } from '../testing/memory-storage'
import {
  CommunityError,
  changeCommunityPack,
  countCommunityPlay,
  getCommunityPack,
  listCommunityPacks,
  reportCommunityPack,
  reviewCommunityPack,
  shareCommunityPack,
  stopSharingCommunityPack,
} from './api'

const OWNER_KEY = 'o'.repeat(32)
const DRAFT = {
  title: 'Kitchen things',
  description: '',
  topics: [],
  words: [],
  kidFriendly: true,
  showName: false,
} as never

let fetchMock: Mock<typeof fetch>

function answer(status: number, body: unknown): void {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

function sent(): { url: string; headers: Headers; body: unknown } {
  const [url, init] = fetchMock.mock.calls[0] ?? []
  return {
    url: String(url),
    headers: new Headers(init?.headers),
    body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
  }
}

beforeEach(() => {
  installMemoryStorage()
  vi.stubEnv('NEXT_PUBLIC_REALTIME_URL', 'https://rt.example.test')
  fetchMock = vi.fn<typeof fetch>()
  answer(200, {})
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('the owner key', () => {
  test('goes in a header when reading your own pack, never in the address', async () => {
    await getCommunityPack('p1', OWNER_KEY).catch(() => undefined)
    const { url, headers } = sent()
    expect(url).toBe('https://rt.example.test/community/packs/p1')
    expect(headers.get('X-Owner-Key')).toBe(OWNER_KEY)
  })

  test('is left out when reading someone else’s pack', async () => {
    await getCommunityPack('p1').catch(() => undefined)
    expect(sent().headers.has('X-Owner-Key')).toBe(false)
  })

  test('goes in a header when changing or taking down a pack', async () => {
    await changeCommunityPack('p1', OWNER_KEY, DRAFT, null).catch(
      () => undefined,
    )
    expect(sent().headers.get('X-Owner-Key')).toBe(OWNER_KEY)
    fetchMock.mockClear()
    await stopSharingCommunityPack('p1', OWNER_KEY).catch(() => undefined)
    expect(sent().headers.get('X-Owner-Key')).toBe(OWNER_KEY)
    expect(sent().url).not.toContain('owner')
  })
})

describe('the quick human check', () => {
  test('sends its token with a share', async () => {
    await shareCommunityPack(DRAFT, null, 'token-1').catch(() => undefined)
    expect(sent().body).toEqual({ draft: DRAFT, turnstileToken: 'token-1' })
  })

  test('sends nothing extra when this site has no check', async () => {
    await shareCommunityPack(DRAFT, null).catch(() => undefined)
    expect(sent().body).toEqual({ draft: DRAFT })
  })

  test('sends its token with a report', async () => {
    await reportCommunityPack('p1', 'spam', 'ads', 'token-2').catch(
      () => undefined,
    )
    expect(sent().body).toEqual({
      reason: 'spam',
      note: 'ads',
      turnstileToken: 'token-2',
    })
    fetchMock.mockClear()
    await reportCommunityPack('p1', 'spam', '').catch(() => undefined)
    expect(sent().body).toEqual({ reason: 'spam', note: '' })
  })
})

describe('plays and lists', () => {
  test('a play says which browser it came from, so one browser counts once a day', async () => {
    await countCommunityPlay('p1')
    const { url, headers } = sent()
    expect(url).toBe('https://rt.example.test/community/packs/p1/play')
    expect(headers.get('X-Device')).toMatch(/^[A-Za-z0-9_-]{16,64}$/)
  })

  test('a failed play count never throws', async () => {
    fetchMock.mockRejectedValue(new TypeError('offline'))
    await expect(countCommunityPlay('p1')).resolves.toBeUndefined()
  })

  test('the list sends no browser id, so every visitor can share one cached answer', async () => {
    await listCommunityPacks({
      query: '',
      topics: [],
      sort: 'played',
      withDefinitions: false,
      kidFriendly: false,
      offset: 0,
    }).catch(() => undefined)
    expect(sent().headers.has('X-Device')).toBe(false)
  })
})

const DEVELOPER_KEY = 'developer-key-long-enough-for-the-server-to-take'

describe('the developer', () => {
  test('sends the saved key when reading a pack as the developer, so a hidden pack can be read', async () => {
    saveAdminKey(DEVELOPER_KEY)
    await getCommunityPack('p1', null, undefined, true).catch(() => undefined)
    expect(sent().headers.get('Authorization')).toBe(`Bearer ${DEVELOPER_KEY}`)
    fetchMock.mockClear()
    await getCommunityPack('p1').catch(() => undefined)
    expect(sent().headers.has('Authorization')).toBe(false)
  })

  test('sends the version it looked at with a decision', async () => {
    saveAdminKey(DEVELOPER_KEY)
    await reviewCommunityPack('p1', 'restore', 1_765_000_000_000).catch(
      () => undefined,
    )
    expect(sent().body).toEqual({
      action: 'restore',
      updatedAt: 1_765_000_000_000,
    })
    expect(sent().headers.get('Authorization')).toBe(`Bearer ${DEVELOPER_KEY}`)
  })

  test('a pack changed since the list was loaded shows the server’s own words', async () => {
    const message =
      'The maker changed this pack after you loaded the list. Look at it again before you decide.'
    answer(409, { error: message, code: 'CHANGED' })
    await expect(reviewCommunityPack('p1', 'restore', 1)).rejects.toMatchObject(
      { message, code: 'CHANGED', status: 409 },
    )
  })
})

describe('server messages', () => {
  test('a pause shows the server’s own words', async () => {
    answer(503, { error: WRITES_PAUSED_MESSAGE, code: 'WRITES_PAUSED' })
    const failure = await shareCommunityPack(DRAFT, null).catch(
      (caught: unknown) => caught,
    )
    expect(failure).toBeInstanceOf(CommunityError)
    expect(failure).toMatchObject({
      message:
        'Posting, likes and reports are paused for a few minutes. Playing still works.',
      code: 'WRITES_PAUSED',
      status: 503,
    })
  })

  test('a cap shows the server’s own words', async () => {
    const message =
      'So many packs were shared today that sharing is full until tomorrow. Playing still works.'
    answer(429, { error: message, code: 'SHARING_FULL' })
    await expect(shareCommunityPack(DRAFT, null)).rejects.toMatchObject({
      message,
      code: 'SHARING_FULL',
    })
  })
})
