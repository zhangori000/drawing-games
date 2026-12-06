import type { AccountProfileView } from '@drawing-games/game-core'
import {
  ACCOUNT_TOKEN_PATTERN,
  accountSecuritySchema,
  changePasswordRequestSchema,
  changePasswordResponseSchema,
  googleLinkResponseSchema,
  googleNeedsUsernameResponseSchema,
  googleSignInRequestSchema,
  isAccountErrorCode,
  loginRequestSchema,
  passkeyChangeResponseSchema,
  passkeyListResponseSchema,
  passkeyLoginOptionsResponseSchema,
  passkeyLoginRequestSchema,
  passkeyRegistrationOptionsResponseSchema,
  passkeyRegistrationRequestSchema,
  passwordWarningSchema,
  removeEveryPasskeyResponseSchema,
  removePasswordRequestSchema,
  removePasswordResponseSchema,
  renamePasskeyRequestSchema,
  signOutOthersResponseSchema,
  signupRequestSchema,
  unlinkGoogleResponseSchema,
  updateProfileRequestSchema,
  type AccountErrorBody,
  type AccountSecurityView,
  type ChangePasswordRequest,
  type LoginRequest,
  type PasskeyChangeResponse,
  type PasskeyLoginOptionsResponse,
  type PasskeyLoginRequest,
  type PasskeyRegistrationOptionsResponse,
  type PasskeyRegistrationRequest,
  type PasskeyView,
  type PasswordWarning,
  type RemoveEveryPasskeyResponse,
  type SignupRequest,
} from '@drawing-games/protocol'

import { isRecord } from '../browser-storage'
import { DEVICE_HEADER, deviceId } from '../device-id'
import { realtimeHttpUrl } from '../realtime/config'
import { parseProfile } from './profile'

export type AccountApiErrorCode =
  AccountErrorBody['code'] | 'NETWORK' | 'UNAVAILABLE'

export class AccountApiError extends Error {
  constructor(
    readonly code: AccountApiErrorCode,
    message: string,
    readonly status: number | null,
  ) {
    super(message)
    this.name = 'AccountApiError'
  }
}

export interface AccountSession {
  readonly token: string
  readonly profile: AccountProfileView
  /**
   * Set when a password sign-in used a password the rules for new ones would
   * refuse (too short, or found in a leak), so the page can ask for a change.
   */
  readonly passwordWarning?: PasswordWarning
}

export async function signup(input: SignupRequest): Promise<AccountSession> {
  const body = signupRequestSchema.parse(input)
  return readSession(await request('/accounts', { method: 'POST', body }))
}

export async function login(input: LoginRequest): Promise<AccountSession> {
  const body = loginRequestSchema.parse(input)
  return readSession(
    await request('/accounts/session', { method: 'POST', body }),
  )
}

export async function logout(token: string): Promise<void> {
  await request('/accounts/session', { method: 'DELETE', token })
}

export async function getMe(token: string): Promise<AccountProfileView> {
  return readProfile(await request('/accounts/me', { method: 'GET', token }))
}

export async function updateDisplayName(
  token: string,
  displayName: string,
): Promise<AccountProfileView> {
  const body = updateProfileRequestSchema.parse({ displayName })
  const response = await request('/accounts/me', {
    method: 'PATCH',
    body,
    token,
  })
  const profile = parseProfile(
    isRecord(response) && 'profile' in response ? response.profile : response,
  )
  return profile ?? getMe(token)
}

/** How the account signs in, how many devices are signed in, and whether this sign-in is fresh. */
export async function getSecurity(token: string): Promise<AccountSecurityView> {
  return readSecurity(
    accountSecuritySchema,
    await request('/accounts/me/security', { method: 'GET', token }),
  )
}

/** What a password change answers: the security view, and this browser's new token. */
export interface PasswordChangeAnswer {
  readonly security: AccountSecurityView
  /**
   * Replaces this browser's token: a change signs out every session, this
   * one too, and gives the caller a new one (ADR 0015, decision t). Absent
   * when a password was added, and from a server older than that.
   */
  readonly token?: string
}

