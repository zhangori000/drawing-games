'use client'

import { MAX_DISPLAY_NAME_LENGTH, type TeamId } from '@drawing-games/game-core'
import Link from 'next/link'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'

import { Button, buttonClassName } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'
import { useAccount } from '@/lib/account/account-provider'
import {
  clearJoinName,
  getRememberedDisplayName,
  loadJoinName,
  normalizeDisplayName,
} from '@/lib/identity'
import { isRoomCommandError } from '@/lib/realtime/command-error'
import type {
  RoomActions,
  RoomConnectionStatus,
  SavedSeatSummary,
} from '@/lib/realtime/use-room'

import { StatusScreen } from './status-screen'

export interface SeatGateProps {
  readonly roomCode: string
  readonly status: RoomConnectionStatus
  readonly savedSeat: SavedSeatSummary | null
  readonly actions: RoomActions
  readonly practice: boolean
  readonly practiceTeam: TeamId | null
}

export function SeatGate({
  roomCode,
  status,
  savedSeat,
  actions,
  practice,
  practiceTeam,
}: SeatGateProps) {
  const [joinAsNew, setJoinAsNew] = useState(false)
  const [full, setFull] = useState(false)

  if (full) {
    return (
      <StatusScreen
        roomCode={roomCode}
        title="This room is full"
        tone="warn"
        actions={
          <>
            <Link href="/" className={buttonClassName('primary', 'md')}>
              Start a new room
            </Link>
            <Button variant="secondary" onClick={() => setFull(false)}>
              Try again
            </Button>
          </>
        }
      >
        Rooms hold 16 players. Ask the host to make space, or start your own
        room.
      </StatusScreen>
    )
  }

  if (savedSeat && !joinAsNew) {
    const resuming = status === 'joining'
    return (
      <StatusScreen
        roomCode={roomCode}
        title="Welcome back"
        actions={
          <>
            <Button
              size="lg"
              loading={resuming}
              onClick={() => actions.resumeSavedSeat()}
            >
              Continue as {savedSeat.displayName || 'your saved player'}
            </Button>
            <Button
              size="lg"
              variant="secondary"
              disabled={resuming}
              onClick={() => setJoinAsNew(true)}
            >
              Join as someone new
            </Button>
          </>
        }
      >
        This browser already has a seat in room{' '}
        <strong className="font-mono">{roomCode}</strong>. Pick it up here, or
        join as another player (handy for testing with two tabs).
      </StatusScreen>
    )
  }

  return (
    <JoinForm
      roomCode={roomCode}
      joining={status === 'joining'}
      practice={practice}
      practiceTeam={practiceTeam}
      actions={actions}
      onFull={() => setFull(true)}
    />
  )
}

type TeamChoice = TeamId | 'any'

const NAME_NEEDED = 'Type a name so your team knows who you are.'
const NAME_HINT = `Up to ${MAX_DISPLAY_NAME_LENGTH} characters. Everyone in the room sees it.`

function JoinForm({
  roomCode,
  joining,
  practice,
  practiceTeam,
  actions,
  onFull,
}: {
  readonly roomCode: string
  readonly joining: boolean
  readonly practice: boolean
  readonly practiceTeam: TeamId | null
  readonly actions: RoomActions
  readonly onFull: () => void
}) {
  const account = useAccount()
  const baseId = useId()
  const [remembered] = useState(getRememberedDisplayName)
  const [nameFromHome] = useState(() => loadJoinName(roomCode))
  const [name, setName] = useState<string | null>(nameFromHome)
  const autoJoinTried = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<TeamChoice | null>(null)

  const accountName = account.profile?.displayName ?? null
  const value = name ?? (accountName || remembered)
  const displayName = normalizeDisplayName(value)
  const busy = pending !== null || joining

  const join = async (team: TeamChoice) => {
    if (busy) return
    setPending(team)
    setError(null)
    try {
      await actions.join({
        displayName,
        ...(team === 'any' ? {} : { team }),
      })
      clearJoinName(roomCode)
    } catch (caught) {
      if (isRoomCommandError(caught) && caught.code === 'ROOM_FULL') {
        onFull()
        return
      }
      setError(
        caught instanceof Error && caught.message
          ? caught.message
          : 'Could not join. Try again.',
      )
    } finally {
      setPending(null)
    }
  }

  const submitName = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!displayName) {
      setError(NAME_NEEDED)
      document.getElementById(`${baseId}-name`)?.focus()
      return
    }
    setError(null)
    void join(practice ? (practiceTeam ?? 'any') : 'any')
  }

  useEffect(() => {
    if (autoJoinTried.current || practice || !nameFromHome || !displayName) {
      return
    }
    autoJoinTried.current = true
    void join('any')
  })

  const next = encodeURIComponent(`/play/${roomCode}`)

  return (
    <StatusScreen roomCode={roomCode} title="Join the room">
      <form onSubmit={submitName} noValidate className="grid gap-3">
        <div className="grid gap-1.5">
          <label
            htmlFor={`${baseId}-name`}
            className="text-sm font-bold text-ink"
          >
            Your name
          </label>
          <input
            id={`${baseId}-name`}
            name="displayName"
            value={value}
            onChange={(event) => {
              setName(event.target.value.slice(0, MAX_DISPLAY_NAME_LENGTH))
              setError(null)
            }}
            maxLength={MAX_DISPLAY_NAME_LENGTH}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="go"
            aria-invalid={error ? true : undefined}
            aria-describedby={`${baseId}-name-note`}
            className={cx(
              'min-h-12 w-full rounded-xl border-2 bg-surface px-4 text-base text-ink outline-none focus:ring-4 focus:ring-accent/25',
              error ? 'border-bad' : 'border-ink',
            )}
          />
          <p
            id={`${baseId}-name-note`}
            role={error ? 'alert' : undefined}
            className={cx(
              'text-xs leading-5',
              error ? 'font-bold text-bad' : 'text-ink/50',
            )}
          >
            {error ?? NAME_HINT}
          </p>
        </div>

        <Button type="submit" size="lg" block loading={busy}>
          Continue
        </Button>

        <AccountLine
          loginHref={`/account?mode=login&next=${next}`}
          signupHref={`/account?mode=signup&next=${next}`}
        />
      </form>
    </StatusScreen>
  )
}

function AccountLine({
  loginHref,
  signupHref,
}: {
  readonly loginHref: string
  readonly signupHref: string
}) {
  const account = useAccount()
  if (account.status === 'loading' && !account.username) {
    return <p className="h-6 animate-pulse rounded-lg bg-ink/5" aria-hidden />
  }
  if (account.status !== 'guest' && account.username) {
    return (
      <p className="rounded-xl border border-ink/10 bg-note px-4 py-3 text-sm font-semibold text-ink">
        Playing as <strong>@{account.username}</strong> — stats will be saved
      </p>
    )
  }
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 rounded-xl border-2 border-dashed border-ink/25 px-4 py-1 text-sm text-ink/65">
      <span className="py-1">Playing as a guest · Save your stats:</span>
      <span className="flex items-center gap-x-1.5">
        <Link href={loginHref} className={INLINE_LINK_CLASS}>
          Log in
        </Link>
        or
        <Link href={signupHref} className={INLINE_LINK_CLASS}>
          sign up
        </Link>
      </span>
    </p>
  )
}

const INLINE_LINK_CLASS =
  'inline-flex min-h-11 items-center align-middle font-bold text-accent underline underline-offset-4'
