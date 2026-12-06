'use client'

import { useId, useState, type FormEvent } from 'react'

import { useTurnstile } from '@/components/turnstile/use-turnstile'
import { Button } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'
import { useAccount } from '@/lib/account/account-provider'
import {
  GOOGLE_NEW_ACCOUNT_TEXT,
  GOOGLE_USERNAME_TAKEN_HINT,
} from '@/lib/account/account-text'
import { AccountApiError, type GoogleCredential } from '@/lib/account/api'
import {
  USERNAME_HINT,
  USERNAME_MAX_LENGTH,
  usernameIssue,
} from '@/lib/account/form-validation'
import { holdForHumanCheck, humanCheckToken } from '@/lib/account/human-check'

import { FormAlert } from './password-input'

export interface GoogleUsernameStepProps {
  /** What Google's button handed over; sent again with the username. */
  readonly google: GoogleCredential
  readonly onSignedIn: () => void
  readonly onBack: () => void
  /** Back to the Log in tab, for someone who already has an account. */
  readonly onLogIn: () => void
}

const GOOGLE_TOOK_TOO_LONG =
  'That took too long. Go back and press the Google button again.'

/**
 * Shown when Google confirmed who someone is but no account has their
 * Google account yet: they pick a username, and the account is made with
 * Google as its only way in.
 */
export function GoogleUsernameStep({
  google,
  onSignedIn,
  onBack,
  onLogIn,
}: GoogleUsernameStepProps) {
  const account = useAccount()
  const id = useId()
  // Making an account needs the quick human check, as the password sign-up does.
  const check = useTurnstile('signup')
  const [username, setUsername] = useState('')
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  // The name typed is taken, which may be the player's own account.
  const [taken, setTaken] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    const issue = usernameIssue(username)
    setFieldError(issue)
    setFormError(null)
    setTaken(false)
    if (issue) return

    const held = holdForHumanCheck(check, true)
    if (held !== undefined) {
      setFormError(held)
      return
    }
    const turnstile = humanCheckToken(check, true)

    setBusy(true)
    try {
      const result = await account.continueWithGoogle({
        ...google,
        username,
        ...turnstile,
      })
      if (result.kind === 'signed-in') {
        onSignedIn()
        return
      }
      setFormError(GOOGLE_TOOK_TOO_LONG)
    } catch (error) {
      showError(error)
    } finally {
      // A token works once, so a sent one is thrown away either way.
      if (turnstile.turnstileToken) check.reset()
    }
    setBusy(false)
  }

  const showError = (error: unknown) => {
    if (
      error instanceof AccountApiError &&
      (error.code === 'USERNAME_TAKEN' || error.code === 'INVALID_INPUT')
    ) {
      setFieldError(error.message)
      setTaken(error.code === 'USERNAME_TAKEN')
      return
    }
    if (error instanceof AccountApiError && error.code === 'GOOGLE_FAILED') {
      setFormError(GOOGLE_TOOK_TOO_LONG)
      return
    }
    setFormError(
      error instanceof Error
        ? error.message
        : 'Something went wrong. Try again.',
    )
  }

  const inputId = `${id}-username`
  const describedBy =
    [fieldError ? `${inputId}-error` : null, `${inputId}-hint`]
      .filter((part) => part !== null)
      .join(' ') || undefined

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <div>
        <h1 className="text-4xl font-bold tracking-[-0.05em]">
          New account: pick a username
        </h1>
        <p className="mt-3 leading-7 text-ink/65">
          Google confirmed it’s you. Your username is also the name other
          players see.
        </p>
        <p className="mt-2 text-sm leading-6 text-ink/65">
          {GOOGLE_NEW_ACCOUNT_TEXT}
        </p>
      </div>
      <div className="grid gap-1.5">
        <label htmlFor={inputId} className="text-sm font-bold">
          Username
        </label>
        <input
          id={inputId}
          name="username"
          value={username}
          onChange={(event) => {
            setUsername(event.target.value)
            setTaken(false)
            if (fieldError) setFieldError(usernameIssue(event.target.value))
          }}
          autoComplete="username"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          autoFocus
          maxLength={USERNAME_MAX_LENGTH}
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={describedBy}
          className={cx(
            'min-h-12 w-full rounded-xl border-2 bg-surface px-4 text-base outline-none focus:ring-4 focus:ring-accent/25',
            fieldError ? 'border-bad' : 'border-ink',
          )}
        />
        {fieldError ? (
          <p
            id={`${inputId}-error`}
            className="text-xs font-bold leading-5 text-bad"
          >
            {fieldError}
          </p>
        ) : null}
        <p id={`${inputId}-hint`} className="text-xs leading-5 text-ink/50">
          {USERNAME_HINT}
        </p>
      </div>
      {taken ? (
        <div className="grid gap-2 rounded-xl border border-ink/10 bg-paper p-3">
          <p className="text-sm">{GOOGLE_USERNAME_TAKEN_HINT}</p>
          <div>
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={onLogIn}
            >
              Back to log in
            </Button>
          </div>
        </div>
      ) : null}
      {check.widget}
      <FormAlert message={formError} />
      <Button type="submit" size="lg" block loading={busy}>
        Create account
      </Button>
      <Button variant="ghost" block disabled={busy} onClick={onBack}>
        Back
      </Button>
    </form>
  )
}
