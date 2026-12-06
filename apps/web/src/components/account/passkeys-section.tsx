'use client'

import {
  MAX_PASSKEY_NICKNAME_LENGTH,
  MAX_PASSKEYS_PER_ACCOUNT,
  type AccountSecurityView,
  type PasskeyChangeResponse,
  type PasskeyView,
} from '@drawing-games/protocol'
import { useEffect, useId, useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'
import { useAccount } from '@/lib/account/account-provider'
import { AccountApiError } from '@/lib/account/api'
import { googleClientId } from '@/lib/account/google'
import {
  PASSKEY_EXPLAINER,
  PASSKEYS_CANT_BE_ADDED_HERE,
  REMOVED_PASSKEY_STAYS_ON_DEVICE,
  REMOVED_PASSKEYS_STAY_ON_DEVICES,
  passkeyRowDetail,
} from '@/lib/account/passkey-text'
import {
  PasskeyPromptError,
  passkeysSwitchedOn,
  usePasskeysMissing,
  usePasskeysSupported,
} from '@/lib/account/passkeys'
import {
  signInAgainReason,
  withOtherDevicesSignedOut,
  withOtherDevicesWarning,
} from '@/lib/account/security-text'
import {
  afterSigningInAgain,
  canOfferPasswordRemoval,
  canOfferRemovingEveryPasskey,
  canOfferRemovingOnePasskey,
  otherWaysInText,
  passkeyIsOnlyWayIn,
  removePasswordQuestion,
  signInAgainWays,
  signedInRecentlyFor,
  type SignInNeed,
} from '@/lib/account/sign-in-methods'

import { FormAlert } from './password-input'
import { RemovePasswordForm } from './remove-password-form'
import { SignInAgainForm } from './sign-in-again-form'

export interface PasskeysSectionProps {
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
  /** Runs after signing in again; null when the player should tap again (the passkey prompt needs a fresh tap). */
  readonly then: (() => Promise<void>) | null
}

type Confirming =
  | { readonly kind: 'remove'; readonly passkey: PasskeyView }
  | { readonly kind: 'every' }
  | { readonly kind: 'password' }
  | null

/**
 * The account page's Passkeys block: what a passkey is, the account's
 * passkeys with rename and remove, Add a passkey, and Remove password once
 * a passkey or Google can sign in instead. Where Google is the master key,
 * one Remove every passkey too. Buttons that need the browser's passkey
 * prompt stay hidden where the browser has none.
 */
export function PasskeysSection({
  username,
  security,
  onSecurityChange,
}: PasskeysSectionProps) {
  const account = useAccount()
  const headingId = useId()
  const { listPasskeys, token } = account
  const supported = usePasskeysSupported()
  // Says why Add a passkey is missing, only once the browser is known to lack passkeys.
  const missing = usePasskeysMissing()
  const [passkeys, setPasskeys] = useState<PasskeyView[] | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<Confirming>(null)
  const [waiting, setWaiting] = useState<WaitingForSignIn | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [nowMs] = useState(() => Date.now())

  useEffect(() => {
    let current = true
    listPasskeys().then(
      (loaded) => {
        if (current) setPasskeys(loaded)
      },
      (caught: unknown) => {
        if (current) setError(messageOf(caught))
      },
    )
    return () => {
      current = false
    }
    // Loads again when signing in again replaces the session.
  }, [listPasskeys, token])

  const methods = security?.methods
  const onlyWayIn =
    methods !== undefined &&
    passkeyIsOnlyWayIn(methods, googleClientId() !== null)
  const canRemovePassword =
    methods !== undefined &&
    canOfferPasswordRemoval(methods, supported, googleClientId() !== null)
  const canRemoveEvery =
    methods !== undefined &&
    canOfferRemovingEveryPasskey(methods, googleClientId() !== null)
  const canRemoveOne = canOfferRemovingOnePasskey(
    methods,
    googleClientId() !== null,
  )
  // Waits for the account's ways in too, as the Security buttons do: until
  // then a sign-in-again prompt could not tell which way in to ask for.
  const canAdd = methods !== undefined && supported

  const apply = (change: PasskeyChangeResponse) => {
    setPasskeys(change.passkeys)
    onSecurityChange(change.security)
  }

  const reset = () => {
    setNotice(null)
    setError(null)
  }

  /**
   * Runs a change that needs a recent sign-in, or asks to sign in again
   * first when this one is older than 10 minutes, or did not use the master
   * key the change needs.
   */
  const withFreshSignIn = async (
    run: () => Promise<void>,
    waitingFor: WaitingForSignIn,
  ) => {
    reset()
    if (security && !signedInRecentlyFor(security, waitingFor.need)) {
      setConfirming(null)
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
        setConfirming(null)
        setWaiting(
          caught.code === 'MASTER_KEY_REQUIRED'
            ? { ...waitingFor, need: 'master-key' }
            : waitingFor,
        )
      } else if (
        caught instanceof PasskeyPromptError &&
        caught.problem === 'cancelled'
      ) {
        setNotice(caught.message)
      } else {
        setError(messageOf(caught))
      }
    } finally {
      setBusy(false)
    }
  }

  const add = () =>
    withFreshSignIn(
      async () => {
        apply(await account.addPasskey())
        setNotice('Passkey added. Next time, sign in with it.')
      },
      {
        reason: 'For your safety, sign in again before adding a passkey.',
        submitLabel: 'Sign in again',
        need: 'fresh',
        then: null,
      },
    )

  const remove = (passkey: PasskeyView) => {
    const run = async () => {
      const devicesBefore = security?.sessionCount
      apply(await account.removePasskey(passkey.id))
      setConfirming(null)
      setNotice(
        `${withOtherDevicesSignedOut(
          `“${passkey.nickname}” is removed.`,
          devicesBefore,
        )} ${REMOVED_PASSKEY_STAYS_ON_DEVICE}`,
      )
    }
    return withFreshSignIn(run, {
      reason: 'For your safety, sign in again to remove a passkey.',
      submitLabel: 'Remove passkey',
      need: 'master-key',
      then: run,
    })
  }

  const removeEvery = () => {
    const run = async () => {
      const devicesBefore = security?.sessionCount
      apply(await account.removeEveryPasskey())
      setConfirming(null)
      setNotice(
        `${withOtherDevicesSignedOut('Every passkey is removed.', devicesBefore)} ${REMOVED_PASSKEYS_STAY_ON_DEVICES}`,
      )
    }
    return withFreshSignIn(run, {
      reason: 'For your safety, sign in again to remove every passkey.',
      submitLabel: 'Remove every passkey',
      need: 'master-key',
      then: run,
    })
  }

  /** The password itself is the proof here, so this needs no sign-in again. */
  const passwordRemoved = (updated: AccountSecurityView) => {
    const devicesBefore = security?.sessionCount
    onSecurityChange(updated)
    setConfirming(null)
    setNotice(
      withOtherDevicesSignedOut(
        `Password removed. Sign in with ${otherWaysInText(updated.methods)} from now on.`,
        devicesBefore,
      ),
    )
  }

  const rename = async (passkey: PasskeyView, nickname: string) => {
    reset()
    setBusy(true)
    try {
      apply(await account.renamePasskey(passkey.id, nickname))
      setRenaming(null)
    } catch (caught) {
      setError(messageOf(caught))
    } finally {
      setBusy(false)
    }
  }

  // While passkeys are switched off, the block shows only when it still has
  // something to offer: passkeys already on the account, or Remove password.
  if (
    !passkeysSwitchedOn() &&
    !canRemovePassword &&
    (passkeys === null || passkeys.length === 0)
  ) {
    return null
  }

  return (
    <section
      aria-labelledby={headingId}
      className="mt-5 border-t border-ink/10 pt-4"
    >
      <h3 id={headingId} className="text-base font-bold">
        Passkeys
      </h3>
      <p className="mt-1 text-sm text-ink/60">{PASSKEY_EXPLAINER}</p>
      {missing ? (
        <p className="mt-1 text-xs text-ink/55">
          {PASSKEYS_CANT_BE_ADDED_HERE}
        </p>
      ) : null}

      {passkeys && passkeys.length > 0 ? (
        <ul className="mt-3 grid gap-2">
          {passkeys.map((passkey) =>
            renaming === passkey.id ? (
              <RenameRow
                key={passkey.id}
                passkey={passkey}
                busy={busy}
                onSave={(nickname) => void rename(passkey, nickname)}
                onCancel={() => setRenaming(null)}
              />
            ) : (
              <li
                key={passkey.id}
                className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-ink/10 px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{passkey.nickname}</p>
                  <p className="text-xs text-ink/55">
                    {passkeyRowDetail(passkey, nowMs)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    reset()
                    setConfirming(null)
                    setRenaming(passkey.id)
                  }}
                >
                  Rename
                </Button>
                {canRemoveOne ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => {
                      reset()
                      setRenaming(null)
                      setConfirming({ kind: 'remove', passkey })
                    }}
                  >
                    Remove
                  </Button>
                ) : null}
              </li>
            ),
          )}
        </ul>
      ) : null}

      {onlyWayIn && passkeys?.length === 1 ? (
        <p className="mt-2 text-xs text-ink/55">
          Add a second passkey on another device, so losing this one doesn’t
          lock you out.
        </p>
      ) : null}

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

      {confirming?.kind === 'password' ? (
        <RemovePasswordForm
          username={username}
          question={withOtherDevicesWarning(
            methods ? removePasswordQuestion(methods) : 'Remove your password?',
            security?.sessionCount,
          )}
          onRemoved={passwordRemoved}
          onCancel={() => setConfirming(null)}
        />
      ) : null}

      {confirming && confirming.kind !== 'password' ? (
        <div className="mt-3 grid gap-2 rounded-xl border border-ink/10 bg-paper p-3">
          <p className="text-sm">
            {withOtherDevicesWarning(
              confirming.kind === 'remove'
                ? `Remove “${confirming.passkey.nickname}”? You won’t be able to sign in with it any more.`
                : 'Remove every passkey? You’ll sign in with Google from then on.',
              security?.sessionCount,
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="dark"
              loading={busy}
              onClick={() =>
                void (confirming.kind === 'remove'
                  ? remove(confirming.passkey)
                  : removeEvery())
              }
            >
              {confirming.kind === 'remove'
                ? 'Remove passkey'
                : 'Remove every passkey'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => setConfirming(null)}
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
            if (security) onSecurityChange(afterSigningInAgain(security, way))
            if (then) {
              // Busy, so the buttons that come back cannot start a second change meanwhile.
              setBusy(true)
              await then()
                .catch((caught: unknown) => setError(messageOf(caught)))
                .finally(() => setBusy(false))
            } else {
              setNotice('You’re signed in again. Now add your passkey.')
            }
          }}
          onCancel={() => setWaiting(null)}
        />
      ) : null}

      {waiting === null && confirming === null ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {canAdd ? (
            <Button
              size="sm"
              variant="secondary"
              loading={busy && renaming === null}
              disabled={
                busy || (passkeys?.length ?? 0) >= MAX_PASSKEYS_PER_ACCOUNT
              }
              onClick={() => void add()}
            >
              Add a passkey
            </Button>
          ) : null}
          {canRemoveEvery ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                reset()
                setRenaming(null)
                setConfirming({ kind: 'every' })
              }}
            >
              Remove every passkey
            </Button>
          ) : null}
          {canRemovePassword ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                reset()
                setRenaming(null)
                setConfirming({ kind: 'password' })
              }}
            >
              Remove password
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

function RenameRow({
  passkey,
  busy,
  onSave,
  onCancel,
}: {
  readonly passkey: PasskeyView
  readonly busy: boolean
  readonly onSave: (nickname: string) => void
  readonly onCancel: () => void
}) {
  const id = useId()
  const [nickname, setNickname] = useState(passkey.nickname)
  const empty = nickname.trim().length === 0

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!empty && !busy) onSave(nickname.trim())
  }

  return (
    <li className="rounded-xl border border-ink/10 px-3 py-2">
      <form onSubmit={submit} className="grid gap-2">
        <label htmlFor={id} className="text-xs font-bold text-ink/60">
          Passkey name
        </label>
        <input
          id={id}
          value={nickname}
          onChange={(event) => setNickname(event.target.value)}
          maxLength={MAX_PASSKEY_NICKNAME_LENGTH}
          autoComplete="off"
          autoFocus
          className={cx(
            'min-h-11 w-full rounded-xl border-2 bg-surface px-3 text-base outline-none focus:ring-4 focus:ring-accent/25',
            empty ? 'border-bad' : 'border-ink',
          )}
        />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" loading={busy} disabled={empty}>
            Save
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </li>
  )
}

function messageOf(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Something went wrong. Try again.'
}
