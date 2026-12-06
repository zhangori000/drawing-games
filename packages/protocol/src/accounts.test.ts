import { describe, expect, it } from 'vitest'

import {
  ACCOUNT_ERROR_CODES,
  MAX_ACCOUNT_TURNSTILE_TOKEN_LENGTH,
  MAX_PASSKEY_CREDENTIAL_ID_LENGTH,
  MAX_PASSKEY_NICKNAME_LENGTH,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  FRESH_SIGN_IN_MS,
  MAX_GOOGLE_CREDENTIAL_LENGTH,
  MAX_GOOGLE_NONCE_LENGTH,
  MIN_GOOGLE_NONCE_LENGTH,
  PASSKEY_CHALLENGE_TTL_MS,
  accountSecuritySchema,
  changePasswordRequestSchema,
  changePasswordResponseSchema,
  googleLinkResponseSchema,
  googleNeedsUsernameResponseSchema,
  googleSignInRequestSchema,
  isAccountErrorCode,
  loginRequestSchema,
  masterKeyOf,
  passkeyChangeResponseSchema,
  passkeyIdSchema,
  passkeyLoginOptionsResponseSchema,
  passkeyLoginRequestSchema,
  passkeyRegistrationOptionsResponseSchema,
  passkeyRegistrationRequestSchema,
  passwordSchema,
  removeEveryPasskeyResponseSchema,
  removePasswordRequestSchema,
  removePasswordResponseSchema,
  renamePasskeyRequestSchema,
  signOutOthersResponseSchema,
  signupRequestSchema,
  unlinkGoogleResponseSchema,
} from './accounts'

describe('account passwords', () => {
  it('needs at least 8 characters for a new password', () => {
    expect(MIN_PASSWORD_LENGTH).toBe(8)
    expect(passwordSchema.safeParse('1234567').success).toBe(false)
    expect(passwordSchema.safeParse('12345678').success).toBe(true)
    expect(
      passwordSchema.safeParse('x'.repeat(MAX_PASSWORD_LENGTH + 1)).success,
    ).toBe(false)
  })

  it('still lets a password set under the old 6-character rule sign in', () => {
    expect(
      loginRequestSchema.safeParse({ username: 'mina', password: 'sixsix' })
        .success,
    ).toBe(true)
    expect(
      loginRequestSchema.safeParse({ username: 'mina', password: '' }).success,
    ).toBe(false)
  })

  it('checks a change of password: any current password, a new one of 8 or more', () => {
    expect(
      changePasswordRequestSchema.safeParse({
        currentPassword: 'sixsix',
        newPassword: 'a much longer one',
      }).success,
    ).toBe(true)
    expect(
      changePasswordRequestSchema.safeParse({
        currentPassword: 'sixsix',
        newPassword: 'short',
      }).success,
    ).toBe(false)
    expect(
      changePasswordRequestSchema.safeParse({
        currentPassword: '',
        newPassword: 'a much longer one',
      }).success,
    ).toBe(false)
    expect(
      changePasswordRequestSchema.safeParse({
        currentPassword: 'sixsix',
        newPassword: 'a much longer one',
        extra: true,
      }).success,
    ).toBe(false)
  })
})

describe('account Turnstile tokens', () => {
  it('may ride along with a sign-up or a sign-in, within Cloudflare’s length', () => {
    const base = { username: 'mina', password: 'correct horse' }
    expect(signupRequestSchema.safeParse(base).success).toBe(true)
    expect(
      signupRequestSchema.safeParse({ ...base, turnstileToken: 'XXXX.DUMMY' })
        .success,
    ).toBe(true)
    expect(
      loginRequestSchema.safeParse({ ...base, turnstileToken: 'XXXX.DUMMY' })
        .success,
    ).toBe(true)
    for (const turnstileToken of [
      '',
      'x'.repeat(MAX_ACCOUNT_TURNSTILE_TOKEN_LENGTH + 1),
      42,
    ]) {
      expect(
        signupRequestSchema.safeParse({ ...base, turnstileToken }).success,
      ).toBe(false)
      expect(
        loginRequestSchema.safeParse({ ...base, turnstileToken }).success,
      ).toBe(false)
    }
  })
})

