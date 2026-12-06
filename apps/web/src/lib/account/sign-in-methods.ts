import {
  masterKeyOf,
  type AccountSecurityView,
  type AccountSignInMethods,
  type MasterKey,
} from '@drawing-games/protocol'

/**
 * What the account page may offer, given how the account signs in. The
 * server refuses to remove the last way in; these rules also keep a player
 * from removing a way in that this browser could not replace.
 */

/**
 * True when a single passkey is the only way into the account that works
 * here. A linked Google account counts only where this site shows Google's
 * button, as for removing the password.
 */
export function passkeyIsOnlyWayIn(
  methods: AccountSignInMethods,
  googleWorksHere: boolean,
): boolean {
  return (
    !methods.password &&
    !(methods.google && googleWorksHere) &&
    methods.passkeys <= 1
  )
}

/**
 * Whether a passkey's row offers Remove: never for the only way in, and not
 * while the account's ways in are still loading (or failed to), when the
 * sign-in-again prompt could not tell which way in to ask for (master-key
 * review, X2).
 */
export function canOfferRemovingOnePasskey(
  methods: AccountSignInMethods | undefined,
  googleWorksHere: boolean,
): boolean {
  return methods !== undefined && !passkeyIsOnlyWayIn(methods, googleWorksHere)
}

/** True when Google is the only way into the account, so it cannot be unlinked. */
export function googleIsOnlyWayIn(methods: AccountSignInMethods): boolean {
  return methods.google && !methods.password && methods.passkeys === 0
}

/**
 * "Remove password" needs another way in that works here. A browser without
 * passkeys (an in-app browser, or plain http) could not sign in again after
 * signing out, and neither can Google where this site has no Google button.
 */
export function canOfferPasswordRemoval(
  methods: AccountSignInMethods,
  passkeysWorkHere: boolean,
  googleWorksHere: boolean,
): boolean {
  if (!methods.password) return false
  return (
    (googleWorksHere && methods.google) ||
    (passkeysWorkHere && methods.passkeys > 0)
  )
}

/** "Google", "a passkey", or "Google or a passkey": what is left without the password. */
export function otherWaysInText(methods: AccountSignInMethods): string {
  if (methods.google && methods.passkeys > 0) return 'Google or a passkey'
  return methods.google ? 'Google' : 'a passkey'
}

/** The question before removing the password, with a warning when one passkey would be the only way in. */
export function removePasswordQuestion(methods: AccountSignInMethods): string {
  const question = `Remove your password? You’ll sign in with ${otherWaysInText(methods)} from then on.`
  if (methods.google || methods.passkeys > 1) return question
  return `${question} You have only one passkey: if you lose that device, you can’t get back in. Add a second one first to be safe.`
}

/**
 * What a change needs before it runs (ADR 0015, decision t). 'master-key':
 * removing a way in, signing out other devices, or adding a password where
 * Google is the master key; it falls back to 'fresh' on an account with only
 * passkeys, which has no master key. 'fresh': any recent sign-in, for adding
 * a passkey or linking Google.
 */
export type SignInNeed = 'fresh' | 'master-key'

/** The way in a change needs, or null when any recent sign-in will do. */
export function neededWayIn(
  methods: AccountSignInMethods,
  need: SignInNeed,
): MasterKey | null {
  return need === 'master-key' ? masterKeyOf(methods) : null
}

/** Whether this session may make a change that needs `need` now, as far as the page knows. */
export function signedInRecentlyFor(
  security: AccountSecurityView,
  need: SignInNeed,
): boolean {
  return neededWayIn(security.methods, need) === null
    ? security.freshSignIn
    : security.masterKeySignIn
}

/** The ways in the sign-in-again prompt offers. */
export interface SignInAgainWays {
  readonly hasPassword: boolean
  readonly hasPasskey: boolean
  readonly hasGoogle: boolean
}

/**
 * Only the master key when the change needs it, otherwise every way in the
 * account has. While the account's ways in are still loading, the password,
 * as before.
 */
export function signInAgainWays(
  methods: AccountSignInMethods | undefined,
  need: SignInNeed,
): SignInAgainWays {
  if (methods === undefined) {
    return { hasPassword: true, hasPasskey: false, hasGoogle: false }
  }
  const only = neededWayIn(methods, need)
  if (only !== null) {
    return {
      hasPassword: only === 'password',
      hasPasskey: false,
      hasGoogle: only === 'google',
    }
  }
  return {
    hasPassword: methods.password,
    hasPasskey: methods.passkeys > 0,
    hasGoogle: methods.google,
  }
}

/** How the sign-in-again prompt lays itself out (master-key review, X6). */
export interface SignInAgainLayout {
  /**
   * What takes focus when the prompt opens in place of the tapped button,
   * so a screen reader lands on it: the password field, else the passkey
   * button, else the reason above them (Google's button lives in Google's
   * own frame).
   */
  readonly focus: 'password' | 'passkey' | 'reason'
  /**
   * Cancel goes after Google's button when there is no password field, so
   * on a phone the only real action never sits below a lone Cancel.
   */
  readonly cancelLast: boolean
}

export function signInAgainLayout(
  hasPassword: boolean,
  offerPasskey: boolean,
): SignInAgainLayout {
  return {
    focus: hasPassword ? 'password' : offerPasskey ? 'passkey' : 'reason',
    cancelLast: !hasPassword,
  }
}

/**
 * The view right after signing in again with `way`, until the reload
 * lands: fresh, and signed in with the master key when that is the way used.
 */
export function afterSigningInAgain(
  security: AccountSecurityView,
  way: MasterKey | 'passkey',
): AccountSecurityView {
  return {
    ...security,
    freshSignIn: true,
    masterKeySignIn: masterKeyOf(security.methods) === way,
  }
}

/**
 * "Remove every passkey" shows only where Google is the master key and can
 * sign in here, and only with two passkeys or more: with one, that passkey's
 * own Remove does the same, and two buttons for one step would only confuse
 * (master-key review, MK-UX-4).
 */
export function canOfferRemovingEveryPasskey(
  methods: AccountSignInMethods,
  googleWorksHere: boolean,
): boolean {
  return (
    googleWorksHere &&
    masterKeyOf(methods) === 'google' &&
    methods.passkeys >= 2
  )
}

/**
 * The password change's box, naming only what the account has: every
 * passkey, the Google link, or both. Null when there is nothing else to remove.
 */
export function removeOtherWaysInLabel(
  methods: AccountSignInMethods,
): string | null {
  if (methods.passkeys > 0 && methods.google) {
    return 'Also remove every passkey and Google link'
  }
  if (methods.passkeys > 0) return 'Also remove every passkey'
  return methods.google ? 'Also remove the Google link' : null
}
