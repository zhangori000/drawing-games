'use client'

import type { AccountSecurityView } from '@drawing-games/protocol'
import { useId, useRef, useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { useAccount } from '@/lib/account/account-provider'
import { AccountApiError } from '@/lib/account/api'
import { currentPasswordIssue } from '@/lib/account/form-validation'

import {
  FormAlert,
  PasswordInput,
  UsernameForPasswordManagers,
} from './password-input'

export interface RemovePasswordFormProps {
  readonly username: string
  /** The question, with what the player signs in with afterwards. */
  readonly question: string
  readonly onRemoved: (security: AccountSecurityView) => void
  readonly onCancel: () => void
}

/**
 * The confirm step for Remove password. Only the password can remove the
 * password (ADR 0015, decision t), so it asks for it here, however recently
 * the player signed in: a passkey or Google someone else added can never
 * take it away.
 */
export function RemovePasswordForm({
  username,
  question,
  onRemoved,
  onCancel,
}: RemovePasswordFormProps) {
  const account = useAccount()
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [password, setPassword] = useState('')
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    const issue = currentPasswordIssue(password)
    setFieldError(issue)
    setFormError(null)
    if (issue) return inputRef.current?.focus()

    setBusy(true)
    try {
      onRemoved(await account.removePassword(password))
    } catch (error) {
      if (error instanceof AccountApiError && error.code === 'WRONG_PASSWORD') {
        setFieldError(error.message)
        inputRef.current?.focus()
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
    <form
      onSubmit={submit}
      noValidate
      className="mt-3 grid gap-2 rounded-xl border border-ink/10 bg-paper p-3"
    >
      <p className="text-sm">{question}</p>
      <UsernameForPasswordManagers username={username} />
      <PasswordInput
        id={`${id}-password`}
        inputRef={inputRef}
        label="Your password"
        value={password}
        onChange={(value) => {
          setPassword(value)
          if (fieldError) setFieldError(currentPasswordIssue(value))
        }}
        autoComplete="current-password"
        error={fieldError}
      />
      <FormAlert message={formError} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" variant="dark" loading={busy}>
          Remove password
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={onCancel}>
          Keep it
        </Button>
      </div>
    </form>
  )
}