/**
 * Changes the password and signs out every other device; this one carries
 * on with the new token in the answer. With `removeOtherWaysIn` every
 * passkey and the Google link go too. Without `currentPassword` it adds a
 * password to an account that has none instead: that needs a recent sign-in
 * (with Google, when Google is the master key) and signs nobody out.
 */
export async function changePassword(
  token: string,
  input: ChangePasswordRequest,
): Promise<PasswordChangeAnswer> {
  const body = changePasswordRequestSchema.parse(input)
  const { token: newToken, ...security } = readAnswer(
    changePasswordResponseSchema,
    await request('/accounts/me/password', { method: 'POST', body, token }),
  )
  return newToken === undefined ? { security } : { security, token: newToken }
}

/**
 * Sends no body. The server answers MASTER_KEY_REQUIRED unless this session
 * signed in with the master key in the last 10 minutes.
 */
export async function signOutOthers(
  token: string,
): Promise<AccountSecurityView> {
  return readAnswer(
    signOutOthersResponseSchema,
    await request('/accounts/me/sign-out-others', { method: 'POST', token }),
  )
}

/**
 * Starts a passkey sign-in with no username. Sends no body. The challenge id
 * goes back with the browser's answer.
 */
export async function passkeyLoginOptions(): Promise<PasskeyLoginOptionsResponse> {
  return readAnswer(
    passkeyLoginOptionsResponseSchema,
    await request('/accounts/passkeys/login/options', { method: 'POST' }),
  )
}

export async function passkeyLogin(
  input: PasskeyLoginRequest,
): Promise<AccountSession> {
  const body = passkeyLoginRequestSchema.parse(input)
  return readSession(
    await request('/accounts/passkeys/login/verify', { method: 'POST', body }),
  )
}

/**
 * Starts adding a passkey. Sends no body. The server answers
 * REAUTH_REQUIRED when this sign-in is more than 10 minutes old.
 */
export async function passkeyRegistrationOptions(
  token: string,
): Promise<PasskeyRegistrationOptionsResponse> {
  return readAnswer(
    passkeyRegistrationOptionsResponseSchema,
    await request('/accounts/passkeys/register/options', {
      method: 'POST',
      token,
    }),
  )
}

export async function registerPasskey(
  token: string,
  input: PasskeyRegistrationRequest,
): Promise<PasskeyChangeResponse> {
  const body = passkeyRegistrationRequestSchema.parse(input)
  return readAnswer(
    passkeyChangeResponseSchema,
    await request('/accounts/passkeys/register/verify', {
      method: 'POST',
      body,
      token,
    }),
  )
}

export async function listPasskeys(token: string): Promise<PasskeyView[]> {
  const answer = readAnswer(
    passkeyListResponseSchema,
    await request('/accounts/passkeys', { method: 'GET', token }),
  )
  return answer.passkeys
}

export async function renamePasskey(
  token: string,
  passkeyId: string,
  nickname: string,
): Promise<PasskeyChangeResponse> {
  const body = renamePasskeyRequestSchema.parse({ nickname })
  return readAnswer(
    passkeyChangeResponseSchema,
    await request(passkeyPath(passkeyId), { method: 'PATCH', body, token }),
  )
}

/**
 * Sends no body. Needs a sign-in with the master key in the last 10 minutes
 * (any recent sign-in on an account with only passkeys), and never removes
 * the last way in.
 */
export async function removePasskey(
  token: string,
  passkeyId: string,
): Promise<PasskeyChangeResponse> {
  return readAnswer(
    passkeyChangeResponseSchema,
    await request(passkeyPath(passkeyId), { method: 'DELETE', token }),
  )
}

/**
 * Removes every passkey at once, for an account whose master key is Google.
 * Sends no body; needs a Google sign-in in the last 10 minutes. Signs out
 * every other device and answers this browser's new token.
 */