describe('account security answers', () => {
  const answer = {
    methods: { password: true, passkeys: 0, google: false },
    sessionCount: 2,
    freshSignIn: true,
    masterKeySignIn: true,
  }

  it('reads the sign-in methods, session count and freshness', () => {
    expect(accountSecuritySchema.parse(answer)).toEqual(answer)
    expect(
      accountSecuritySchema.safeParse({ ...answer, sessionCount: -1 }).success,
    ).toBe(false)
    expect(
      accountSecuritySchema.safeParse({
        ...answer,
        methods: { ...answer.methods, passkeys: 1.5 },
      }).success,
    ).toBe(false)
  })

  it('tolerates fields a newer server adds', () => {
    expect(
      accountSecuritySchema.safeParse({ ...answer, signedInAtMs: 1 }).success,
    ).toBe(true)
  })

  it('reads a server that does not say yet whether this sign-in used the master key as no', () => {
    const { masterKeySignIn: _left, ...older } = answer
    expect(accountSecuritySchema.parse(older)).toEqual({
      ...older,
      masterKeySignIn: false,
    })
    expect(
      accountSecuritySchema.safeParse({ ...answer, masterKeySignIn: 'yes' })
        .success,
    ).toBe(false)
  })

  it('answers a password change and signing out other devices the same way', () => {
    expect(changePasswordResponseSchema.parse(answer)).toEqual(answer)
    expect(signOutOthersResponseSchema.parse(answer)).toEqual(answer)
    expect(
      signOutOthersResponseSchema.safeParse({ methods: answer.methods })
        .success,
    ).toBe(false)
  })

  it('carries the new session token when a password change replaced it', () => {
    const token = `ana.${'t'.repeat(43)}`
    expect(changePasswordResponseSchema.parse({ ...answer, token })).toEqual({
      ...answer,
      token,
    })
    expect(
      changePasswordResponseSchema.safeParse({ ...answer, token: 'not one' })
        .success,
    ).toBe(false)
  })

  it('counts a sign-in as fresh for 10 minutes', () => {
    expect(FRESH_SIGN_IN_MS).toBe(10 * 60 * 1000)
  })
})

describe('the master key (ADR 0015, decision t)', () => {
  it('is the password when there is one, then Google, and none for passkeys alone', () => {
    expect(masterKeyOf({ password: true, passkeys: 2, google: true })).toBe(
      'password',
    )
    expect(masterKeyOf({ password: true, passkeys: 0, google: false })).toBe(
      'password',
    )
    expect(masterKeyOf({ password: false, passkeys: 2, google: true })).toBe(
      'google',
    )
    expect(masterKeyOf({ password: false, passkeys: 3, google: false })).toBe(
      null,
    )
  })

  it('may ride along with a password change, with the current password as the proof', () => {
    const change = { currentPassword: 'sixsix', newPassword: 'a long secret' }
    expect(
      changePasswordRequestSchema.parse({ ...change, removeOtherWaysIn: true }),
    ).toEqual({ ...change, removeOtherWaysIn: true })
    expect(
      changePasswordRequestSchema.safeParse({
        newPassword: 'a long secret',
        removeOtherWaysIn: true,
      }).success,
    ).toBe(false)
    expect(
      changePasswordRequestSchema.safeParse({
        ...change,
        removeOtherWaysIn: 'yes',
      }).success,
    ).toBe(false)
  })

  it('takes the current password, and nothing else, to remove the password', () => {
    expect(
      removePasswordRequestSchema.parse({ currentPassword: 'sixsix' }),
    ).toEqual({ currentPassword: 'sixsix' })
    expect(removePasswordRequestSchema.safeParse({}).success).toBe(false)
    expect(
      removePasswordRequestSchema.safeParse({ currentPassword: '' }).success,
    ).toBe(false)
    expect(
      removePasswordRequestSchema.safeParse({
        currentPassword: 'sixsix',
        extra: 1,
      }).success,
    ).toBe(false)
  })
})

describe('account error codes', () => {
  it('names the codes the web app reacts to', () => {
    for (const code of [
      'TURNSTILE_REQUIRED',
      'REAUTH_REQUIRED',
      'PASSWORD_LEAKED',
      'WRONG_PASSWORD',
      'PASSKEY_FAILED',
      'PASSKEY_IN_USE',
      'LAST_SIGN_IN_METHOD',
      'GOOGLE_FAILED',
      'GOOGLE_IN_USE',
      'MASTER_KEY_REQUIRED',
    ]) {
      expect(ACCOUNT_ERROR_CODES).toContain(code)
      expect(isAccountErrorCode(code)).toBe(true)
    }
    expect(isAccountErrorCode('NOPE')).toBe(false)
    expect(isAccountErrorCode(undefined)).toBe(false)
  })
})

