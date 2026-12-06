import { afterEach, beforeEach, expect, test, vi, type Mock } from 'vitest'

import {
  changePassword,
  getSecurity,
  linkGoogle,
  listPasskeys,
  login,
  passkeyLogin,
  passkeyLoginOptions,
  passkeyRegistrationOptions,
  registerPasskey,
  removeEveryPasskey,
  removePasskey,
  removePassword,
  renamePasskey,
  signInWithGoogle,
  signOutOthers,
  signup,
  unlinkGoogle,
  updateDisplayName,
} from './account/api'
import {
  changeCommunityPack,
  reportCommunityPack,
  reviewCommunityPack,
  shareCommunityPack,
  stopSharingCommunityPack,
} from './community/api'
import {
  mergeIdeas,
  postComment,
  postIdea,
  setIdeaHidden,
  setLike,
  similarIdeas,
} from './ideas/api'
import { installMemoryStorage } from './testing/memory-storage'

/**
 * The game server refuses bodies that are not JSON, which stops other sites
 * from posting plain text through a visitor's browser. Every request from
 * this app that carries a body must therefore say it is JSON.
 */

const TOKEN = `ana.${'a'.repeat(32)}`
const OWNER_KEY = 'o'.repeat(32)
const DRAFT = {
  title: 'Kitchen things',
  description: '',
  topics: [],
  words: [],
  kidFriendly: true,
  showName: false,
} as never

const GOOGLE = {
  credential: 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxIn0.c2ln',
  nonce: 'n'.repeat(43),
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
}
const ATTESTATION = {
  id: 'Y3JlZA',
  rawId: 'Y3JlZA',
  type: 'public-key',
  response: {
    clientDataJSON: 'eyJ9',
    attestationObject: 'YXR0',
    transports: ['internal'],
  },
  clientExtensionResults: {},
}

let fetchMock: Mock<typeof fetch>

beforeEach(() => {
  installMemoryStorage()
  vi.stubEnv('NEXT_PUBLIC_REALTIME_URL', 'https://rt.example.test')
  fetchMock = vi.fn<typeof fetch>(
    async () =>
      new Response('{}', {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
  )
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const SENDS_A_BODY: ReadonlyArray<readonly [string, () => Promise<unknown>]> = [
  [
    'signup',
    () => signup({ username: 'ana_test', password: 'correct-horse-battery' }),
  ],
  [
    'login',
    () => login({ username: 'ana_test', password: 'correct-horse-battery' }),
  ],
  ['change display name', () => updateDisplayName(TOKEN, 'Ana')],
  [
    'change password',
    () =>
      changePassword(TOKEN, {
        currentPassword: 'x',
        newPassword: 'a much longer one',
      }),
  ],
  [
    'add a password',
    () => changePassword(TOKEN, { newPassword: 'a much longer one' }),
  ],
  [
    'change the password and remove every other way in',
    () =>
      changePassword(TOKEN, {
        currentPassword: 'x',
        newPassword: 'a much longer one',
        removeOtherWaysIn: true,
      }),
  ],
  // Only the password can remove the password, so it goes along (decision t).
  ['remove the password', () => removePassword(TOKEN, 'x')],
  [
    'log in with a passkey',
    () =>
      passkeyLogin({
        challengeId: 'c'.repeat(22),
        credential: ASSERTION,
      } as never),
  ],
  [
    'add a passkey',
    () => registerPasskey(TOKEN, { credential: ATTESTATION } as never),
  ],
  ['rename a passkey', () => renamePasskey(TOKEN, 'p'.repeat(16), 'Laptop')],
  ['sign in with Google', () => signInWithGoogle(GOOGLE)],
  ['link Google', () => linkGoogle(TOKEN, GOOGLE)],
  ['share a pack', () => shareCommunityPack(DRAFT, null)],
  ['change a pack', () => changeCommunityPack('p1', OWNER_KEY, DRAFT, null)],
  ['stop sharing a pack', () => stopSharingCommunityPack('p1', OWNER_KEY)],
  ['report a pack', () => reportCommunityPack('p1', 'spam', '')],
  ['review a pack', () => reviewCommunityPack('p1', 'hide')],
  ['similar ideas', () => similarIdeas('A title', '')],
  ['post an idea', () => postIdea({} as never, null)],
  ['like an idea', () => setLike('i1', true)],
  [
    'post a comment',
    () => postComment('i1', { text: 'Nice', showName: false } as never, null),
  ],
  ['merge ideas', () => mergeIdeas('i1', 'i2')],
  ['hide an idea', () => setIdeaHidden('i1', true)],
]

test.each(SENDS_A_BODY)('%s sends its body as JSON', async (_name, send) => {
  await send().catch(() => undefined)
  // The first call is the one with the body; some helpers read again after.
  const init = fetchMock.mock.calls[0]?.[1]
  expect(typeof init?.body).toBe('string')
  expect(() => JSON.parse(String(init?.body))).not.toThrow()
  expect(new Headers(init?.headers).get('Content-Type')).toBe(
    'application/json',
  )
})

/**
 * Requests without a body send no Content-Type either, so a body-less POST or
 * DELETE stays a simple request the server reads nothing from.
 */
const SENDS_NO_BODY: ReadonlyArray<readonly [string, () => Promise<unknown>]> =
  [
    ['read sign-in methods', () => getSecurity(TOKEN)],
    ['sign out other devices', () => signOutOthers(TOKEN)],
    ['start a passkey log-in', () => passkeyLoginOptions()],
    ['start adding a passkey', () => passkeyRegistrationOptions(TOKEN)],
    ['list passkeys', () => listPasskeys(TOKEN)],
    ['remove a passkey', () => removePasskey(TOKEN, 'p'.repeat(16))],
    ['remove every passkey', () => removeEveryPasskey(TOKEN)],
    ['unlink Google', () => unlinkGoogle(TOKEN)],
  ]

test.each(SENDS_NO_BODY)('%s sends no body', async (_name, send) => {
  await send().catch(() => undefined)
  const init = fetchMock.mock.calls[0]?.[1]
  expect(fetchMock).toHaveBeenCalled()
  expect(init?.body).toBeUndefined()
  expect(new Headers(init?.headers).has('Content-Type')).toBe(false)
})