export async function removeEveryPasskey(
  token: string,
): Promise<RemoveEveryPasskeyResponse> {
  return readAnswer(
    removeEveryPasskeyResponseSchema,
    await request('/accounts/passkeys', { method: 'DELETE', token }),
  )
}

/**
 * Only the password can remove the password, so it goes along, typed again
 * (ADR 0015, decision t). Needs another way to sign in.
 */
export async function removePassword(
  token: string,
  currentPassword: string,
): Promise<AccountSecurityView> {
  const body = removePasswordRequestSchema.parse({ currentPassword })
  return readSecurity(
    removePasswordResponseSchema,
    await request('/accounts/me/password', { method: 'DELETE', body, token }),
  )
}

/** What Google's button handed the page, and the nonce this browser made for it. */
export interface GoogleCredential {
  readonly credential: string
  readonly nonce: string
}

export type GoogleSignInResult =
  | { readonly kind: 'signed-in'; readonly session: AccountSession }
  | { readonly kind: 'needs-username' }

/** A new account's username, and the quick human check's token sign-up needs. */
export interface GoogleSignupFields {
  readonly username?: string
  readonly turnstileToken?: string
}

/**
 * Signs in with Google. A Google account no account knows answers
 * needs-username and makes nothing; send it again with a username (and the
 * quick human check's token, like any sign-up) to make an account whose only
 * way in is Google.
 */
export async function signInWithGoogle(
  input: GoogleCredential & GoogleSignupFields,
): Promise<GoogleSignInResult> {
  const body = googleSignInRequestSchema.parse(input)
  const answer = await request('/accounts/google', { method: 'POST', body })
  if (googleNeedsUsernameResponseSchema.safeParse(answer).success) {
    return { kind: 'needs-username' }
  }
  return { kind: 'signed-in', session: await readSession(answer) }
}

/**
 * Adds Google to the signed-in account. The server answers REAUTH_REQUIRED
 * when this sign-in is more than 10 minutes old, and GOOGLE_IN_USE when the
 * Google account belongs to another account.
 */
export async function linkGoogle(
  token: string,
  input: GoogleCredential,
): Promise<AccountSecurityView> {
  const body = googleSignInRequestSchema.parse({ ...input, link: true })
  const answer = readAnswer(
    googleLinkResponseSchema,
    await request('/accounts/google', { method: 'POST', body, token }),
  )
  return answer.security
}

/**
 * Sends no body. Needs a sign-in with the master key in the last 10 minutes,
 * and another way to sign in.
 */
export async function unlinkGoogle(
  token: string,
): Promise<AccountSecurityView> {
  return readSecurity(
    unlinkGoogleResponseSchema,
    await request('/accounts/me/google', { method: 'DELETE', token }),
  )
}

function passkeyPath(passkeyId: string): string {
  return `/accounts/passkeys/${encodeURIComponent(passkeyId)}`
}

interface RequestOptions {
  readonly method: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  readonly body?: unknown
  readonly token?: string
}

async function request(
  path: string,
  options: RequestOptions,
): Promise<unknown> {
  // The browser id lets a browser that signed in before skip the lock a
  // stranger's guesses can put on the account.
  const headers: Record<string, string> = {
    Accept: 'application/json',
    [DEVICE_HEADER]: deviceId(),
  }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (options.token) headers.Authorization = `Bearer ${options.token}`

  let response: Response
  try {
    response = await fetch(realtimeHttpUrl(path), {
      method: options.method,
      headers,
      cache: 'no-store',
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
    })
  } catch {
    throw new AccountApiError(
      'NETWORK',
      'Can’t reach the account server. Check your connection and try again.',
      null,
    )
  }

  const body: unknown =
    response.status === 204 ? null : await response.json().catch(() => null)
  if (response.ok) return body
  throw toApiError(response.status, body)
}