describe('passkey requests', () => {
  const credentialId = 'Q3JlZGVudGlhbElk'
  const registration = {
    id: credentialId,
    rawId: credentialId,
    type: 'public-key',
    response: {
      clientDataJSON: 'eyJ0eXBlIjoid2ViYXV0aG4uY3JlYXRlIn0',
      attestationObject: 'o2NmbXRkbm9uZQ',
      transports: ['internal', 'hybrid'],
    },
    authenticatorAttachment: 'platform',
    clientExtensionResults: { credProps: { rk: true } },
  }
  const assertion = {
    id: credentialId,
    rawId: credentialId,
    type: 'public-key',
    response: {
      clientDataJSON: 'eyJ0eXBlIjoid2ViYXV0aG4uZ2V0In0',
      authenticatorData: 'SZYN5YgOjGh0NBcPZHZgW4_krrmihjLHmVzzuoMdl2M',
      signature: 'MEUCIQ',
      userHandle: 'dXNlci1pZA',
    },
    clientExtensionResults: {},
  }

  it('accepts what a browser sends and drops the fields it does not need', () => {
    const parsed = passkeyRegistrationRequestSchema.parse({
      credential: {
        ...registration,
        response: { ...registration.response, publicKeyAlgorithm: -7 },
      },
      nickname: '  iPhone  ',
    })
    expect(parsed.nickname).toBe('iPhone')
    expect(parsed.credential.response).not.toHaveProperty('publicKeyAlgorithm')
    expect(parsed.credential).not.toHaveProperty('clientExtensionResults')
    expect(
      passkeyRegistrationRequestSchema.safeParse({ credential: registration })
        .success,
    ).toBe(true)
  })

  it('reads a sign-in with or without a user handle', () => {
    const challengeId = 'c'.repeat(22)
    expect(
      passkeyLoginRequestSchema.safeParse({
        challengeId,
        credential: assertion,
      }).success,
    ).toBe(true)
    for (const userHandle of [null, undefined]) {
      expect(
        passkeyLoginRequestSchema.safeParse({
          challengeId,
          credential: {
            ...assertion,
            response: { ...assertion.response, userHandle },
          },
        }).success,
      ).toBe(true)
    }
  })

  it('refuses credential ids and challenges that are not plain base64url', () => {
    for (const id of [
      '',
      'has spaces',
      'pad==',
      'x'.repeat(MAX_PASSKEY_CREDENTIAL_ID_LENGTH + 1),
    ]) {
      expect(
        passkeyLoginRequestSchema.safeParse({
          challengeId: 'c'.repeat(22),
          credential: { ...assertion, id, rawId: id },
        }).success,
      ).toBe(false)
    }
    for (const challengeId of ['short', 'c'.repeat(65), 'c'.repeat(21) + '/']) {
      expect(
        passkeyLoginRequestSchema.safeParse({
          challengeId,
          credential: assertion,
        }).success,
      ).toBe(false)
    }
    expect(
      passkeyLoginRequestSchema.safeParse({
        challengeId: 'c'.repeat(22),
        credential: { ...assertion, type: 'password' },
      }).success,
    ).toBe(false)
  })

  it('keeps nicknames short and visible, and refuses unknown fields', () => {
    expect(
      renamePasskeyRequestSchema.safeParse({ nickname: 'Work laptop' }).success,
    ).toBe(true)
    expect(
      renamePasskeyRequestSchema.safeParse({ nickname: '   ' }).success,
    ).toBe(false)
    expect(
      renamePasskeyRequestSchema.safeParse({
        nickname: 'n'.repeat(MAX_PASSKEY_NICKNAME_LENGTH + 1),
      }).success,
    ).toBe(false)
    expect(
      renamePasskeyRequestSchema.safeParse({ nickname: 'Phone', extra: 1 })
        .success,
    ).toBe(false)
  })

  it('names passkeys by a short id of the account, not the credential id', () => {
    expect(passkeyIdSchema.safeParse('a'.repeat(16)).success).toBe(true)
    expect(passkeyIdSchema.safeParse('a'.repeat(15)).success).toBe(false)
    expect(passkeyIdSchema.safeParse(credentialId + '!').success).toBe(false)
  })

  it('gives a challenge five minutes', () => {
    expect(PASSKEY_CHALLENGE_TTL_MS).toBe(5 * 60 * 1000)
  })
})

