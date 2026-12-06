'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import {
  HUMAN_CHECK_FAILED_TEXT,
  HUMAN_CHECK_RETRYING_TEXT,
} from '@/lib/account/human-check'

import {
  assertTurnstileAction,
  loadTurnstile,
  renderTurnstile,
  turnstileSiteKey,
  type TurnstileHandle,
} from './turnstile-core'

export interface TurnstileCheck {
  /** The token to send with the next request, or null while there is none. */
  readonly token: string | null
  /** True when this site has a Turnstile key, so the server asks for a token. */
  readonly required: boolean
  /** True when the check could not load; the widget tells the person why. */
  readonly failed: boolean
  /**
   * Loads the check again after it failed: a fresh script when the script
   * never arrived, or a fresh widget when Cloudflare's check errored.
   */
  retry(): void
  /**
   * Throws the token away and starts a fresh check. A token works once, so
   * call this after every submit, whether it worked or not.
   */
  reset(): void
  /** Put this inside the form. It renders nothing while Turnstile is off. */
  readonly widget: ReactNode
}

/**
 * A Turnstile check for one form. `action` names the form for the server
 * (for example "signup" or "share") and must match what the server expects.
 * Without NEXT_PUBLIC_TURNSTILE_SITE_KEY it stays off: no script, no widget,
 * `required` false and `token` null.
 */
export function useTurnstile(action: string): TurnstileCheck {
  assertTurnstileAction(action)
  const siteKey = turnstileSiteKey()
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const handle = useRef<TurnstileHandle | null>(null)

  useEffect(() => {
    if (siteKey === null || container === null) return
    let active = true
    let rendered: TurnstileHandle | null = null
    loadTurnstile().then(
      (api) => {
        if (!active) return
        setToken(null)
        setFailed(false)
        rendered = renderTurnstile(api, container, {
          siteKey,
          action,
          onToken: (next) => {
            setToken(next)
            if (next !== null) {
              setFailed(false)
              setRetrying(false)
            }
          },
          onError: () => {
            setFailed(true)
            setRetrying(false)
          },
        })
        handle.current = rendered
      },
      () => {
        if (!active) return
        setFailed(true)
        setRetrying(false)
      },
    )
    return () => {
      active = false
      rendered?.remove()
      if (handle.current === rendered) handle.current = null
    }
    // loadAttempt changes on retry(), which loads and draws the check again.
  }, [siteKey, action, container, loadAttempt])

  const reset = useCallback(() => handle.current?.reset(), [])
  const retry = useCallback(() => {
    setFailed(false)
    setRetrying(true)
    setLoadAttempt((attempt) => attempt + 1)
  }, [])

  const widget = useMemo(
    () =>
      siteKey === null ? null : (
        <TurnstileBox
          containerRef={setContainer}
          failed={failed}
          retrying={retrying}
        />
      ),
    [siteKey, failed, retrying],
  )

  return { token, required: siteKey !== null, failed, retry, reset, widget }
}

function TurnstileBox({
  containerRef,
  failed,
  retrying,
}: {
  readonly containerRef: (node: HTMLDivElement | null) => void
  readonly failed: boolean
  readonly retrying: boolean
}) {
  return (
    <div>
      {/* Cloudflare fills this div; React must leave its children alone. */}
      <div ref={containerRef} />
      {failed ? (
        <p role="alert" className="mt-1 text-sm leading-5 text-bad-ink">
          {HUMAN_CHECK_FAILED_TEXT}
        </p>
      ) : retrying ? (
        <p role="status" className="mt-1 text-sm leading-5 text-ink/65">
          {HUMAN_CHECK_RETRYING_TEXT}
        </p>
      ) : null}
    </div>
  )
}
