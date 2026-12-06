import { WRITES_PAUSED_MESSAGE } from '@drawing-games/protocol'
import { afterEach, beforeEach, expect, test, vi, type Mock } from 'vitest'

import { installMemoryStorage } from '../testing/memory-storage'
import { IdeasApiError, ideasErrorMessage, postIdea } from './api'

let fetchMock: Mock<typeof fetch>

function answer(status: number, body: unknown): void {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

const DRAFT = {
  id: 'abcdefgh12345678',
  title: 'Bigger brushes',
  details: '',
  topic: 'drawing',
  showName: false,
} as const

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

test('a new idea carries the quick human check token', async () => {
  await postIdea({ ...DRAFT, turnstileToken: 'token-1' } as never, null).catch(
    () => undefined,
  )
  const init = fetchMock.mock.calls[0]?.[1]
  expect(JSON.parse(String(init?.body))).toMatchObject({
    turnstileToken: 'token-1',
  })
})

test('a pause shows the server’s own words', async () => {
  answer(503, { error: WRITES_PAUSED_MESSAGE, code: 'WRITES_PAUSED' })
  const failure = await postIdea(DRAFT as never, null).catch(
    (caught: unknown) => caught,
  )
  expect(failure).toBeInstanceOf(IdeasApiError)
  expect(failure).toMatchObject({ code: 'WRITES_PAUSED', status: 503 })
  expect(ideasErrorMessage(failure)).toBe(
    'Posting, likes and reports are paused for a few minutes. Playing still works.',
  )
})

test('a failed check keeps its own code, so the form can say so plainly', async () => {
  answer(403, {
    error: 'We couldn’t check that you’re a person. Try again.',
    code: 'TURNSTILE_REQUIRED',
  })
  await expect(postIdea(DRAFT as never, null)).rejects.toMatchObject({
    code: 'TURNSTILE_REQUIRED',
    message: 'We couldn’t check that you’re a person. Try again.',
  })
})
