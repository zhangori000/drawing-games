import { afterEach, beforeEach, expect, test, vi, type Mock } from 'vitest'

import { installMemoryStorage } from '../testing/memory-storage'
import {
  AccountApiError,
  linkGoogle,
  signInWithGoogle,
  unlinkGoogle,
} from './api'
import { signInAgainWithGoogleOf } from './google-sign-in'

const TOKEN = `ana.${'a'.repeat(32)}`
const OTHER_TOKEN = `bob.${'b'.repeat(32)}`
const GOOGLE = {
  credential: 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxIn0.c2ln',
  nonce: 'n'.repeat(43),
}
const SECURITY = {
  methods: { password: true, passkeys: 0, google: true },
  sessionCount: 1,
  freshSignIn: true,
  masterKeySignIn: true,
}
const PROFILE = { accountId: 'ana', username: 'ana', displayName: 'ana' }

let fetchMock: Mock<typeof fetch>

function answer(...bodies: ReadonlyArray<readonly [unknown, number?]>): void {
  for (const [body, status = 200] of bodies) {
    fetchMock.mockImplementationOnce(
      async () =>
        new Response(status === 204 ? null : JSON.stringify(body), {
          status,
          headers: { 'Content-Type': 'application/json' },
        }),
    )
  }
}

function sent(index = 0) {
  const [url, init = {}] = fetchMock.mock.calls[index] ?? []
  return {
    url: String(url),
    init,
    headers: new Headers(init.headers),
    body:
      typeof init.body === 'string'
        ? (JSON.parse(init.body) as unknown)
        : init.body,
  }
}

beforeEach(() => {
  installMemoryStorage()
  vi.stubEnv('NEXT_PUBLIC_REALTIME_URL', 'https://rt.example.test')
  fetchMock = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

test('sends Google’s token and the nonce as JSON, with no session', async () => {
  answer([{ token: TOKEN, profile: PROFILE }])
  const result = await signInWithGoogle(GOOGLE)

  expect(result).toEqual({
    kind: 'signed-in',
    session: { token: TOKEN, profile: expect.objectContaining(PROFILE) },
  })
  const request = sent()
  expect(request.url).toBe('https://rt.example.test/accounts/google')
  expect(request.init.method).toBe('POST')
  expect(request.headers.get('Content-Type')).toBe('application/json')
  expect(request.headers.get('Authorization')).toBeNull()
  expect(request.body).toEqual(GOOGLE)
})

test('reports a Google account no account knows, so the page can ask for a username', async () => {
  answer([{ needsUsername: true }])
  expect(await signInWithGoogle(GOOGLE)).toEqual({ kind: 'needs-username' })
})

test('makes an account when a username comes along', async () => {
  answer([{ token: TOKEN, profile: PROFILE }, 201])
  const result = await signInWithGoogle({ ...GOOGLE, username: ' Ana ' })

  expect(result.kind).toBe('signed-in')
  expect(sent().body).toEqual({ ...GOOGLE, username: 'ana' })
})

test('sends the quick human check’s token with a new account, like any sign-up', async () => {
  answer([{ token: TOKEN, profile: PROFILE }, 201])
  await signInWithGoogle({
    ...GOOGLE,
    username: 'ana',
    turnstileToken: 'from-the-widget',
  })

  expect(sent().body).toEqual({
    ...GOOGLE,
    username: 'ana',
    turnstileToken: 'from-the-widget',
  })
})

test('says why Google’s sign-in was refused', async () => {
  answer([
    { code: 'GOOGLE_FAILED', error: 'Google couldn’t confirm it’s you.' },
    400,
  ])
  const failure = await signInWithGoogle(GOOGLE).catch(
    (error: unknown) => error,
  )
  expect(failure).toBeInstanceOf(AccountApiError)
  expect(failure).toMatchObject({ code: 'GOOGLE_FAILED', status: 400 })

  answer([{}, 409])
  await expect(linkGoogle(TOKEN, GOOGLE)).rejects.toMatchObject({
    code: 'USERNAME_TAKEN',
  })
  answer([{ code: 'GOOGLE_IN_USE' }, 409])
  await expect(linkGoogle(TOKEN, GOOGLE)).rejects.toMatchObject({
    code: 'GOOGLE_IN_USE',
    message: 'That Google account is linked to a different account.',
  })
})

test('links with this session and answers the account security', async () => {
  answer([{ security: SECURITY }])
  expect(await linkGoogle(TOKEN, GOOGLE)).toEqual(SECURITY)

  const request = sent()
  expect(request.url).toBe('https://rt.example.test/accounts/google')
  expect(request.headers.get('Authorization')).toBe(`Bearer ${TOKEN}`)
  expect(request.headers.get('Content-Type')).toBe('application/json')
  expect(request.body).toEqual({ ...GOOGLE, link: true })
})

test('unlinks with no body, so it needs no Content-Type', async () => {
  answer([{ ...SECURITY, methods: { ...SECURITY.methods, google: false } }])
  expect((await unlinkGoogle(TOKEN)).methods.google).toBe(false)

  const request = sent()
  expect(request.url).toBe('https://rt.example.test/accounts/me/google')
  expect(request.init.method).toBe('DELETE')
  expect(request.init.body).toBeUndefined()
  expect(request.headers.get('Content-Type')).toBeNull()
  expect(request.headers.get('Authorization')).toBe(`Bearer ${TOKEN}`)
})

test('refuses to send a token that is not one, or a nonce that is too short', async () => {
  await expect(
    signInWithGoogle({ credential: 'nope', nonce: GOOGLE.nonce }),
  ).rejects.toThrow()
  await expect(
    signInWithGoogle({ credential: GOOGLE.credential, nonce: 'short' }),
  ).rejects.toThrow()
  expect(fetchMock).not.toHaveBeenCalled()
})

test('signing in again keeps a session of this same account', async () => {
  answer([{ token: TOKEN, profile: PROFILE }])
  expect((await signInAgainWithGoogleOf('ana', GOOGLE)).token).toBe(TOKEN)
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

test('signing in again with another account’s Google signs that session out and refuses', async () => {
  answer(
    [
      {
        token: OTHER_TOKEN,
        profile: { ...PROFILE, accountId: 'bob', username: 'bob' },
      },
    ],
    [null, 204],
  )
  await expect(signInAgainWithGoogleOf('ana', GOOGLE)).rejects.toMatchObject({
    code: 'GOOGLE_IN_USE',
    message: expect.stringContaining('@ana'),
  })
  const logout = sent(1)
  expect(logout.url).toBe('https://rt.example.test/accounts/session')
  expect(logout.init.method).toBe('DELETE')
  expect(logout.headers.get('Authorization')).toBe(`Bearer ${OTHER_TOKEN}`)
})

test('signing in again with a Google account no account knows makes nothing', async () => {
  answer([{ needsUsername: true }])
  await expect(signInAgainWithGoogleOf('ana', GOOGLE)).rejects.toMatchObject({
    code: 'GOOGLE_FAILED',
    message: expect.stringContaining('@ana'),
  })
  expect(fetchMock).toHaveBeenCalledTimes(1)
})
