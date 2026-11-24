'use client'

import {
  accountIdFromToken,
  MAX_PASSWORD_LENGTH,
  usernameSchema,
} from '@drawing-games/protocol'
import { useId, useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'
import { Modal } from '@/components/ui/modal'
import { useAccount } from '@/lib/account/account-provider'
import {
  USERNAME_MAX_LENGTH,
  currentPasswordIssue,
  newPasswordIssue,
  usernameIssue,
} from '@/lib/account/form-validation'
import { readAccountToken } from '@/lib/account/token-store'

import { useRoomSession } from '../room-session'

type Mode = 'signup' | 'login'

export type LinkPurpose = 'this-match' | 'next-matches'

export function AccountLinkModal({
  open,
  purpose,
  onClose,
  onLinked,
}: {
  readonly open: boolean
  readonly purpose: LinkPurpose
  readonly onClose: () => void
  readonly onLinked: () => void
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        purpose === 'this-match' ? 'Keep your stats' : 'Save your next matches'
      }
      description={
        purpose === 'this-match'
          ? 'A username and password — no email. This match and your word history and stats follow you to every room from now on.'
          : 'A username and password — no email. Your word history and stats follow you to every room from your next match on.'
      }
    >
      {open ? <AccountLinkForm onCancel={onClose} onLinked={onLinked} /> : null}
    </Modal>
  )
}

function AccountLinkForm({
  onCancel,
  onLinked,
}: {
  readonly onCancel: () => void
  readonly onLinked: () => void
}) {
  const account = useAccount()
  const { actions } = useRoomSession()
  const id = useId()
  const [mode, setMode] = useState<Mode>('signup')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    const name = usernameSchema.safeParse(username)
    if (!name.success) {
      setError(`Username: ${usernameIssue(username) ?? 'check it.'}`)
      return
    }
    const passwordError =
      mode === 'signup'
        ? newPasswordIssue(password)
        : currentPasswordIssue(password)
    if (passwordError) {
      setError(`Password: ${passwordError}`)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const signedIn = readAccountToken()
      if (signedIn === null || accountIdFromToken(signedIn) !== name.data) {
        if (mode === 'signup') {
          await account.signup({ username: name.data, password })
        } else {
          await account.login({ username: name.data, password })
        }
      }
      const token = readAccountToken()
      if (token) await actions.linkAccount(token)
      onLinked()
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message
          ? caught.message
          : 'Something went wrong. Try again.',
      )
      setBusy(false)
    }
  }

  const input =
    'min-h-12 w-full rounded-xl border border-black/10 bg-white px-4 text-base outline-none focus:ring-4 focus:ring-[#5c4cf2]/25'

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <div
        role="group"
        aria-label="Account"
        className="grid grid-cols-2 gap-1 rounded-xl border border-black/10 bg-white p-1"
      >
        {(['signup', 'login'] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={mode === option}
            onClick={() => {
              setMode(option)
              setError(null)
            }}
            className={cx(
              'min-h-11 rounded-xl text-sm font-bold transition',
              mode === option
                ? 'bg-[#181713] text-white'
                : 'text-black/60 hover:bg-black/5',
            )}
          >
            {option === 'signup' ? 'Sign up' : 'Log in'}
          </button>
        ))}
      </div>
      <div className="grid gap-1.5">
        <label htmlFor={`${id}-user`} className="text-sm font-bold">
          Username
        </label>
        <input
          id={`${id}-user`}
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          autoComplete="username"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={USERNAME_MAX_LENGTH}
          className={input}
        />
      </div>
      <div className="grid gap-1.5">
        <label htmlFor={`${id}-pass`} className="text-sm font-bold">
          Password
        </label>
        <input
          id={`${id}-pass`}
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          maxLength={MAX_PASSWORD_LENGTH}
          className={input}
        />
        {mode === 'signup' ? (
          <p className="text-xs text-black/50">
            At least 6 characters. There is no email reset, so keep it safe.
          </p>
        ) : null}
      </div>
      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-black/10 bg-[#ff6b4a] px-4 py-3 text-sm font-bold text-[#181713]"
        >
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Not now
        </Button>
        <Button type="submit" loading={busy}>
          {mode === 'signup' ? 'Create account' : 'Log in'}
        </Button>
      </div>
    </form>
  )
}
