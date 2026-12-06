/** Plain words for passkeys, kept apart from React so they can be tested. */

export const PASSKEY_EXPLAINER =
  'Sign in with Face ID, Touch ID or your phone’s screen lock. Nothing to remember, nothing anyone can steal from us.'

/**
 * On the log-in form in a browser without passkeys (an in-app browser, say),
 * so a player who removed their password knows where to go instead.
 */
export const NO_PASSKEYS_IN_THIS_BROWSER =
  'This browser can’t use passkeys. To log in with one, open this page in your usual browser, like Safari or Chrome.'

/** In the Passkeys block where the browser cannot make passkeys, so the missing button has a reason. */
export const PASSKEYS_CANT_BE_ADDED_HERE =
  'This browser can’t add passkeys. Open this page in Safari or Chrome to add one.'

/**
 * After a passkey is removed: the device keeps it and may still offer it at
 * log-in, and only the person can delete it there.
 */
export const REMOVED_PASSKEY_STAYS_ON_DEVICE =
  'Your device may still offer it when you log in. You can delete it in your passwords app.'

/** The same after every passkey is removed at once. */
export const REMOVED_PASSKEYS_STAY_ON_DEVICES =
  'Your devices may still offer them when you log in. You can delete them in your passwords app.'

const DAY_MS = 24 * 60 * 60 * 1000

/** "Last used today", "Last used 3 days ago", or "Not used to sign in yet". */
export function passkeyLastUsedText(
  lastUsedAtMs: number | null,
  nowMs: number,
  locale?: string,
): string {
  if (lastUsedAtMs === null) return 'Not used to sign in yet'
  const days = calendarDaysBetween(lastUsedAtMs, nowMs)
  if (days <= 0) return 'Last used today'
  if (days === 1) return 'Last used yesterday'
  if (days < 30) return `Last used ${days} days ago`
  const date = new Date(lastUsedAtMs).toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  return `Last used on ${date}`
}

/**
 * "Added today", "Added yesterday", "Added 3 Nov", or "Added 3 Nov 2025" in
 * an earlier year. Whoever adds a passkey picks its name and anyone signed in
 * can rename it, but nobody can change when it was added, so this is how the
 * owner tells their "iPhone" from someone else's.
 */
export function passkeyAddedText(
  createdAtMs: number,
  nowMs: number,
  locale?: string,
): string {
  const days = calendarDaysBetween(createdAtMs, nowMs)
  if (days <= 0) return 'Added today'
  if (days === 1) return 'Added yesterday'
  const sameYear =
    new Date(createdAtMs).getFullYear() === new Date(nowMs).getFullYear()
  const date = new Date(createdAtMs).toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
  return `Added ${date}`
}

/** A passkey row's second line: "Added 3 Nov · Last used today". */
export function passkeyRowDetail(
  passkey: {
    readonly createdAtMs: number
    readonly lastUsedAtMs: number | null
  },
  nowMs: number,
  locale?: string,
): string {
  return `${passkeyAddedText(passkey.createdAtMs, nowMs, locale)} · ${passkeyLastUsedText(passkey.lastUsedAtMs, nowMs, locale)}`
}

function calendarDaysBetween(earlierMs: number, laterMs: number): number {
  const startOfDay = (ms: number) => {
    const date = new Date(ms)
    return new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
    ).getTime()
  }
  return Math.round((startOfDay(laterMs) - startOfDay(earlierMs)) / DAY_MS)
}

/**
 * A first name for a new passkey from the browser's description of itself,
 * so the list says "iPhone" rather than "Passkey". The owner can rename it.
 */
export function guessPasskeyNickname(userAgent: string): string {
  if (/iPhone/.test(userAgent)) return 'iPhone'
  if (/iPad/.test(userAgent)) return 'iPad'
  if (/Android/.test(userAgent)) return 'Android phone'
  if (/CrOS/.test(userAgent)) return 'Chromebook'
  if (/Macintosh|Mac OS X/.test(userAgent)) return 'Mac'
  if (/Windows/.test(userAgent)) return 'Windows PC'
  if (/Linux/.test(userAgent)) return 'Linux computer'
  return 'Passkey'
}

export type PasskeyPromptProblem = 'cancelled' | 'already-added' | 'failed'

/**
 * What went wrong in the browser's passkey prompt. Browsers report closing
 * the prompt, a timeout and a refused fingerprint the same way
 * (NotAllowedError), so all of those read as "cancelled".
 */
export function passkeyPromptProblem(error: unknown): PasskeyPromptProblem {
  const name = error instanceof Error ? error.name : ''
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : ''
  if (
    name === 'NotAllowedError' ||
    name === 'AbortError' ||
    code === 'ERROR_CEREMONY_ABORTED'
  ) {
    return 'cancelled'
  }
  if (
    name === 'InvalidStateError' ||
    code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED'
  ) {
    return 'already-added'
  }
  return 'failed'
}

export const PASSKEY_PROMPT_MESSAGES: Readonly<
  Record<PasskeyPromptProblem, string>
> = Object.freeze({
  cancelled: 'No passkey was used. Try again when you’re ready.',
  'already-added': 'This device already has a passkey for your account.',
  failed: 'This browser couldn’t use a passkey. Try again, or use another way.',
})
