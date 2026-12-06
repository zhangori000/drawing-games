import { afterEach, beforeEach, expect, test, vi, type Mock } from 'vitest'

import { installMemoryStorage } from '../testing/memory-storage'
import {
  AccountApiError,
  listPasskeys,
  passkeyLogin,
  passkeyLoginOptions,
  passkeyRegistrationOptions,
  registerPasskey,
  removeEveryPasskey,
  removePasskey,
  removePassword,
  renamePasskey,
} from './api'
import {
  createPasskey,
  PasskeyPromptError,
  passkeysSupported,
  signInAgainWithPasskeyOf,
  signInWithPasskey,
} from './passkeys'

const browser = vi.hoisted(() => ({
  startAuthentication: vi.fn(),
  startRegistration: vi.fn(),
}))

vi.mock('@simplewebauthn/browser', () => browser)

const TOKEN = `ana.${'a'.repeat(32)}`
const CHALLENGE_ID = 'c'.repeat(22)
const SECURITY = {
  methods: { password: true, passkeys: 1, google: false },
  sessionCount: 1,
  freshSignIn: true,
  masterKeySignIn: true,
}
const PASSKEY = {
  id: 'p'.repeat(16),
  nickname: 'iPhone',
  createdAtMs: 1,
  lastUsedAtMs: null,
  backedUp: true,
}
const CHANGE = { passkeys: [PASSKEY], security: SECURITY }
const SESSION = {
  token: TOKEN,
  profile: { accountId: 'ana', username: 'ana', displayName: 'Ana' },
}
const ASSERTION = {
  id: 'Y3JlZA',
  rawId: 'Y3JlZA',
  type: 'public-key',
  response: {
    clientDataJSON: 'eyJ9',
    authenticatorData: 'YXV0aA',
    signature: 'c2ln',
    userHandle: 'dXNlcg',
  },
  clientExtensionResults: {},
  authenticatorAttachment: 'platform',
}
const ATTESTATION = {
  id: 'Y3JlZA',
  rawId: 'Y3JlZA',
  type: 'public-key',
  response: {
    clientDataJSON: 'eyJ9',
    attestationObject: 'YXR0',
    transports: ['internal'],
    publicKeyAlgorithm: -7,
  },
  clientExtensionResults: { credProps: { rk: true } },
  authenticatorAttachment: 'platform',
}
const CREATION_OPTIONS = {
  challenge: 'Y2hhbA',
  rp: { name: 'Dual Draw', id: 'drawing-games.vercel.app' },
  user: { id: 'dXNlcg', name: 'ana', displayName: 'Ana' },
  pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
}

let fetchMock: Mock<typeof fetch>

function answerInTurn(...bodies: readonly [unknown, number][]): void {
  for (const [body, status] of bodies) {
    fetchMock.mockImplementationOnce(
      async () =>
        new Response(JSON.stringify(body), {
          status,
          headers: { 'Content-Type': 'application/json' },
        }),
    )
  }
}

function sent(index = 0): {
  url: string
  method: string | undefined
  headers: Headers
  body: unknown
} {
  const [url, init = {}] = fetchMock.mock.calls[index] ?? []
  return {
    url: String(url),
    method: init.method,
    headers: new Headers(init.headers),
    body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body,
  }
}

