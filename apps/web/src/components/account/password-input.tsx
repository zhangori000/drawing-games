'use client'

import { MAX_PASSWORD_LENGTH } from '@drawing-games/protocol'
import { useState, type Ref } from 'react'

import { Button } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'
import { usePressKeepingFocus } from '@/components/ui/use-press-keeping-focus'

export interface PasswordInputProps {
  readonly id: string
  readonly label: string
  readonly value: string
  readonly onChange: (value: string) => void
  readonly autoComplete: 'current-password' | 'new-password'
  readonly error?: string
  readonly hint?: string
  readonly inputRef?: Ref<HTMLInputElement>
  /** The form field name, for password managers. */
  readonly name?: string
  readonly onBlur?: () => void
}

/**
 * A labelled password field in the style of the account form. A new
 * password gets a Show button: there is no reset, so a typo nobody can see
 * could leave the account with a password nobody knows, and after the
 * password change's box it would be the only way in (master-key review,
 * MK-UX-1 and MK-UX-2). Sign-up uses it too, since the first password is the
 * master key (R3-PHONE-1). A current password needs none; a wrong one is
 * simply refused.
 */
export function PasswordInput(props: PasswordInputProps) {
  const [revealed, setRevealed] = useState(false)
  return props.autoComplete === 'new-password' ? (
    <PasswordField
      {...props}
      revealed={revealed}
      onToggleRevealed={() => setRevealed((shown) => !shown)}
    />
  ) : (
    <PasswordField {...props} />
  )
}

export interface PasswordFieldProps extends PasswordInputProps {
  /** Shows the typed text; only with `onToggleRevealed`. */
  readonly revealed?: boolean
  /** Present when the field offers Show and Hide. */
  readonly onToggleRevealed?: () => void
}

/** PasswordInput without its own state, so the shown and hidden looks can be tested. */
export function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  error,
  hint,
  inputRef,
  name,
  onBlur,
  revealed = false,
  onToggleRevealed,
}: PasswordFieldProps) {
  // Show and Hide keep focus in the field, so a phone keeps its keyboard
  // open and the caret where it was (R3-PHONE-2).
  const togglePress = usePressKeepingFocus(onToggleRevealed ?? doNothing)
  const describedBy =
    [error ? `${id}-error` : null, hint ? `${id}-hint` : null]
      .filter((part) => part !== null)
      .join(' ') || undefined
  const shown = onToggleRevealed !== undefined && revealed
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          name={name}
          type={shown ? 'text' : 'password'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          autoComplete={autoComplete}
          maxLength={MAX_PASSWORD_LENGTH}
          // Shown text is still a password: no spelling fixes or capitals.
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cx(
            'min-h-12 w-full rounded-xl border-2 bg-surface px-4 text-base outline-none focus:ring-4 focus:ring-accent/25',
            onToggleRevealed !== undefined && 'pr-20',
            error ? 'border-bad' : 'border-ink',
          )}
        />
        {onToggleRevealed ? (
          // The text says what a tap does, so it carries no aria-pressed,
          // which would need one name for both states. The spoken name says
          // what it shows, as the short visible text cannot (R3-PHONE-3).
          <Button
            size="sm"
            variant="ghost"
            aria-controls={id}
            aria-label={`${shown ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
            {...togglePress}
            className="absolute right-0.5 top-1/2 -translate-y-1/2"
          >
            {shown ? 'Hide' : 'Show'}
          </Button>
        ) : null}
      </div>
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

function doNothing(): void {}

/** A hidden username so password managers know which account this is. */
export function UsernameForPasswordManagers({
  username,
}: {
  readonly username: string
}) {
  return (
    <input
      type="text"
      name="username"
      autoComplete="username"
      value={username}
      readOnly
      hidden
    />
  )
}

export function FormAlert({ message }: { readonly message: string | null }) {
  if (!message) return null
  return (
    <p
      role="alert"
      className="rounded-xl border border-ink/10 bg-alert px-4 py-3 text-sm font-bold text-on-alert"
    >
      {message}
    </p>
  )
}
