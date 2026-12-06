'use client'

import { MAX_DISPLAY_NAME_LENGTH } from '@drawing-games/game-core'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react'

import { GoogleButton } from '@/components/account/google-button'
import { GoogleUsernameStep } from '@/components/account/google-username-step'
import { PasswordInput } from '@/components/account/password-input'
import { SecuritySection } from '@/components/account/security-section'
import { useTurnstile } from '@/components/turnstile/use-turnstile'
import { Button, buttonClassName } from '@/components/ui/button'
import { usePressKeepingFocus } from '@/components/ui/use-press-keeping-focus'
import { cx } from '@/components/ui/cx'
import { useAccount } from '@/lib/account/account-provider'
import {
  SIGN_IN_ENDED_TEXT,
  accountFormStartMode,
  accountIntroText,
  humanCheckAskedText,
} from '@/lib/account/account-text'
import { AccountApiError, type GoogleCredential } from '@/lib/account/api'
import {
  NEW_PASSWORD_HINT,
  USERNAME_HINT,
  USERNAME_MAX_LENGTH,
  accountFormPasswordAutoComplete,
  currentPasswordIssue,
  displayNameIssue,
  newPasswordIssue,
  usernameIssue,
} from '@/lib/account/form-validation'
import { googleClientId } from '@/lib/account/google'
import { holdForHumanCheck, humanCheckToken } from '@/lib/account/human-check'
import { NO_PASSKEYS_IN_THIS_BROWSER } from '@/lib/account/passkey-text'
import {
  PasskeyPromptError,
  usePasskeysMissing,
  usePasskeysSupported,
} from '@/lib/account/passkeys'

type Mode = 'signup' | 'login'

interface FieldErrors {
  username?: string
  password?: string
  displayName?: string
}

const FIELD_ORDER = ['username', 'password', 'displayName'] as const

export interface AccountFormProps {
  readonly next: string | null
  readonly initialMode: Mode
}

