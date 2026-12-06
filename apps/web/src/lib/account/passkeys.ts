import {
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser'
import {
  accountIdFromToken,
  type PasskeyChangeResponse,
} from '@drawing-games/protocol'
import { useSyncExternalStore } from 'react'

import * as api from './api'
import {
  guessPasskeyNickname,
  PASSKEY_PROMPT_MESSAGES,
  passkeyPromptProblem,
  type PasskeyPromptProblem,
} from './passkey-text'

/**
 * Passkeys stay hidden until NEXT_PUBLIC_PASSKEYS is "on". A passkey works only
 * on the domain it was made on, so the owner turns them on after moving to a
 * custom domain rather than strand passkeys made on drawing-games.vercel.app.
 */
export function passkeysSwitchedOn(): boolean {
  return process.env.NEXT_PUBLIC_PASSKEYS === 'on'
}

/** Whether this browser has passkeys at all, whatever the switch says. */
function browserHasPasskeys(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential === 'function'
  )
}

/**
 * Passkeys need a secure page (https, or http://localhost). A phone testing
 * over plain http on the local network has no PublicKeyCredential at all, so
 * every passkey button stays hidden there, as it does while passkeys are off.
 */
export function passkeysSupported(): boolean {
  return passkeysSwitchedOn() && browserHasPasskeys()
}

function subscribeToNothing(): () => void {
  return () => undefined
}

function notOnTheServer(): boolean {
  return false
}

/** False while rendering on the server and in browsers without passkeys. */
export function usePasskeysSupported(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    passkeysSupported,
    notOnTheServer,
  )
}

function onTheServerNothingIsMissing(): boolean {
  return false
}

function passkeysMissing(): boolean {
  return passkeysSwitchedOn() && !browserHasPasskeys()
}

/**
 * True only in a browser known to have no passkeys (never while rendering on
 * the server), so a hint about it does not flash in browsers that have them.
 */
export function usePasskeysMissing(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    passkeysMissing,
    onTheServerNothingIsMissing,
  )
}

/** The browser's passkey prompt was closed or could not run. */
export class PasskeyPromptError extends Error {
  constructor(readonly problem: PasskeyPromptProblem) {
    super(PASSKEY_PROMPT_MESSAGES[problem])
    this.name = 'PasskeyPromptError'
  }
}

async function prompt<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (error) {
    throw new PasskeyPromptError(passkeyPromptProblem(error))
  }
}

/**
 * Signs in with any passkey this browser has for the site: no username. The
 * session may belong to any account the person has here.
 */
export async function signInWithPasskey(): Promise<api.AccountSession> {
  const { challengeId, options } = await api.passkeyLoginOptions()
  const credential = await prompt(() =>
    startAuthentication({
      optionsJSON: options as unknown as PublicKeyCredentialRequestOptionsJSON,
    }),
  )
  try {
    return await api.passkeyLogin({ challengeId, credential })
  } catch (error) {
    // A passkey the account no longer has (removed on the account page) stays
    // on the device; ask the browser to stop offering it where it can.
    if (
      error instanceof api.AccountApiError &&
      error.code === 'INVALID_CREDENTIALS'
    ) {
      signalUnknownPasskey(
        typeof options.rpId === 'string' ? options.rpId : null,
        credential.id,
      )
    }
    throw error
  }
}

type SignalingPublicKeyCredential = {
  signalUnknownCredential?: (options: {
    rpId: string
    credentialId: string
  }) => Promise<void>
}

/**
 * Tells the browser's passkey manager that this site no longer knows a
 * passkey, so it can hide or delete it (WebAuthn's signalUnknownCredential).
 * Browsers without it ignore this; it never throws.
 */
export function signalUnknownPasskey(
  rpId: string | null,
  credentialId: string,
): void {
  if (typeof PublicKeyCredential === 'undefined') return
  const signal = (
    PublicKeyCredential as unknown as SignalingPublicKeyCredential
  ).signalUnknownCredential
  if (typeof signal !== 'function') return
  const site =
    rpId ?? (typeof location === 'undefined' ? null : location.hostname)
  if (site === null) return
  try {
    void signal
      .call(PublicKeyCredential, { rpId: site, credentialId })
      .catch(() => undefined)
  } catch {
    // Nothing to do: the passkey just stays offered.
  }
}

/**
 * Signs in again with a passkey of `username`, for changes that need a
 * recent sign-in. The browser offers every passkey it has for this site, so
 * the person may pick one of another account (a shared computer, a second
 * account): that session is signed out at once and the attempt refused, so
 * the change that follows never runs on the wrong account.
 */
export async function signInAgainWithPasskeyOf(
  username: string,
): Promise<api.AccountSession> {
  const session = await signInWithPasskey()
  if (accountIdFromToken(session.token) === username) return session
  await api.logout(session.token).catch(() => undefined)
  throw new api.AccountApiError(
    'INVALID_CREDENTIALS',
    `That passkey is for a different account. Pick the one for @${username}.`,
    null,
  )
}

/** Makes a passkey on this device for the signed-in account. Needs a fresh sign-in. */
export async function createPasskey(
  token: string,
): Promise<PasskeyChangeResponse> {
  const { options } = await api.passkeyRegistrationOptions(token)
  const credential = await prompt(() =>
    startRegistration({
      optionsJSON: options as unknown as PublicKeyCredentialCreationOptionsJSON,
    }),
  )
  return api.registerPasskey(token, {
    credential,
    nickname: guessPasskeyNickname(
      typeof navigator === 'undefined' ? '' : navigator.userAgent,
    ),
  })
}
