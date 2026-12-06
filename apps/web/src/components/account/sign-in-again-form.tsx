'use client'

import type { SignInWay } from '@drawing-games/protocol'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'

import { useTurnstile } from '@/components/turnstile/use-turnstile'
import { Button } from '@/components/ui/button'
import { useAccount } from '@/lib/account/account-provider'
import { humanCheckAskedText } from '@/lib/account/account-text'
import { AccountApiError, type GoogleCredential } from '@/lib/account/api'
import { currentPasswordIssue } from '@/lib/account/form-validation'
import { googleClientId } from '@/lib/account/google'
import { holdForHumanCheck, humanCheckToken } from '@/lib/account/human-check'
import { usePasskeysSupported } from '@/lib/account/passkeys'
import { wrongPasswordAgainText } from '@/lib/account/security-text'
import { signInAgainLayout } from '@/lib/account/sign-in-methods'

import { GoogleButton } from './google-button'
import {
  FormAlert,
  PasswordInput,
  UsernameForPasswordManagers,
} from './password-input'

export interface SignInAgainFormProps {
  readonly username: string
  /** One plain sentence saying why signing in again is needed now. */
  readonly reason: string
  readonly submitLabel: string
  /**
   * False once the owner removed the password, or when only Google will do:
   * the password field is left out.
   */
  readonly hasPassword?: boolean
  /** True when a passkey may sign in: the account has one this browser might hold. */
  readonly hasPasskey?: boolean
  /** True when Google may sign in. */
  readonly hasGoogle?: boolean
  /** Runs after the new sign-in replaced the old one, with the way it used. */
  readonly onSignedIn: (way: SignInWay) => Promise<void>
  readonly onCancel: () => void
}

type Busy = 'password' | 'passkey' | 'google' | null

/**
 * Asks the player to sign in again before a change that needs a recent
 * sign-in (the server's REAUTH_REQUIRED), with the password, a passkey or
 * Google; or, for a change only the master key may make
 * (MASTER_KEY_REQUIRED), with just that way in, which the caller passes as
 * the only one. Signing in starts a new session, which replaces this one.
 * It opens in place of the button just tapped, so it takes focus itself and
 * names the form after its reason, for screen readers.
 */
export function SignInAgainForm({
  username,
  reason,
  submitLabel,
  hasPassword = true,
  hasPasskey = false,
  hasGoogle = false,
  onSignedIn,
  onCancel,
}: SignInAgainFormProps) {
  const account = useAccount()
  const id = useId()
  const check = useTurnstile('login')
  const passkeysWork = usePasskeysSupported()
  const offerPasskey = hasPasskey && passkeysWork
  const offerGoogle = hasGoogle && googleClientId() !== null
  const [password, setPassword] = useState('')
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [needsCheck, setNeedsCheck] = useState(false)
  const [busy, setBusy] = useState<Busy>(null)
  const layout = signInAgainLayout(hasPassword, offerPasskey)
  const onlyThePassword = hasPassword && !offerPasskey && !offerGoogle
  const passwordRef = useRef<HTMLInputElement>(null)
  const passkeyRef = useRef<HTMLButtonElement>(null)
  const reasonRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    const target =
      layout.focus === 'password'
        ? passwordRef.current
        : layout.focus === 'passkey'
          ? passkeyRef.current
          : reasonRef.current
    target?.focus()
  }, [layout.focus])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy || !hasPassword) return
    const issue = currentPasswordIssue(password)
    setFieldError(issue)
    setFormError(null)
    if (issue) return
    const held = holdForHumanCheck(check, needsCheck)
    if (held !== undefined) {
      setFormError(held)
      return
    }

    setBusy('password')
    try {
      await account.signInAgain(
        password,
        humanCheckToken(check, needsCheck).turnstileToken,
      )
      await onSignedIn('password')
    } catch (error) {
      if (error instanceof AccountApiError) {
        if (error.code === 'INVALID_CREDENTIALS') {
          setFieldError(wrongPasswordAgainText(onlyThePassword))
        } else {
          if (error.code === 'TURNSTILE_REQUIRED') {
            // The check usually runs unseen, so there is nothing to finish: just tap again.
            setNeedsCheck(true)
            setFormError(humanCheckAskedText(submitLabel))
          } else {
            setFormError(error.message)
          }
        }
      } else {
        setFormError('Something went wrong. Try again.')
      }
    } finally {
      if (needsCheck) check.reset()
      setBusy(null)
    }
  }

  const signInWithPasskeyAgain = async () => {
    if (busy) return
    setFormError(null)
    setBusy('passkey')
    try {
      await account.signInAgainWithPasskey()
      await onSignedIn('passkey')
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : 'Something went wrong. Try again.',
      )
    } finally {
      setBusy(null)
    }
  }

  const signInWithGoogleAgain = async (google: GoogleCredential) => {
    if (busy) return
    setFormError(null)
    setBusy('google')
    try {
      await account.signInAgainWithGoogle(google)
      await onSignedIn('google')
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : 'Something went wrong. Try again.',
      )
    } finally {
      setBusy(null)
    }
  }

  const cancel = (
    <Button variant="ghost" onClick={onCancel} disabled={busy !== null}>
      Cancel
    </Button>
  )

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby={`${id}-reason`}
      className="mt-4 grid gap-3"
    >
      <p
        id={`${id}-reason`}
        ref={reasonRef}
        tabIndex={-1}
        className="text-sm text-ink/65 outline-none"
      >
        {reason}
      </p>
      {hasPassword ? (
        <>
          <UsernameForPasswordManagers username={username} />
          <PasswordInput
            id={`${id}-password`}
            label="Your password"
            value={password}
            onChange={(value) => {
              setPassword(value)
              if (fieldError) setFieldError(currentPasswordIssue(value))
            }}
            autoComplete="current-password"
            error={fieldError}
            inputRef={passwordRef}
          />
          {needsCheck ? check.widget : null}
        </>
      ) : null}
      {!hasPassword && !offerPasskey && !offerGoogle ? (
        <p className="text-sm text-ink/65">
          {hasPasskey
            ? 'This browser can’t use passkeys. Open Dual Draw where your passkey is to do this.'
            : 'Sign in with Google isn’t available on this page right now. Try again later.'}
        </p>
      ) : null}
      <FormAlert message={formError} />
      {hasPassword || offerPasskey ? (
        <div className="flex flex-wrap gap-2">
          {hasPassword ? (
            <Button
              type="submit"
              loading={busy === 'password'}
              disabled={busy !== null}
            >
              {submitLabel}
            </Button>
          ) : null}
          {offerPasskey ? (
            <Button
              ref={passkeyRef}
              variant={hasPassword ? 'secondary' : 'primary'}
              loading={busy === 'passkey'}
              disabled={busy !== null}
              onClick={() => void signInWithPasskeyAgain()}
            >
              Use a passkey
            </Button>
          ) : null}
          {layout.cancelLast ? null : cancel}
        </div>
      ) : null}
      {offerGoogle ? (
        <GoogleButton
          text="continue_with"
          disabled={busy !== null}
          onCredential={(google) => void signInWithGoogleAgain(google)}
        />
      ) : null}
      {layout.cancelLast ? <div className="flex">{cancel}</div> : null}
    </form>
  )
}
