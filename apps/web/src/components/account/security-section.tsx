'use client'

import type { AccountSecurityView } from '@drawing-games/protocol'
import { useEffect, useId, useState } from 'react'

import { Button } from '@/components/ui/button'
import { useAccount } from '@/lib/account/account-provider'
import {
  passwordWarningText,
  SECURITY_SECTION_ID,
} from '@/lib/account/account-text'
import { AccountApiError } from '@/lib/account/api'
import {
  SECURITY_LOAD_FAILED_TEXT,
  masterKeyText,
  passwordChangedNotice,
  securityStatusText,
  signInAgainReason,
} from '@/lib/account/security-text'
import {
  afterSigningInAgain,
  signInAgainWays,
  signedInRecentlyFor,
  type SignInNeed,
} from '@/lib/account/sign-in-methods'

import { ChangePasswordForm } from './change-password-form'
import { GoogleSection } from './google-section'
import { PasskeysSection } from './passkeys-section'
import { FormAlert } from './password-input'
import { SecurityNotice } from './security-notice'
import { SignInAgainForm } from './sign-in-again-form'

type Panel = 'password' | 'add-password' | null

/** A change that needs a recent sign-in, waiting for the player to sign in again. */
interface WaitingForSignIn {
  readonly reason: string
  readonly submitLabel: string
  /** Any recent sign-in, or one with the master key (ADR 0015, decision t). */
  readonly need: SignInNeed
  /** Runs once the player signed in again. */
  readonly then: () => Promise<void>
}

// A new password would take Google's place as the master key, so adding one needs Google where Google is it.
const ADD_PASSWORD_SIGN_IN: Omit<WaitingForSignIn, 'then'> = {
  reason: 'For your safety, sign in again before adding a password.',
  submitLabel: 'Sign in again',
  need: 'master-key',
}

/**
 * The account page's Security block: how many devices are signed in, one
 * line on the master key (the way in that can remove every other one,
 * decision t), Change password (or Add a password) and Sign out other
 * devices, then the
 * Passkeys and Google blocks. After a password change or signing out other
 * devices, one line names the ways in that still work, so the owner can
 * remove one they never added in the blocks below.
 */
