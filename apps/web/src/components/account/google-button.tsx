'use client'

import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'

import { cx } from '@/components/ui/cx'
import type { GoogleCredential } from '@/lib/account/api'
import {
  GOOGLE_BUTTON_ELSEWHERE,
  GOOGLE_PRIVACY_LINE,
  GOOGLE_UNAVAILABLE,
  currentGoogleNonce,
  forgetGoogleNonce,
  googleButtonWidth,
  googleButtons,
  googleClientId,
  googleNonceHash,
  loadGoogle,
  type GoogleButtonText,
} from '@/lib/account/google'

export interface GoogleButtonProps {
  /** Google's own wording on the button. */
  readonly text: GoogleButtonText
  /** Gets the token Google handed over, with this browser's nonce for it. */
  readonly onCredential: (google: GoogleCredential) => void
  /** Greys the button out while something else is being sent. */
  readonly disabled?: boolean
}

/** On the server no Google button is live yet. */
function noLiveButtonOnTheServer(): string | null {
  return null
}

/**
 * Google's own Sign in with Google button, with the privacy line under it.
 * Renders nothing while NEXT_PUBLIC_GOOGLE_CLIENT_ID is unset. Google gets
 * the hash of a random nonce kept in this tab's sessionStorage; once a token
 * comes back the nonce is used up, and the next press gets a new one.
 * Google's script holds a single callback per page, so when two of these
 * are on screen only the newest one draws Google's button; the other says
 * so until the newer one goes.
 */
export function GoogleButton({
  text,
  onCredential,
  disabled = false,
}: GoogleButtonProps) {
  const clientId = googleClientId()
  const buttonId = useId()
  const liveId = useSyncExternalStore(
    googleButtons.subscribe,
    googleButtons.live,
    noLiveButtonOnTheServer,
  )
  const live = liveId === buttonId
  const elsewhere = liveId !== null && !live
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const [failed, setFailed] = useState(false)
  const [round, setRound] = useState(0)
  const latest = useRef(onCredential)

  useEffect(() => {
    latest.current = onCredential
  }, [onCredential])

  useEffect(() => {
    if (clientId === null) return
    return googleButtons.claim(buttonId)
  }, [clientId, buttonId])

  useEffect(() => {
    if (clientId === null || container === null || !live) return
    let active = true
    const nonce = currentGoogleNonce()
    Promise.all([loadGoogle(), googleNonceHash(nonce)]).then(
      ([google, hashedNonce]) => {
        if (!active) return
        setFailed(false)
        google.initialize({
          client_id: clientId,
          nonce: hashedNonce,
          context: contextFor(text),
          ux_mode: 'popup',
          auto_select: false,
          callback: (response) => {
            if (!active || !response.credential) return
            forgetGoogleNonce()
            latest.current({ credential: response.credential, nonce })
            setRound((current) => current + 1)
          },
        })
        container.replaceChildren()
        google.renderButton(container, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text,
          shape: 'pill',
          logo_alignment: 'left',
          width: googleButtonWidth(container.clientWidth),
        })
      },
      () => {
        if (active) setFailed(true)
      },
    )
    return () => {
      active = false
      container.replaceChildren()
    }
  }, [clientId, container, text, round, live])

  if (clientId === null) return null

  if (elsewhere) {
    return (
      <p className="text-center text-xs leading-5 text-ink/55">
        {GOOGLE_BUTTON_ELSEWHERE}
      </p>
    )
  }

  return (
    <div className="grid gap-2">
      <div
        aria-disabled={disabled || undefined}
        className={cx(
          'flex min-h-11 justify-center',
          disabled && 'pointer-events-none opacity-50',
        )}
      >
        {/* Google fills this div; React must leave its children alone. */}
        <div ref={setContainer} className="flex w-full justify-center" />
      </div>
      {failed ? (
        <p role="alert" className="text-center text-sm text-bad-ink">
          {GOOGLE_UNAVAILABLE}
        </p>
      ) : null}
      <p className="text-center text-xs leading-5 text-ink/55">
        {GOOGLE_PRIVACY_LINE}
      </p>
    </div>
  )
}

function contextFor(text: GoogleButtonText): 'signin' | 'signup' | 'use' {
  if (text === 'signup_with') return 'signup'
  return text === 'signin_with' ? 'signin' : 'use'
}
