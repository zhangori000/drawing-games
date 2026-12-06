'use client'

import type { AccountSecurityView } from '@drawing-games/protocol'
import { useId, useState } from 'react'

import { Button } from '@/components/ui/button'
import { useAccount } from '@/lib/account/account-provider'
import { AccountApiError, type GoogleCredential } from '@/lib/account/api'
import { googleClientId } from '@/lib/account/google'
import {
  signInAgainReason,
  withOtherDevicesSignedOut,
  withOtherDevicesWarning,
} from '@/lib/account/security-text'
import {
  afterSigningInAgain,
  googleIsOnlyWayIn,
  signInAgainWays,
  signedInRecentlyFor,
  type SignInNeed,
} from '@/lib/account/sign-in-methods'

import { GoogleButton } from './google-button'
import { FormAlert } from './password-input'
import { SignInAgainForm } from './sign-in-again-form'

export interface GoogleSectionProps {
  readonly username: string
  readonly security: AccountSecurityView | null
  readonly onSecurityChange: (security: AccountSecurityView) => void
}

/** A change that needs a recent sign-in, waiting for the player to sign in again. */
interface WaitingForSignIn {
  readonly reason: string
  readonly submitLabel: string
  /** Any recent sign-in, or one with the master key (ADR 0015, decision t). */
  readonly need: SignInNeed
  readonly then: () => Promise<void>
}

/**
 * The account page's Google row: link a Google account to sign in with, or
 * unlink it. Linking needs a recent sign-in; unlinking needs one with the
 * master key, so a Google account someone else linked cannot unlink itself.
 * Hidden while this site has no Google client id.
 */
export function GoogleSection({
  username,
  security,
  onSecurityChange,
}: GoogleSectionProps) {
  const account = useAccount()
  const headingId = useId()
  const [confirmingUnlink, setConfirmingUnlink] = useState(false)
  const [waiting, setWaiting] = useState<WaitingForSignIn | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (googleClientId() === null || security === null) return null
  const { methods } = security
  const linked = methods.google
  const onlyWayIn = googleIsOnlyWayIn(methods)

  /**
   * Runs a change that needs a recent sign-in, or asks to sign in again
   * first when this one is older than 10 minutes, or did not use the master
   * key the change needs.
   */
  const withFreshSignIn = async (
    run: () => Promise<void>,
    waitingFor: WaitingForSignIn,
  ) => {
    setNotice(null)
    setError(null)
    if (!signedInRecentlyFor(security, waitingFor.need)) {
      setConfirmingUnlink(false)
      setWaiting(waitingFor)
      return
    }
    setBusy(true)
    try {
      await run()
    } catch (caught) {
      if (
        caught instanceof AccountApiError &&
        (caught.code === 'REAUTH_REQUIRED' ||
          caught.code === 'MASTER_KEY_REQUIRED')
      ) {
        setConfirmingUnlink(false)
        setWaiting(
          caught.code === 'MASTER_KEY_REQUIRED'
            ? { ...waitingFor, need: 'master-key' }
            : waitingFor,
        )
      } else {
        setError(messageOf(caught))
      }
    } finally {
      setBusy(false)
    }
  }

  // Google's token stays good for an hour, so it is sent again after signing in again.
  const link = (google: GoogleCredential) => {
    const run = async () => {
      onSecurityChange(await account.linkGoogle(google))
      setNotice('Google is linked. You can sign in with it now.')
    }
    return withFreshSignIn(run, {
      reason: 'For your safety, sign in again before linking Google.',
      submitLabel: 'Link Google',
      need: 'fresh',
      then: run,
    })
  }

  const unlink = () => {
    const run = async () => {
      const devicesBefore = security.sessionCount
      onSecurityChange(await account.unlinkGoogle())
      setConfirmingUnlink(false)
      setNotice(withOtherDevicesSignedOut('Google is unlinked.', devicesBefore))
    }
    return withFreshSignIn(run, {
      reason: 'For your safety, sign in again to unlink Google.',
      submitLabel: 'Unlink Google',
      need: 'master-key',
      then: run,
    })
  }

  return (
    <section
      aria-labelledby={headingId}
      className="mt-5 border-t border-ink/10 pt-4"
    >
      <h3 id={headingId} className="text-base font-bold">
        Google
      </h3>
      <p className="mt-1 text-sm text-ink/60">
        {linked
          ? 'Linked. You can sign in with your Google account.'
          : 'Link Google to sign in with your Google account instead.'}
      </p>

      {notice ? (
        <p role="status" className="mt-3 text-sm font-bold text-good-ink">
          {notice}
        </p>
      ) : null}
      {error ? (
        <div className="mt-3">
          <FormAlert message={error} />
        </div>
      ) : null}

      {confirmingUnlink ? (
        <div className="mt-3 grid gap-2 rounded-xl border border-ink/10 bg-paper p-3">
          <p className="text-sm">
            {withOtherDevicesWarning(
              'Unlink Google? You won’t be able to sign in with it any more.',
              security.sessionCount,
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="dark"
              loading={busy}
              onClick={() => void unlink()}
            >
              Unlink Google
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => setConfirmingUnlink(false)}
            >
              Keep it
            </Button>
          </div>
        </div>
      ) : null}

      {waiting ? (
        <SignInAgainForm
          username={username}
          reason={signInAgainReason(methods, waiting.need, waiting.reason)}
          submitLabel={waiting.submitLabel}
          {...signInAgainWays(methods, waiting.need)}
          onSignedIn={async (way) => {
            const then = waiting.then
            setWaiting(null)
            // Signed in just now, so the next change needs no second sign-in while the reload runs.
            onSecurityChange(afterSigningInAgain(security, way))
            // Busy, so the buttons that come back cannot start a second change meanwhile.
            setBusy(true)
            await then()
              .catch((caught: unknown) => setError(messageOf(caught)))
              .finally(() => setBusy(false))
          }}
          onCancel={() => setWaiting(null)}
        />
      ) : null}

      {waiting === null && !confirmingUnlink ? (
        linked ? (
          onlyWayIn ? (
            <p className="mt-2 text-xs text-ink/55">
              Google is your only way in. Add a password or a passkey before
              unlinking it.
            </p>
          ) : (
            <div className="mt-3">
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setNotice(null)
                  setError(null)
                  setConfirmingUnlink(true)
                }}
              >
                Unlink
              </Button>
            </div>
          )
        ) : (
          <div className="mt-3">
            <GoogleButton
              text="continue_with"
              disabled={busy}
              onCredential={(google) => void link(google)}
            />
          </div>
        )
      ) : null}
    </section>
  )
}

function messageOf(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Something went wrong. Try again.'
}
