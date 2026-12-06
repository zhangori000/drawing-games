import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from 'vitest'

import { saveAdminKey } from '../admin-key'
import { installMemoryStorage } from '../testing/memory-storage'
import { LoadApiError, getLoadReport, sendTestAlert } from './api'
import { serverAnswer } from './test-report'

let fetchMock: Mock<typeof fetch>

function answer(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

beforeEach(() => {
  installMemoryStorage()
  vi.stubEnv('NEXT_PUBLIC_REALTIME_URL', 'https://rt.example.test')
  fetchMock = vi.fn<typeof fetch>(async () => answer(serverAnswer()))
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('getLoadReport', () => {
  it('asks /admin/load with the saved developer key and no body', async () => {
    saveAdminKey('a-developer-key-for-tests-long-enough-to-send')
    const report = await getLoadReport()

    expect(report.objects[0]?.label).toBe('Community library')
    const [url, init] = fetchMock.mock.calls[0] ?? []
    expect(url).toBe('https://rt.example.test/admin/load')
    expect(init?.method).toBe('GET')
    expect(init?.body).toBeUndefined()
    expect(init?.headers).toEqual({
      Accept: 'application/json',
      Authorization: 'Bearer a-developer-key-for-tests-long-enough-to-send',
    })
  })

  it('reports a refused key as 404, a busy server in plain words, and a strange answer', async () => {
    fetchMock.mockResolvedValueOnce(answer({ error: 'Not found' }, 404))
    await expect(getLoadReport()).rejects.toMatchObject({
      name: 'LoadApiError',
      status: 404,
    })

    fetchMock.mockResolvedValueOnce(
      answer({ error: 'Too many requests.', code: 'RATE_LIMITED' }, 429),
    )
    await expect(getLoadReport()).rejects.toMatchObject({
      status: 429,
      message: 'Too many checks. Try again in a moment.',
    })

    fetchMock.mockResolvedValueOnce(answer({ objects: 'none' }))
    await expect(getLoadReport()).rejects.toMatchObject({
      message: 'The game server sent something unexpected.',
    })

    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    const offline = await getLoadReport().catch((error: unknown) => error)
    expect(offline).toBeInstanceOf(LoadApiError)
    expect((offline as LoadApiError).status).toBeNull()
  })
})

describe('sendTestAlert', () => {
  it('posts with no body, so it needs no Content-Type', async () => {
    fetchMock.mockResolvedValueOnce(
      answer({ configured: true, service: 'ntfy', delivered: true }),
    )
    expect(await sendTestAlert()).toEqual({
      configured: true,
      service: 'ntfy',
      delivered: true,
    })
    const [url, init] = fetchMock.mock.calls[0] ?? []
    expect(url).toBe('https://rt.example.test/admin/load/test-alert')
    expect(init?.method).toBe('POST')
    expect(init?.body).toBeUndefined()
    expect(init?.headers).not.toHaveProperty('Content-Type')
  })
})
