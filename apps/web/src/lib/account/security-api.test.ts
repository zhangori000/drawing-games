import { afterEach, beforeEach, expect, test, vi, type Mock } from 'vitest'

import { DEVICE_HEADER } from '../device-id'
import { installMemoryStorage } from '../testing/memory-storage'
import {
  AccountApiError,
  changePassword,
  getMe,
  getSecurity,
  login,
  logout,
  removeEveryPasskey,
  removePassword,
  signOutOthers,
  signup,
} from './api'

const TOKEN = `ana.${'a'.repeat(32)}`
const SECURITY = {
  methods: { password: true, passkeys: 0, google: false },
  sessionCount: 2,
  freshSignIn: true,
  masterKeySignIn: true,
}
const SESSION = {
  token: TOKEN,
  profile: { accountId: 'ana', username: 'ana', displayName: 'Ana' },
}

let fetchMock: Mock<typeof fetch>

function answer(body: unknown, status = 200): void {
  fetchMock.mockImplementation(
    async () =>
      new Response(status === 204 ? null : JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
  )
}

function sent(index = 0): { url: string; init: RequestInit; headers: Headers } {
  const [url, init = {}] = fetchMock.mock.calls[index] ?? []
  return { url: String(url), init, headers: new Headers(init.headers) }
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

test('every account request carries this browser’s id, the same one each time', async () => {
  answer(SESSION)
  await login({ username: 'ana', password: 'correct horse' })
  answer(SESSION.profile)
  await getMe(TOKEN)
  answer(null, 204)
  await logout(TOKEN)

  const ids = fetchMock.mock.calls.map((_call, index) =>
    sent(index).headers.get(DEVICE_HEADER),
  )
  expect(ids[0]).toMatch(/^[A-Za-z0-9_-]{16,64}$/)
  expect(new Set(ids).size).toBe(1)
})

test('sign-up and sign-in pass the human check token along when given', async () => {
  answer(SESSION)
  await signup({
    username: 'ana_test',
    password: 'correct horse',
    turnstileToken: 'tok-1',
  })
  await login({
    username: 'ana_test',
    password: 'correct horse',
    turnstileToken: 'tok-2',
  })
  expect(JSON.parse(String(sent(0).init.body))).toMatchObject({
    turnstileToken: 'tok-1',
  })
  expect(JSON.parse(String(sent(1).init.body))).toMatchObject({
    turnstileToken: 'tok-2',
  })
})

test('reads the security answer', async () => {
  answer(SECURITY)
  expect(await getSecurity(TOKEN)).toEqual(SECURITY)
  const { url, init, headers } = sent()
  expect(url).toBe('https://rt.example.test/accounts/me/security')
  expect(init.method).toBe('GET')
  expect(headers.get('Authorization')).toBe(`Bearer ${TOKEN}`)
})

test('reads an answer from a server older than the master key as not signed in with it', async () => {
  const older: Partial<typeof SECURITY> = { ...SECURITY }
  delete older.masterKeySignIn
  answer(older)
  expect(await getSecurity(TOKEN)).toEqual({
    ...SECURITY,
    masterKeySignIn: false,
  })
})

test('changing the password sends both passwords as JSON and keeps the new token apart from the view', async () => {
  const NEW_TOKEN = `ana.${'b'.repeat(32)}`
  answer({ ...SECURITY, sessionCount: 1, token: NEW_TOKEN })
  const result = await changePassword(TOKEN, {
    currentPassword: 'sixsix',
    newPassword: 'a much longer one',
  })
  expect(result).toEqual({
    security: { ...SECURITY, sessionCount: 1 },
    token: NEW_TOKEN,
  })
  const { url, init, headers } = sent()
  expect(url).toBe('https://rt.example.test/accounts/me/password')
  expect(init.method).toBe('POST')
  expect(headers.get('Content-Type')).toBe('application/json')
  expect(JSON.parse(String(init.body))).toEqual({
    currentPassword: 'sixsix',
    newPassword: 'a much longer one',
  })
})

test('adding a password to an account without one sends only the new password, and keeps this token', async () => {
  answer(SECURITY)
  const result = await changePassword(TOKEN, {
    newPassword: 'a much longer one',
  })
  expect(result).toEqual({ security: SECURITY })
  expect(JSON.parse(String(sent().init.body))).toEqual({
    newPassword: 'a much longer one',
  })
})

test('the box to remove every other way in goes along, and only with the current password', async () => {
  answer({ ...SECURITY, token: `ana.${'b'.repeat(32)}` })
  await changePassword(TOKEN, {
    currentPassword: 'sixsix',
    newPassword: 'a much longer one',
    removeOtherWaysIn: true,
  })
  expect(JSON.parse(String(sent().init.body))).toEqual({
    currentPassword: 'sixsix',
    newPassword: 'a much longer one',
    removeOtherWaysIn: true,
  })
  await expect(
    changePassword(TOKEN, {
      newPassword: 'a much longer one',
      removeOtherWaysIn: true,
    }),
  ).rejects.toThrow()
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

test('a token in an odd shape is an unexpected answer, never stored', async () => {
  answer({ ...SECURITY, token: 'not a token' })
  await expect(
    changePassword(TOKEN, {
      currentPassword: 'sixsix',
      newPassword: 'a much longer one',
    }),
  ).rejects.toMatchObject({ code: 'INTERNAL' })
})

test('removing the password sends the password typed again', async () => {
  answer({ ...SECURITY, methods: { ...SECURITY.methods, password: false } })
  const result = await removePassword(TOKEN, 'sixsix')
  expect(result.methods.password).toBe(false)
  const { url, init, headers } = sent()
  expect(url).toBe('https://rt.example.test/accounts/me/password')
  expect(init.method).toBe('DELETE')
  expect(headers.get('Content-Type')).toBe('application/json')
  expect(JSON.parse(String(init.body))).toEqual({ currentPassword: 'sixsix' })
  // An empty password never leaves the browser.
  await expect(removePassword(TOKEN, '')).rejects.toThrow()
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

test('removing every passkey answers the new token beside the list and the view', async () => {
  const NEW_TOKEN = `ana.${'b'.repeat(32)}`
  const security = { ...SECURITY, sessionCount: 1 }
  answer({ token: NEW_TOKEN, passkeys: [], security })
  expect(await removeEveryPasskey(TOKEN)).toEqual({
    token: NEW_TOKEN,
    passkeys: [],
    security,
  })
  const { url, init } = sent()
  expect(url).toBe('https://rt.example.test/accounts/passkeys')
  expect(init.method).toBe('DELETE')
  expect(init.body).toBeUndefined()
  answer({ passkeys: [], security })
  await expect(removeEveryPasskey(TOKEN)).rejects.toMatchObject({
    code: 'INTERNAL',
  })
})

test('signing out other devices answers with the security view, even with a field this app does not know', async () => {
  answer({ ...SECURITY, sessionCount: 1, addedElsewhere: [] })
  const result = await signOutOthers(TOKEN)
  expect(result.sessionCount).toBe(1)
  expect(result.methods).toEqual(SECURITY.methods)
})

test('keeps the warning about a short or leaked password from a sign-in', async () => {
  answer({ ...SESSION, passwordWarning: 'too-short' })
  expect(
    (await login({ username: 'ana', password: 'sixsix' })).passwordWarning,
  ).toBe('too-short')
  answer({ ...SESSION, passwordWarning: 'leaked' })
  expect(
    (await login({ username: 'ana', password: 'password123' })).passwordWarning,
  ).toBe('leaked')
  // A warning this web app does not know is dropped, not a failed sign-in.
  answer({ ...SESSION, passwordWarning: 'something-new' })
  const session = await login({ username: 'ana', password: 'x' })
  expect(session.token).toBe(TOKEN)
  expect(session.passwordWarning).toBeUndefined()
})

test('a new password shorter than 8 never leaves the browser', async () => {
  answer(SECURITY)
  await expect(
    changePassword(TOKEN, { currentPassword: 'x', newPassword: 'seven77' }),
  ).rejects.toThrow()
  expect(fetchMock).not.toHaveBeenCalled()
})

test('signing out other devices sends no body', async () => {
  answer({ ...SECURITY, sessionCount: 1 })
  await signOutOthers(TOKEN)
  const { url, init, headers } = sent()
  expect(url).toBe('https://rt.example.test/accounts/me/sign-out-others')
  expect(init.method).toBe('POST')
  expect(init.body).toBeUndefined()
  expect(headers.get('Content-Type')).toBeNull()
})

test('keeps the server’s codes for the new refusals', async () => {
  const cases = [
    ['REAUTH_REQUIRED', 403, () => signOutOthers(TOKEN)],
    ['MASTER_KEY_REQUIRED', 403, () => signOutOthers(TOKEN)],
    [
      'TURNSTILE_REQUIRED',
      403,
      () => login({ username: 'ana', password: 'x' }),
    ],
    [
      'PASSWORD_LEAKED',
      400,
      () =>
        changePassword(TOKEN, {
          currentPassword: 'x',
          newPassword: 'password123',
        }),
    ],
    [
      'WRONG_PASSWORD',
      403,
      () =>
        changePassword(TOKEN, {
          currentPassword: 'x',
          newPassword: 'a much longer one',
        }),
    ],
  ] as const
  for (const [code, status, send] of cases) {
    answer({ code, error: `server says ${code}` }, status)
    const error = await send().catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(AccountApiError)
    expect(error).toMatchObject({
      code,
      status,
      message: `server says ${code}`,
    })
  }
})

test('a password change refused by the account-wide lock shows the server’s plain line', async () => {
  answer(
    {
      code: 'RATE_LIMITED',
      error: 'Too many tries. Wait a few minutes and try again.',
    },
    429,
  )
  await expect(
    changePassword(TOKEN, {
      currentPassword: 'x',
      newPassword: 'a much longer one',
    }),
  ).rejects.toMatchObject({
    code: 'RATE_LIMITED',
    message: 'Too many tries. Wait a few minutes and try again.',
  })
})

test('gives each new refusal plain words when the server sends none', async () => {
  answer({ code: 'PASSWORD_LEAKED' }, 400)
  await expect(
    changePassword(TOKEN, {
      currentPassword: 'x',
      newPassword: 'password123',
    }),
  ).rejects.toThrow(
    'That password has shown up in a data leak. Pick a different one.',
  )
  answer({ code: 'REAUTH_REQUIRED' }, 403)
  await expect(signOutOthers(TOKEN)).rejects.toThrow(
    'For your safety, sign in again to do this.',
  )
  answer({ code: 'MASTER_KEY_REQUIRED' }, 403)
  await expect(signOutOthers(TOKEN)).rejects.toThrow(
    'To do this, sign in again with your password or Google.',
  )
})

test('an odd security answer is an error, not a crash later', async () => {
  answer({ methods: { password: true } })
  await expect(getSecurity(TOKEN)).rejects.toMatchObject({ code: 'INTERNAL' })
})
