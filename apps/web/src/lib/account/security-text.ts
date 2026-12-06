import {
  masterKeyOf,
  type AccountSignInMethods,
  type MasterKey,
} from '@drawing-games/protocol'

import { REMOVED_PASSKEYS_STAY_ON_DEVICES } from './passkey-text'
import { neededWayIn, type SignInNeed } from './sign-in-methods'

/** One plain line about where this account is signed in. */
export function signedInDevicesText(sessionCount: number): string {
  if (sessionCount <= 1) return 'Signed in on this device only.'
  return `Signed in on ${sessionCount} devices, this one included.`
}

/**
 * The line under Security: where the account is signed in once that is
 * known, a waiting line while it loads, and nothing once loading failed,
 * when SECURITY_LOAD_FAILED_TEXT and a Try again button show instead.
 */
export function securityStatusText(
  sessionCount: number | null,
  loadFailed: boolean,
): string | null {
  if (sessionCount !== null) return signedInDevicesText(sessionCount)
  return loadFailed ? null : 'Checking your devices…'
}

export const SECURITY_LOAD_FAILED_TEXT = 'Your devices didn’t load.'

/**
 * Removing a passkey, the password or Google signs out every other device,
 * so the question says so when there are any.
 */
export function withOtherDevicesWarning(
  question: string,
  sessionCount: number | undefined,
): string {
  return sessionCount !== undefined && sessionCount > 1
    ? `${question} Your other devices will be signed out.`
    : question
}

/** The note after such a removal, naming the sign-out when other devices were signed in. */
export function withOtherDevicesSignedOut(
  notice: string,
  sessionCountBefore: number | undefined,
): string {
  return sessionCountBefore !== undefined && sessionCountBefore > 1
    ? `${notice} Your other devices are signed out.`
    : notice
}

/**
 * The note after a password change. With the box ticked it removed every
 * passkey, which the devices may still offer at log-in, so it says so as
 * removing passkeys one by one does (master-key review, X7).
 */
export function passwordChangedNotice(
  removedOtherWaysIn: boolean,
  methodsBefore: AccountSignInMethods | undefined,
  sessionCountBefore: number | undefined,
): string {
  const changed = withOtherDevicesSignedOut(
    removedOtherWaysIn
      ? 'Password changed, and every other way in is removed.'
      : 'Password changed.',
    sessionCountBefore,
  )
  return removedOtherWaysIn && (methodsBefore?.passkeys ?? 0) > 0
    ? `${changed} ${REMOVED_PASSKEYS_STAY_ON_DEVICES}`
    : changed
}

/**
 * The line at the top of the password form. An added password becomes the
 * master key at once, taking over from Google where Google was it, so the
 * line says so (master-key review, MK-UX-2).
 */
export function passwordFormLead(adding: boolean): string {
  return adding
    ? 'Add a password to log in with your username too. It will be the only thing that can remove your other ways in.'
    : 'Changing your password also signs out your other devices.'
}

/**
 * Under the password change's box while it is ticked: the new password is
 * then the only way in, and nothing can reset it (master-key review,
 * MK-UX-1).
 */
export const ONLY_WAY_IN_AFTER_BOX_TEXT =
  'Your new password will be your only way in. There’s no reset.'

/**
 * After a password change or signing out other devices: the ways in that
 * still work. Someone who had the account may have added a passkey, Google
 * or a password, and could sign straight back in with it, so the owner
 * should remove any they didn't add, in the blocks below. Null when the
 * password is the only way in, which the owner knows.
 */
export function waysInLeftText(methods: AccountSignInMethods): string | null {
  if (methods.passkeys === 0 && !methods.google) return null
  const parts = [
    ...(methods.password ? ['your password'] : []),
    ...(methods.passkeys === 1
      ? ['1 passkey']
      : methods.passkeys > 1
        ? [`${methods.passkeys} passkeys`]
        : []),
    ...(methods.google ? ['Google'] : []),
  ]
  return `These can still sign in: ${listText(parts)}. If you didn’t add one, remove it below.`
}

/** "a", "a and b", "a, b and c". */
function listText(parts: readonly string[]): string {
  if (parts.length <= 1) return parts.join('')
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

/**
 * The line under Security about the master key (ADR 0015, decision t): the
 * way in that can remove every other one and that nothing else can remove.
 * An account with only passkeys has none, so it gets a nudge to add a
 * password instead.
 */
export function masterKeyText(methods: AccountSignInMethods): string {
  switch (masterKeyOf(methods)) {
    case 'password':
      return 'Your password can remove every other way in. Nothing else can remove your password.'
    case 'google':
      return 'Google can remove every other way in. Nothing else can remove Google.'
    case null:
      return 'Add a password: it can remove every other way in, if someone else ever adds one.'
  }
}

/** Why the page asks to sign in again before a change only the master key may make. */
export function masterKeySignInReason(masterKey: MasterKey): string {
  return masterKey === 'password'
    ? 'To do this, sign in again with your password.'
    : 'To do this, sign in again with Google.'
}

/**
 * The error under the password in the sign-in-again prompt. Where the
 * password is the only way the prompt offers, it also says there is no reset
 * (master-key review, X1): a player who forgot it, but signs in with a
 * passkey or Google, cannot remove a way in or sign other devices out, and
 * should not be left guessing. It shows only after a wrong try.
 */
export function wrongPasswordAgainText(onlyThePassword: boolean): string {
  return onlyThePassword
    ? 'That password isn’t right. There’s no reset, so this needs your password.'
    : 'That password isn’t right.'
}

/**
 * The sentence above the sign-in-again prompt: the master key's own when the
 * change needs it, otherwise the change's own reason.
 */
export function signInAgainReason(
  methods: AccountSignInMethods | undefined,
  need: SignInNeed,
  reason: string,
): string {
  const only = methods === undefined ? null : neededWayIn(methods, need)
  return only === null ? reason : masterKeySignInReason(only)
}
