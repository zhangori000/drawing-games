'use client'

import type {
  AccountSecurityView,
  AccountSignInMethods,
} from '@drawing-games/protocol'
import { useId, useRef, useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { useAccount } from '@/lib/account/account-provider'
import { AccountApiError } from '@/lib/account/api'
import {
  NEW_PASSWORD_HINT,
  currentPasswordIssue,
  newPasswordIssue,
} from '@/lib/account/form-validation'
import { passwordFormLead } from '@/lib/account/security-text'
import { removeOtherWaysInLabel } from '@/lib/account/sign-in-methods'

import {
  FormAlert,
  PasswordInput,
  UsernameForPasswordManagers,
} from './password-input'
import { RemoveOtherWaysInBox } from './remove-other-ways-in-box'

interface FieldErrors {
  current?: string
  next?: string
}

export interface ChangePasswordFormProps {
  readonly username: string
  /**
   * 'add' gives a password to an account that has none (made with Google, or
   * after Remove password): no current password, and nobody is signed out.
   */
  readonly mode?: 'change' | 'add'
  /**
   * The account's ways in, when known. A change offers one box to remove
   * every passkey and the Google link too, when there are any.
   */
  readonly methods?: AccountSignInMethods
  /** `removedOtherWaysIn` is true when the box was ticked. */
  readonly onChanged: (
    security: AccountSecurityView,
    removedOtherWaysIn: boolean,
  ) => void
  /**
   * Adding a password needs a recent sign-in (with Google, where Google is
   * the master key); called when the server asks for one.
   */
  readonly onNeedsSignIn?: () => void
  readonly onCancel: () => void
}

export function ChangePasswordForm({
  username,
  mode = 'change',
  methods,
  onChanged,
  onNeedsSignIn,
  onCancel,
}: ChangePasswordFormProps) {
  const adding = mode === 'add'
  const account = useAccount()
  const id = useId()
  const boxLabel =
    adding || methods === undefined ? null : removeOtherWaysInLabel(methods)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  // Unticked by default: removing every other way in is a step to choose.
  const [removeOthers, setRemoveOthers] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const currentRef = useRef<HTMLInputElement>(null)
  const nextRef = useRef<HTMLInputElement>(null)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    const found: FieldErrors = {
      current: adding ? undefined : currentPasswordIssue(current),
      next: newPasswordIssue(next),
    }
    setErrors(found)
    setFormError(null)
    if (found.current) return currentRef.current?.focus()
    if (found.next) return nextRef.current?.focus()

    const removedOtherWaysIn = boxLabel !== null && removeOthers
    setBusy(true)
    try {
      onChanged(
        await account.changePassword(adding ? null : current, next, {
          removeOtherWaysIn: removedOtherWaysIn,
        }),
        removedOtherWaysIn,
      )
    } catch (error) {
      if (
        error instanceof AccountApiError &&
        (error.code === 'REAUTH_REQUIRED' ||
          error.code === 'MASTER_KEY_REQUIRED') &&
        onNeedsSignIn
      ) {
        onNeedsSignIn()
      } else if (
        error instanceof AccountApiError &&
        error.code === 'WRONG_PASSWORD'
      ) {
        setErrors({ current: error.message })
        currentRef.current?.focus()
      } else if (
        error instanceof AccountApiError &&
        (error.code === 'PASSWORD_LEAKED' ||
          // When adding, the new password passed the local rules, so this is
          // about the account (another device added a password meanwhile).
          (error.code === 'INVALID_INPUT' && !adding))
      ) {
        setErrors({ next: error.message })
        nextRef.current?.focus()
      } else {
        setFormError(
          error instanceof Error
            ? error.message
            : 'Something went wrong. Try again.',
        )
      }
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="mt-4 grid gap-3">
      <p className="text-sm text-ink/65">{passwordFormLead(adding)}</p>
      <UsernameForPasswordManagers username={username} />
      {adding ? null : (
        <PasswordInput
          id={`${id}-current`}
          inputRef={currentRef}
          label="Current password"
          value={current}
          onChange={(value) => {
            setCurrent(value)
            if (errors.current) {
              setErrors((shown) => ({
                ...shown,
                current: currentPasswordIssue(value),
              }))
            }
          }}
          autoComplete="current-password"
          error={errors.current}
        />
      )}
      <PasswordInput
        id={`${id}-new`}
        inputRef={nextRef}
        label={adding ? 'Password' : 'New password'}
        value={next}
        onChange={(value) => {
          setNext(value)
          if (errors.next) {
            setErrors((shown) => ({ ...shown, next: newPasswordIssue(value) }))
          }
        }}
        autoComplete="new-password"
        error={errors.next}
        hint={NEW_PASSWORD_HINT}
      />
      {boxLabel ? (
        <RemoveOtherWaysInBox
          label={boxLabel}
          checked={removeOthers}
          onChange={setRemoveOthers}
        />
      ) : null}
      <FormAlert message={formError} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy}>
          {adding ? 'Add password' : 'Change password'}
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