describe('passkey answers', () => {
  const security = {
    methods: { password: false, passkeys: 1, google: false },
    sessionCount: 1,
    freshSignIn: true,
    masterKeySignIn: false,
  }
  const passkey = {
    id: 'p'.repeat(16),
    nickname: 'iPhone',
    createdAtMs: 1,
    lastUsedAtMs: null,
    backedUp: true,
  }

  it('reads options for the browser loosely, keeping what the browser needs', () => {
    const options = {
      challenge: 'abc',
      rp: { name: 'Dual Draw', id: 'drawing-games.vercel.app' },
      user: { id: 'dXNlcg', name: 'mina', displayName: 'Mina' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
      authenticatorSelection: { residentKey: 'required' },
    }
    expect(
      passkeyRegistrationOptionsResponseSchema.parse({ options }).options,
    ).toEqual(options)
    expect(
      passkeyLoginOptionsResponseSchema.parse({
        challengeId: 'c'.repeat(22),
        options: { challenge: 'abc', allowCredentials: [] },
      }).options,
    ).toEqual({ challenge: 'abc', allowCredentials: [] })
  })

  it('reads a passkey change with the account security after it', () => {
    expect(
      passkeyChangeResponseSchema.parse({ passkeys: [passkey], security }),
    ).toEqual({ passkeys: [passkey], security })
    expect(removePasswordResponseSchema.parse(security)).toEqual(security)
    expect(
      passkeyChangeResponseSchema.safeParse({ passkeys: [passkey] }).success,
    ).toBe(false)
  })

  it('answers removing every passkey with the session’s new token', () => {
    const token = `ana.${'t'.repeat(43)}`
    const removed = { token, passkeys: [], security }
    expect(removeEveryPasskeyResponseSchema.parse(removed)).toEqual(removed)
    expect(
      removeEveryPasskeyResponseSchema.safeParse({ passkeys: [], security })
        .success,
    ).toBe(false)
  })
})

describe('Sign in with Google requests', () => {
  const credential = 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJl'
  const nonce = 'n'.repeat(43)

  it('signs in with a token and the nonce this browser made', () => {
    expect(googleSignInRequestSchema.parse({ credential, nonce })).toEqual({
      credential,
      nonce,
    })
  })

  it('makes an account with a username, using the sign-up rules', () => {
    expect(
      googleSignInRequestSchema.parse({
        credential,
        nonce,
        username: ' Mina_7 ',
      }).username,
    ).toBe('mina_7')
    expect(
      googleSignInRequestSchema.safeParse({ credential, nonce, username: 'no' })
        .success,
    ).toBe(false)
  })

  it('carries the quick human check’s token for a new account, within Turnstile’s length', () => {
    expect(
      googleSignInRequestSchema.parse({
        credential,
        nonce,
        username: 'mina_7',
        turnstileToken: 'token-from-the-widget',
      }).turnstileToken,
    ).toBe('token-from-the-widget')
    for (const turnstileToken of [
      '',
      't'.repeat(MAX_ACCOUNT_TURNSTILE_TOKEN_LENGTH + 1),
    ]) {
      expect(
        googleSignInRequestSchema.safeParse({
          credential,
          nonce,
          username: 'mina_7',
          turnstileToken,
        }).success,
      ).toBe(false)
    }
  })

  it('links to the signed-in account, but never links and picks a name at once', () => {
    expect(
      googleSignInRequestSchema.parse({ credential, nonce, link: true }).link,
    ).toBe(true)
    expect(
      googleSignInRequestSchema.safeParse({
        credential,
        nonce,
        link: true,
        username: 'mina',
      }).success,
    ).toBe(false)
  })

  it('refuses tokens that are not three base64url parts, or too long', () => {
    for (const bad of [
      'not-a-token',
      'a.b',
      'a.b.c.d',
      'a.b.c d',
      `${'a'.repeat(MAX_GOOGLE_CREDENTIAL_LENGTH)}.b.c`,
    ]) {
      expect(
        googleSignInRequestSchema.safeParse({ credential: bad, nonce }).success,
      ).toBe(false)
    }
  })

  it('needs a long random nonce of plain base64url characters', () => {
    const accepts = (value: string) =>
      googleSignInRequestSchema.safeParse({ credential, nonce: value }).success
    expect(accepts('a'.repeat(MIN_GOOGLE_NONCE_LENGTH))).toBe(true)
    expect(accepts('a'.repeat(MIN_GOOGLE_NONCE_LENGTH - 1))).toBe(false)
    expect(accepts('a'.repeat(MAX_GOOGLE_NONCE_LENGTH + 1))).toBe(false)
    expect(accepts(`${'a'.repeat(30)}=`)).toBe(false)
  })

  it('refuses fields it does not know, such as an email', () => {
    expect(
      googleSignInRequestSchema.safeParse({
        credential,
        nonce,
        email: 'mina@example.com',
      }).success,
    ).toBe(false)
  })
})

describe('Sign in with Google answers', () => {
  const security = {
    methods: { password: false, passkeys: 0, google: true },
    sessionCount: 1,
    freshSignIn: true,
    masterKeySignIn: true,
  }

  it('asks for a username only with a plain true', () => {
    expect(
      googleNeedsUsernameResponseSchema.parse({ needsUsername: true }),
    ).toEqual({ needsUsername: true })
    expect(
      googleNeedsUsernameResponseSchema.safeParse({ needsUsername: false })
        .success,
    ).toBe(false)
  })

  it('answers linking and unlinking with the account security after it', () => {
    expect(googleLinkResponseSchema.parse({ security })).toEqual({ security })
    expect(unlinkGoogleResponseSchema.parse(security)).toEqual(security)
    expect(googleLinkResponseSchema.safeParse(security).success).toBe(false)
  })
})
