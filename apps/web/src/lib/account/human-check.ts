/**
 * Whether an account form may send now, given Cloudflare's quick human check
 * (Turnstile). The server asks for it at sign-up and, after repeated failed
 * sign-ins, at sign-in. Playing never needs it, so when the check cannot load
 * the form waits instead of sending a request the server would refuse.
 */

export interface HumanCheckState {
  /** True when this site has a Turnstile key. */
  readonly required: boolean
  readonly token: string | null
  /** True when Cloudflare's check could not load. */
  readonly failed: boolean
}

export type HumanCheckGate = 'ready' | 'waiting' | 'unavailable'

/** The check's own line when it could not load. The form shows nothing more, so screen readers hear it once. */
export const HUMAN_CHECK_FAILED_TEXT =
  'The quick human check didn’t load. Check your connection, then tap the button again.'
/** The check's own line while it loads again after a failure. */
export const HUMAN_CHECK_RETRYING_TEXT = 'Loading the quick human check again…'
export const HUMAN_CHECK_WAITING =
  'The quick human check is still running. Try again in a moment.'

/**
 * `needed` is true when this form must send a token: always at sign-up, and
 * at sign-in once the server has asked for one. Without a site key the form
 * sends anyway and lets the server decide.
 */
export function humanCheckGate(
  check: HumanCheckState,
  needed: boolean,
): HumanCheckGate {
  if (!needed || !check.required || check.token !== null) return 'ready'
  return check.failed ? 'unavailable' : 'waiting'
}

/**
 * The form's own line for a gate. A check that failed to load says so itself
 * (HUMAN_CHECK_FAILED_TEXT), so the form adds nothing.
 */
export function humanCheckMessage(gate: HumanCheckGate): string | null {
  return gate === 'waiting' ? HUMAN_CHECK_WAITING : null
}

export interface RetryableHumanCheck extends HumanCheckState {
  /** Loads the check again after it failed. */
  retry(): void
}

/**
 * Whether a form must wait before it sends: undefined to send now, or the
 * line the form shows while it waits (null when the check's own line says
 * it). A check that failed to load starts again, so the next tap can go
 * through instead of failing until the page is reloaded.
 */
export function holdForHumanCheck(
  check: RetryableHumanCheck,
  needed: boolean,
): string | null | undefined {
  const gate = humanCheckGate(check, needed)
  if (gate === 'ready') return undefined
  if (gate === 'unavailable') check.retry()
  return humanCheckMessage(gate)
}

/** The token to send, or nothing when this request does not need one. */
export function humanCheckToken(
  check: HumanCheckState,
  needed: boolean,
): { readonly turnstileToken?: string } {
  return needed && check.token !== null ? { turnstileToken: check.token } : {}
}
