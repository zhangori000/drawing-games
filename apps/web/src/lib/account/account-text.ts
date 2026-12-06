import type { PasswordWarning } from '@drawing-games/protocol'

/** Plain words for the account pages, kept apart from React so they can be tested. */

/** Why the account was signed out here, when the server ended the session rather than the player. */
export type SignedOutReason = 'ended'

export const SIGN_IN_ENDED_TEXT = 'Your sign-in ended. Log in again.'

/** The account form opens on Log in after the server ended the session, whatever the link asked for. */
export function accountFormStartMode(
  initialMode: 'signup' | 'login',
  signedOutReason: SignedOutReason | null,
): 'signup' | 'login' {
  return signedOutReason === 'ended' ? 'login' : initialMode
}

/** The line under "Quick account". Google is named only where this site shows its button. */
export function accountIntroText(googleOn: boolean): string {
  return googleOn
    ? 'No email needed. Use a username and password, or Google, and your word history and stats follow you.'
    : 'No email needed. Just a username and password, and your word history and stats follow you.'
}

/**
 * When the server asks for the quick human check. It usually runs unseen, so
 * there is nothing to "finish": the player only needs to tap again.
 */
export function humanCheckAskedText(buttonLabel: string): string {
  return `One more step: checking you’re a person. Tap ${buttonLabel} again.`
}

/** On the Google username step, which makes a new account. */
export const GOOGLE_NEW_ACCOUNT_TEXT =
  'This makes a new account. Already have one? Go back, log in with your password, then link Google on your account page.'

/** Under the username field when the name typed is taken: it may be the player's own account. */
export const GOOGLE_USERNAME_TAKEN_HINT =
  'If that’s your account, log in with your password instead, then link Google on your account page.'

/** After a sign-in with a password the rules for new ones would refuse. */
export function passwordWarningText(warning: PasswordWarning): string {
  return warning === 'leaked'
    ? 'Your password has shown up in a data leak, so others may try it. Change it now.'
    : 'Your password is shorter than 8 characters, so it’s easy to guess. Change it to a longer one.'
}

/** The id of the account page's Security block, for links to it. */
export const SECURITY_SECTION_ID = 'security'

/** Where /me links when the password warning applies. */
export const SECURITY_SECTION_HREF = `/account#${SECURITY_SECTION_ID}`

/** The one short line on /me while the password warning applies; it links to the Security block. */
export function passwordWarningShortText(warning: PasswordWarning): string {
  return warning === 'leaked'
    ? 'Your password showed up in a data leak. Change it'
    : 'Your password is short and easy to guess. Change it'
}