beforeEach(() => {
  installMemoryStorage()
  vi.stubEnv('NEXT_PUBLIC_REALTIME_URL', 'https://rt.example.test')
  fetchMock = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', fetchMock)
  browser.startAuthentication.mockReset()
  browser.startRegistration.mockReset()
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

test('requests without a body send no Content-Type, and every body is JSON', async () => {
  answerInTurn(
    [{ challengeId: CHALLENGE_ID, options: { challenge: 'x' } }, 200],
    [{ options: CREATION_OPTIONS }, 200],
    [{ passkeys: [PASSKEY] }, 200],
    [CHANGE, 200],
    [{ ...CHANGE, passkeys: [], token: SESSION.token }, 200],
    [SECURITY, 200],
    [SESSION, 200],
    [CHANGE, 201],
    [CHANGE, 200],
  )
  await passkeyLoginOptions()
  await passkeyRegistrationOptions(TOKEN)
  await listPasskeys(TOKEN)
  await removePasskey(TOKEN, PASSKEY.id)
  await removeEveryPasskey(TOKEN)
  await removePassword(TOKEN, 'correct horse')
  await passkeyLogin({
    challengeId: CHALLENGE_ID,
    credential: ASSERTION,
  } as never)
  await registerPasskey(TOKEN, { credential: ATTESTATION } as never)
  await renamePasskey(TOKEN, PASSKEY.id, '  Work laptop ')

  const calls = fetchMock.mock.calls.map((_call, index) => sent(index))
  expect(calls.map(({ method, url }) => `${method} ${url}`)).toEqual([
    'POST https://rt.example.test/accounts/passkeys/login/options',
    'POST https://rt.example.test/accounts/passkeys/register/options',
    'GET https://rt.example.test/accounts/passkeys',
    `DELETE https://rt.example.test/accounts/passkeys/${PASSKEY.id}`,
    'DELETE https://rt.example.test/accounts/passkeys',
    'DELETE https://rt.example.test/accounts/me/password',
    'POST https://rt.example.test/accounts/passkeys/login/verify',
    'POST https://rt.example.test/accounts/passkeys/register/verify',
    `PATCH https://rt.example.test/accounts/passkeys/${PASSKEY.id}`,
  ])
  for (const call of calls.slice(0, 5)) {
    expect(call.headers.has('Content-Type')).toBe(false)
    expect(call.body).toBeUndefined()
  }
  for (const call of calls.slice(5)) {
    expect(call.headers.get('Content-Type')).toBe('application/json')
  }
  expect(calls[1]?.headers.get('Authorization')).toBe(`Bearer ${TOKEN}`)
  expect(calls[0]?.headers.has('Authorization')).toBe(false)
  // Only the password can remove the password, so it goes along (decision t).
  expect(calls[5]?.body).toEqual({ currentPassword: 'correct horse' })
  expect(calls[8]?.body).toEqual({ nickname: 'Work laptop' })
})

test('a sign-in sends the challenge id back with only the fields the server reads', async () => {
  answerInTurn(
    [
      {
        challengeId: CHALLENGE_ID,
        options: { challenge: 'abc', allowCredentials: [] },
      },
      200,
    ],
    [SESSION, 200],
  )
  browser.startAuthentication.mockResolvedValue(ASSERTION)

  const session = await signInWithPasskey()

  expect(session.token).toBe(TOKEN)
  expect(browser.startAuthentication).toHaveBeenCalledWith({
    optionsJSON: { challenge: 'abc', allowCredentials: [] },
  })
  expect(sent(1).body).toEqual({
    challengeId: CHALLENGE_ID,
    credential: {
      id: ASSERTION.id,
      rawId: ASSERTION.rawId,
      type: 'public-key',
      response: ASSERTION.response,
      authenticatorAttachment: 'platform',
    },
  })
})

test('signing in again refuses a passkey of another account and signs that session out', async () => {
  const otherToken = `bea.${'b'.repeat(32)}`
  answerInTurn(
    [{ challengeId: CHALLENGE_ID, options: { challenge: 'abc' } }, 200],
    [{ ...SESSION, token: otherToken }, 200],
  )
  fetchMock.mockImplementationOnce(
    async () => new Response(null, { status: 204 }),
  )
  browser.startAuthentication.mockResolvedValue(ASSERTION)

  const failure = await signInAgainWithPasskeyOf('ana').catch(
    (error: unknown) => error,
  )

  expect(failure).toBeInstanceOf(AccountApiError)
  expect((failure as AccountApiError).message).toBe(
    'That passkey is for a different account. Pick the one for @ana.',
  )
  expect(`${sent(2).method} ${sent(2).url}`).toBe(
    'DELETE https://rt.example.test/accounts/session',
  )
  expect(sent(2).headers.get('Authorization')).toBe(`Bearer ${otherToken}`)

  answerInTurn(
    [{ challengeId: CHALLENGE_ID, options: { challenge: 'def' } }, 200],
    [SESSION, 200],
  )
  const same = await signInAgainWithPasskeyOf('ana')
  expect(same.token).toBe(TOKEN)
  expect(fetchMock).toHaveBeenCalledTimes(5)
})

test('adding a passkey names it after this device', async () => {
  vi.stubGlobal('navigator', {
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
  })
  answerInTurn([{ options: CREATION_OPTIONS }, 200], [CHANGE, 201])
  browser.startRegistration.mockResolvedValue(ATTESTATION)

  const change = await createPasskey(TOKEN)

  expect(change.passkeys).toEqual([PASSKEY])
  expect(browser.startRegistration).toHaveBeenCalledWith({
    optionsJSON: CREATION_OPTIONS,
  })
  const body = sent(1).body as { nickname: string; credential: object }
  expect(body.nickname).toBe('iPhone')
  expect(body.credential).not.toHaveProperty('clientExtensionResults')
})

test('a closed passkey prompt sends nothing to the server', async () => {
  answerInTurn([
    { challengeId: CHALLENGE_ID, options: { challenge: 'abc' } },
    200,
  ])
  const closed = new Error('The operation either timed out or was not allowed.')
  closed.name = 'NotAllowedError'
  browser.startAuthentication.mockRejectedValue(closed)

  const failure = await signInWithPasskey().catch((error: unknown) => error)

  expect(failure).toBeInstanceOf(PasskeyPromptError)
  expect((failure as PasskeyPromptError).problem).toBe('cancelled')
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

test('server refusals keep their codes for the page to act on', async () => {
  answerInTurn([
    {
      error: 'For your safety, sign in again to do this.',
      code: 'REAUTH_REQUIRED',
    },
    403,
  ])
  const failure = await passkeyRegistrationOptions(TOKEN).catch(
    (error: unknown) => error,
  )
  expect(failure).toBeInstanceOf(AccountApiError)
  expect((failure as AccountApiError).code).toBe('REAUTH_REQUIRED')

  answerInTurn([{ error: 'In use', code: 'PASSKEY_IN_USE' }, 409])
  const inUse = await registerPasskey(TOKEN, {
    credential: ATTESTATION,
  } as never).catch((error: unknown) => error)
  expect((inUse as AccountApiError).code).toBe('PASSKEY_IN_USE')

  answerInTurn([{}, 409])
  const unnamed = await removePasskey(TOKEN, PASSKEY.id).catch(
    (error: unknown) => error,
  )
  expect((unnamed as AccountApiError).status).toBe(409)
})

test('passkey buttons stay hidden where the browser has no passkeys', () => {
  vi.stubEnv('NEXT_PUBLIC_PASSKEYS', 'on')
  expect(passkeysSupported()).toBe(false)
  vi.stubGlobal('window', {})
  expect(passkeysSupported()).toBe(false)
  vi.stubGlobal('window', {
    PublicKeyCredential: function PublicKeyCredential() {},
  })
  expect(passkeysSupported()).toBe(true)
})