export function AccountForm({ next, initialMode }: AccountFormProps) {
  const account = useAccount()
  const router = useRouter()
  const baseId = useId()
  const [mode, setMode] = useState<Mode>(() =>
    accountFormStartMode(initialMode, account.signedOutReason),
  )
  // When the server ends the session while this page is open, open Log in
  // and say why, rather than landing on Sign up with no word.
  const [seenSignedOutReason, setSeenSignedOutReason] = useState(
    account.signedOutReason,
  )
  if (account.signedOutReason !== seenSignedOutReason) {
    setSeenSignedOutReason(account.signedOutReason)
    if (account.signedOutReason === 'ended') setMode('login')
  }
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [passkeyBusy, setPasskeyBusy] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  // Google confirmed who this is, but no account has their Google account yet.
  const [googleNeedsUsername, setGoogleNeedsUsername] =
    useState<GoogleCredential | null>(null)
  const googleOn = googleClientId() !== null
  const passkeysSupported = usePasskeysSupported()
  const passkeysMissing = usePasskeysMissing()
  // Sign-up always sends the quick human check when this site has one;
  // sign-in sends it only after the server asks (repeated failed sign-ins).
  const signupCheck = useTurnstile('signup')
  const loginCheck = useTurnstile('login')
  const [loginNeedsCheck, setLoginNeedsCheck] = useState(false)
  const humanCheck = mode === 'signup' ? signupCheck : loginCheck
  const humanCheckNeeded = mode === 'signup' ? true : loginNeedsCheck
  const destination = next ?? '/me'
  const usernameRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const displayNameRef = useRef<HTMLInputElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const submitWithoutBlurringTheField = usePressKeepingFocus(() =>
    formRef.current?.requestSubmit(),
  )

  const passwordIssueFor = (value: string) =>
    mode === 'signup' ? newPasswordIssue(value) : currentPasswordIssue(value)

  const validate = (): FieldErrors => {
    const found: FieldErrors = {}
    const usernameError = usernameIssue(username)
    if (usernameError) found.username = usernameError
    const passwordError = passwordIssueFor(password)
    if (passwordError) found.password = passwordError
    if (mode === 'signup') {
      const displayNameError = displayNameIssue(displayName)
      if (displayNameError) found.displayName = displayNameError
    }
    return found
  }

  const recheck = (
    field: keyof FieldErrors,
    issue: string | undefined,
  ): void => {
    setErrors((current) =>
      current[field] === undefined ? current : { ...current, [field]: issue },
    )
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const found = validate()
    setErrors(found)
    setFormError(null)
    const firstInvalid = FIELD_ORDER.find((field) => found[field])
    if (firstInvalid) {
      const input = {
        username: usernameRef,
        password: passwordRef,
        displayName: displayNameRef,
      }[firstInvalid].current
      input?.focus()
      return
    }
    if (submitting) return
    const held = holdForHumanCheck(humanCheck, humanCheckNeeded)
    if (held !== undefined) {
      setFormError(held)
      return
    }
    const turnstile = humanCheckToken(humanCheck, humanCheckNeeded)

    setSubmitting(true)
    try {
      if (mode === 'signup') {
        await account.signup({
          username,
          password,
          ...(displayName.trim() ? { displayName: displayName.trim() } : {}),
          ...turnstile,
        })
      } else {
        await account.login({ username, password, ...turnstile })
      }
      router.replace(destination)
    } catch (error) {
      showSubmitError(error)
      setSubmitting(false)
    } finally {
      // A token works once, so a sent one is thrown away either way.
      if (turnstile.turnstileToken) humanCheck.reset()
    }
  }

  const showSubmitError = (error: unknown) => {
    if (error instanceof AccountApiError && error.code === 'PASSWORD_LEAKED') {
      setErrors((current) => ({ ...current, password: error.message }))
      passwordRef.current?.focus()
      return
    }
    const askedForCheck =
      error instanceof AccountApiError && error.code === 'TURNSTILE_REQUIRED'
    if (askedForCheck && mode === 'login') setLoginNeedsCheck(true)
    if (askedForCheck) {
      // The check usually runs unseen, so there is nothing to finish: just tap again.
      setFormError(
        humanCheckAskedText(mode === 'signup' ? 'Create account' : 'Log in'),
      )
      return
    }
    setFormError(
      error instanceof Error
        ? error.message
        : 'Something went wrong. Try again.',
    )
  }

  /** Usernameless: the browser offers the passkeys it has for this site. */
  const signInWithPasskey = async () => {
    if (submitting) return
    setErrors({})
    setFormError(null)
    setSubmitting(true)
    setPasskeyBusy(true)
    try {
      await account.loginWithPasskey()
      router.replace(destination)
    } catch (error) {
      const cancelled =
        error instanceof PasskeyPromptError && error.problem === 'cancelled'
      if (!cancelled) {
        setFormError(
          error instanceof Error
            ? error.message
            : 'Something went wrong. Try again.',
        )
      }
      setSubmitting(false)
      setPasskeyBusy(false)
    }
  }

  /** Signs in with Google, or asks for a username when the Google account is new here. */
  const continueWithGoogle = async (google: GoogleCredential) => {
    if (submitting) return
    setErrors({})
    setFormError(null)
    setSubmitting(true)
    setGoogleBusy(true)
    try {
      const result = await account.continueWithGoogle(google)
      if (result.kind === 'signed-in') {
        router.replace(destination)
        return
      }
      setGoogleNeedsUsername(google)
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : 'Something went wrong. Try again.',
      )
    }
    setSubmitting(false)
    setGoogleBusy(false)
  }

  const switchMode = (nextMode: Mode) => {
    setMode(nextMode)
    setErrors({})
    setFormError(null)
  }

  if (account.status === 'signed-in' && !submitting) {
    return (
      <Shell>
        <h1 className="text-4xl font-bold tracking-[-0.05em]">
          You&apos;re signed in
        </h1>
        <p className="mt-3 text-ink/65">
          Playing as <strong>@{account.username}</strong>. Your word history and
          stats are saved after every match.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href={destination} className={buttonClassName('primary', 'md')}>
            {next ? 'Continue' : 'See your stats'}
          </Link>
          <Button variant="secondary" onClick={() => void account.logout()}>
            Sign out
          </Button>
        </div>
        <SecuritySection />
      </Shell>
    )
  }

  if (googleNeedsUsername) {
    return (
      <Shell>
        <GoogleUsernameStep
          google={googleNeedsUsername}
          onSignedIn={() => {
            setSubmitting(true)
            router.replace(destination)
          }}
          onBack={() => setGoogleNeedsUsername(null)}
          onLogIn={() => {
            setGoogleNeedsUsername(null)
            switchMode('login')
          }}
        />
      </Shell>
    )
  }

  const tabs: { id: Mode; label: string }[] = [
    { id: 'signup', label: 'Sign up' },
    { id: 'login', label: 'Log in' },
  ]

  return (
    <Shell>
      <h1 className="text-4xl font-bold tracking-[-0.05em]">Quick account</h1>
      <p className="mt-3 leading-7 text-ink/65">{accountIntroText(googleOn)}</p>
      {account.signedOutReason === 'ended' && mode === 'login' ? (
        <p role="status" className="mt-3 text-sm font-bold text-ink">
          {SIGN_IN_ENDED_TEXT}
        </p>
      ) : null}

      <div
        role="tablist"
        aria-label="Account"
        className="mt-6 grid grid-cols-2 gap-1 rounded-xl border border-ink/10 bg-surface p-1"
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`${baseId}-tab-${tab.id}`}
            aria-selected={mode === tab.id}
            aria-controls={`${baseId}-panel`}
            onClick={() => switchMode(tab.id)}
            className={cx(
              'min-h-11 rounded-xl text-sm font-bold transition',
              mode === tab.id
                ? 'bg-ink text-paper'
                : 'text-ink/60 hover:bg-ink/5',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <form
        ref={formRef}
        id={`${baseId}-panel`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${mode}`}
        onSubmit={submit}
        noValidate
        className="mt-5 grid gap-4"
      >
        <Field
          id={`${baseId}-username`}
          label="Username"
          hint={mode === 'signup' ? USERNAME_HINT : undefined}
          error={errors.username}
        >
          <input
            ref={usernameRef}
            id={`${baseId}-username`}
            name="username"
            value={username}
            onChange={(event) => {
              setUsername(event.target.value)
              recheck('username', usernameIssue(event.target.value))
            }}
            onBlur={() => {
              if (username) {
                setErrors((current) => ({
                  ...current,
                  username: usernameIssue(username),
                }))
              }
            }}
            autoComplete="username"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={USERNAME_MAX_LENGTH}
            aria-invalid={errors.username ? true : undefined}
            aria-describedby={describedBy(
              `${baseId}-username`,
              errors.username,
              mode === 'signup',
            )}
            className={inputClass(Boolean(errors.username))}
          />
        </Field>

        {/* Sign-up's password gets Show, as every new password does: it is
            the master key, and a typo nobody saw has no reset (R3-PHONE-1). */}
        <PasswordInput
          id={`${baseId}-password`}
          name="password"
          label="Password"
          value={password}
          onChange={(value) => {
            setPassword(value)
            recheck('password', passwordIssueFor(value))
          }}
          onBlur={() => {
            if (password && mode === 'signup') {
              setErrors((current) => ({
                ...current,
                password: newPasswordIssue(password),
              }))
            }
          }}
          autoComplete={accountFormPasswordAutoComplete(mode)}
          error={errors.password}
          hint={mode === 'signup' ? NEW_PASSWORD_HINT : undefined}
          inputRef={passwordRef}
        />

        {mode === 'signup' ? (
          <Field
            id={`${baseId}-display`}
            label="Display name (optional)"
            hint="What other players see. Defaults to your username."
            error={errors.displayName}
          >
            <input
              ref={displayNameRef}
              id={`${baseId}-display`}
              name="displayName"
              value={displayName}
              onChange={(event) => {
                setDisplayName(event.target.value)
                recheck('displayName', displayNameIssue(event.target.value))
              }}
              autoComplete="nickname"
              autoCorrect="off"
              spellCheck={false}
              maxLength={MAX_DISPLAY_NAME_LENGTH}
              aria-invalid={errors.displayName ? true : undefined}
              aria-describedby={describedBy(
                `${baseId}-display`,
                errors.displayName,
                true,
              )}
              className={inputClass(Boolean(errors.displayName))}
            />
          </Field>
        ) : null}

        {mode === 'signup'
          ? signupCheck.widget
          : loginNeedsCheck
            ? loginCheck.widget
            : null}

        {formError ? (
          <p
            role="alert"
            className="rounded-xl border border-ink/10 bg-alert px-4 py-3 text-sm font-bold text-on-alert"
          >
            {formError}
          </p>
        ) : null}

        <Button
          type="submit"
          size="lg"
          block
          loading={submitting && !passkeyBusy && !googleBusy}
          disabled={passkeyBusy || googleBusy}
          {...submitWithoutBlurringTheField}
        >
          {mode === 'signup' ? 'Create account' : 'Log in'}
        </Button>
        {mode === 'login' && passkeysSupported ? (
          <Button
            variant="secondary"
            size="lg"
            block
            loading={passkeyBusy}
            disabled={submitting && !passkeyBusy}
            onClick={() => void signInWithPasskey()}
          >
            Log in with a passkey
          </Button>
        ) : null}
        {googleOn ? (
          <>
            <p
              aria-hidden="true"
              className="flex items-center gap-3 text-xs font-bold text-ink/45 before:h-px before:flex-1 before:bg-ink/10 after:h-px after:flex-1 after:bg-ink/10"
            >
              or
            </p>
            <GoogleButton
              key={mode}
              text={mode === 'signup' ? 'signup_with' : 'signin_with'}
              disabled={submitting}
              onCredential={(google) => void continueWithGoogle(google)}
            />
          </>
        ) : null}
        {mode === 'login' && passkeysMissing ? (
          <p className="text-center text-xs text-ink/55">
            {NO_PASSKEYS_IN_THIS_BROWSER}
          </p>
        ) : null}
        <p className="text-center text-sm text-ink/55">
          {mode === 'signup' ? 'Already have one? ' : 'New here? '}
          <button
            type="button"
            onClick={() => switchMode(mode === 'signup' ? 'login' : 'signup')}
            className="inline-flex min-h-11 items-center px-1 align-middle font-bold text-accent underline underline-offset-4"
          >
            {mode === 'signup' ? 'Log in' : 'Create an account'}
          </button>
        </p>
      </form>
    </Shell>
  )
}

function Shell({ children }: { readonly children: ReactNode }) {
  return (
    <main className="min-h-dvh bg-paper px-3 py-6 text-ink sm:py-10">
      <div className="mx-auto max-w-md">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-ink/60 hover:text-ink"
        >
          <span aria-hidden="true">←</span> Back to Dual Draw
        </Link>
        <div className="mt-4 rounded-xl border border-ink/10 bg-surface p-4 sm:p-8">
          {children}
        </div>
      </div>
    </main>
  )
}

function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  readonly id: string
  readonly label: string
  readonly hint?: string
  readonly error?: string
  readonly children: ReactNode
}) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs font-bold leading-5 text-bad">
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs leading-5 text-ink/50">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

function describedBy(
  id: string,
  error: string | undefined,
  hasHint: boolean,
): string | undefined {
  const ids = [error ? `${id}-error` : null, hasHint ? `${id}-hint` : null]
  const joined = ids.filter((part) => part !== null).join(' ')
  return joined || undefined
}

function inputClass(invalid: boolean): string {
  return cx(
    'min-h-12 w-full rounded-xl border-2 bg-surface px-4 text-base outline-none focus:ring-4 focus:ring-accent/25',
    invalid ? 'border-bad' : 'border-ink',
  )
}