export function SecuritySection() {
  const account = useAccount()
  const headingId = useId()
  const {
    loadSecurity,
    signOutOtherDevices,
    passwordWarning,
    token,
    username,
  } = account
  const [security, setSecurity] = useState<AccountSecurityView | null>(null)
  const [panel, setPanel] = useState<Panel>(null)
  const [waiting, setWaiting] = useState<WaitingForSignIn | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [showWaysInLeft, setShowWaysInLeft] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)

  useEffect(() => {
    let current = true
    loadSecurity().then(
      (loaded) => {
        if (current) {
          setSecurity(loaded)
          setLoadFailed(false)
        }
      },
      () => {
        if (current) setLoadFailed(true)
      },
    )
    return () => {
      current = false
    }
    // Loads again when signing in again replaces the session, and on Try again.
  }, [loadSecurity, token, loadAttempt])

  const status = securityStatusText(security?.sessionCount ?? null, loadFailed)
  const hasPassword = security?.methods.password

  const reset = () => {
    setNotice(null)
    setShowWaysInLeft(false)
    setError(null)
  }

  /** After other devices were signed out: the ways in that still work, for the owner to check. */
  const showSignedOut = (updated: AccountSecurityView) => {
    setSecurity(updated)
    setShowWaysInLeft(true)
  }

  const signOutOthersNow = async () => {
    showSignedOut(await signOutOtherDevices())
    setNotice('Your other devices are signed out.')
  }

  /**
   * Runs a change that needs a recent sign-in, or asks to sign in again
   * first when this one is older than 10 minutes, or did not use the master
   * key the change needs.
   */
  const withFreshSignIn = async (waitingFor: WaitingForSignIn) => {
    reset()
    if (security && !signedInRecentlyFor(security, waitingFor.need)) {
      setPanel(null)
      setWaiting(waitingFor)
      return
    }
    setBusy(true)
    try {
      await waitingFor.then()
    } catch (caught) {
      if (
        caught instanceof AccountApiError &&
        (caught.code === 'REAUTH_REQUIRED' ||
          caught.code === 'MASTER_KEY_REQUIRED')
      ) {
        setPanel(null)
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

  const openAddPassword = async () => setPanel('add-password')

  if (!username) return null

  return (
    <section
      id={SECURITY_SECTION_ID}
      aria-labelledby={headingId}
      className="mt-6 scroll-mt-4 border-t border-ink/10 pt-5"
    >
      <h2 id={headingId} className="text-xl font-bold tracking-[-0.02em]">
        Security
      </h2>
      {status ? <p className="mt-1 text-sm text-ink/60">{status}</p> : null}
      {security ? (
        <p className="mt-1 text-sm text-ink/60">
          {masterKeyText(security.methods)}
        </p>
      ) : null}
      {status === null ? (
        <p role="alert" className="mt-1 text-sm text-ink/70">
          {SECURITY_LOAD_FAILED_TEXT}{' '}
          <button
            type="button"
            className="font-semibold underline underline-offset-2"
            onClick={() => {
              setLoadFailed(false)
              setLoadAttempt((attempt) => attempt + 1)
            }}
          >
            Try again
          </button>
        </p>
      ) : null}

      {passwordWarning && hasPassword === true && panel !== 'password' ? (
        <p className="mt-3 rounded-xl border border-ink/10 bg-paper p-3 text-sm">
          {passwordWarningText(passwordWarning)}
        </p>
      ) : null}

      {notice ? (
        <SecurityNotice
          notice={notice}
          waysInLeftOf={showWaysInLeft && security ? security.methods : null}
        />
      ) : null}
      {error ? (
        <div className="mt-3">
          <FormAlert message={error} />
        </div>
      ) : null}

      {panel === null && waiting === null ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {hasPassword === true ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                reset()
                setPanel('password')
              }}
            >
              Change password
            </Button>
          ) : null}
          {hasPassword === false ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() =>
                void withFreshSignIn({
                  ...ADD_PASSWORD_SIGN_IN,
                  then: openAddPassword,
                })
              }
            >
              Add a password
            </Button>
          ) : null}
          {security && security.sessionCount > 1 ? (
            <Button
              size="sm"
              variant="secondary"
              loading={busy}
              onClick={() =>
                void withFreshSignIn({
                  reason:
                    'For your safety, sign in again to sign out your other devices.',
                  submitLabel: 'Sign out other devices',
                  need: 'master-key',
                  then: signOutOthersNow,
                })
              }
            >
              Sign out other devices
            </Button>
          ) : null}
        </div>
      ) : null}

      {panel === 'password' ? (
        <ChangePasswordForm
          username={username}
          {...(security ? { methods: security.methods } : {})}
          onChanged={(updated, removedOtherWaysIn) => {
            const before = security
            showSignedOut(updated)
            setPanel(null)
            setNotice(
              passwordChangedNotice(
                removedOtherWaysIn,
                before?.methods,
                before?.sessionCount,
              ),
            )
          }}
          onCancel={() => setPanel(null)}
        />
      ) : null}

      {panel === 'add-password' ? (
        <ChangePasswordForm
          username={username}
          mode="add"
          onChanged={(updated) => {
            setSecurity(updated)
            setPanel(null)
            setNotice(
              'Password added. You can log in with your username and password now.',
            )
          }}
          onNeedsSignIn={() => {
            setPanel(null)
            setWaiting({ ...ADD_PASSWORD_SIGN_IN, then: openAddPassword })
          }}
          onCancel={() => setPanel(null)}
        />
      ) : null}

      {waiting ? (
        <SignInAgainForm
          username={username}
          reason={signInAgainReason(
            security?.methods,
            waiting.need,
            waiting.reason,
          )}
          submitLabel={waiting.submitLabel}
          {...signInAgainWays(security?.methods, waiting.need)}
          onSignedIn={async (way) => {
            const then = waiting.then
            setWaiting(null)
            // Signed in just now, so the next change needs no second sign-in while the reload runs.
            setSecurity((known) => known && afterSigningInAgain(known, way))
            // Busy, so the buttons that come back cannot start a second change meanwhile.
            setBusy(true)
            await then()
              .catch((caught: unknown) => setError(messageOf(caught)))
              .finally(() => setBusy(false))
          }}
          onCancel={() => setWaiting(null)}
        />
      ) : null}

      <PasskeysSection
        username={username}
        security={security}
        onSecurityChange={setSecurity}
      />
      <GoogleSection
        username={username}
        security={security}
        onSecurityChange={setSecurity}
      />
    </section>
  )
}

function messageOf(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Something went wrong. Try again.'
}