function toApiError(status: number, body: unknown): AccountApiError {
  if (status === 501) {
    return new AccountApiError(
      'UNAVAILABLE',
      'Accounts aren’t switched on for this server yet. You can still play as a guest.',
      status,
    )
  }
  const code = isRecord(body) ? body.code : undefined
  const message = isRecord(body) ? body.error : undefined
  const knownCode = isAccountErrorCode(code) ? code : fallbackCode(status)
  return new AccountApiError(
    knownCode,
    typeof message === 'string' && message.length > 0
      ? message
      : fallbackMessage(knownCode),
    status,
  )
}

function fallbackCode(status: number): AccountErrorBody['code'] {
  if (status === 400) return 'INVALID_INPUT'
  if (status === 401) return 'UNAUTHORIZED'
  if (status === 404) return 'NOT_FOUND'
  if (status === 409) return 'USERNAME_TAKEN'
  if (status === 429) return 'RATE_LIMITED'
  return 'INTERNAL'
}

function fallbackMessage(code: AccountErrorBody['code']): string {
  switch (code) {
    case 'INVALID_INPUT':
      return 'Check the username and password and try again.'
    case 'USERNAME_TAKEN':
      return 'That username is taken. Try another one.'
    case 'INVALID_CREDENTIALS':
      return 'That username and password don’t match.'
    case 'RATE_LIMITED':
      return 'Too many attempts. Wait a few minutes and try again.'
    case 'UNAUTHORIZED':
      return 'You’ve been signed out. Sign in again.'
    case 'NOT_FOUND':
      return 'That account doesn’t exist.'
    case 'INTERNAL':
      return 'The account server had a problem. Try again in a moment.'
    case 'TURNSTILE_REQUIRED':
      return 'Finish the quick human check, then try again.'
    case 'REAUTH_REQUIRED':
      return 'For your safety, sign in again to do this.'
    case 'MASTER_KEY_REQUIRED':
      return 'To do this, sign in again with your password or Google.'
    case 'PASSWORD_LEAKED':
      return 'That password has shown up in a data leak. Pick a different one.'
    case 'WRONG_PASSWORD':
      return 'That current password isn’t right.'
    case 'PASSKEY_FAILED':
      return 'That passkey didn’t work. Try again.'
    case 'PASSKEY_IN_USE':
      return 'That passkey belongs to a different account.'
    case 'LAST_SIGN_IN_METHOD':
      return 'Add another way to sign in before removing this one.'
    case 'GOOGLE_FAILED':
      return 'Google couldn’t confirm it’s you. Try again.'
    case 'GOOGLE_IN_USE':
      return 'That Google account is linked to a different account.'
  }
}

async function readSession(body: unknown): Promise<AccountSession> {
  const token = isRecord(body) ? body.token : undefined
  if (typeof token !== 'string' || !ACCOUNT_TOKEN_PATTERN.test(token)) {
    throw new AccountApiError(
      'INTERNAL',
      'The account server sent an unexpected response.',
      null,
    )
  }
  const profile = isRecord(body) ? parseProfile(body.profile) : null
  const warning = passwordWarningSchema.safeParse(
    isRecord(body) ? body.passwordWarning : undefined,
  )
  return {
    token,
    profile: profile ?? (await getMe(token)),
    ...(warning.success ? { passwordWarning: warning.data } : {}),
  }
}

function readProfile(body: unknown): AccountProfileView {
  const profile = parseProfile(body)
  if (!profile) {
    throw new AccountApiError(
      'INTERNAL',
      'The account server sent an unexpected response.',
      null,
    )
  }
  return profile
}

interface Parser<T> {
  safeParse(
    value: unknown,
  ): { readonly success: true; readonly data: T } | { readonly success: false }
}

function readSecurity<T extends AccountSecurityView>(
  schema: Parser<T>,
  body: unknown,
): AccountSecurityView {
  return readAnswer(schema, body)
}

function readAnswer<T>(schema: Parser<T>, body: unknown): T {
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    throw new AccountApiError(
      'INTERNAL',
      'The account server sent an unexpected response.',
      null,
    )
  }
  return parsed.data
}
