'use client'

import {
  MAX_MEMBERS_PER_TEAM,
  TEAM_IDS,
  TEAM_NAMES,
  type TeamId,
} from '@drawing-games/game-core'
import Link from 'next/link'
import { useId, useState, type FormEvent } from 'react'

import { Button, buttonClassName } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'
import { TEAM_COLORS, TEAM_SYMBOLS } from '@/components/ui/team-badge'
import { useAccount } from '@/lib/account/account-provider'
import {
  clearJoinName,
  getRememberedDisplayName,
  loadJoinName,
  normalizeDisplayName,
} from '@/lib/identity'
import { isRoomCommandError } from '@/lib/realtime/command-error'
import type { RoomInfo, RoomInfoSeat } from '@/lib/realtime/rooms-api'
import { useRoomInfo } from '@/lib/realtime/use-room-info'
import type {
  RoomActions,
  RoomConnectionStatus,
  SavedSeatSummary,
} from '@/lib/realtime/use-room'

import { StatusScreen } from './status-screen'

const MAX_NAME_LENGTH = 24

export interface SeatGateProps {
  readonly roomCode: string
  readonly status: RoomConnectionStatus
  readonly savedSeat: SavedSeatSummary | null
  readonly actions: RoomActions
  /** `?practice=1`: a solo room with bots, so there is no team to pick. */
  readonly practice: boolean
  /** The team a practice player is seated on; null lets the room choose. */
  readonly practiceTeam: TeamId | null
}

/**
 * How a browser takes a seat: a tab that already plays here resumes on its
 * own (never reaches this screen); a seat saved by another tab is offered as
 * "Continue as X"; otherwise the join form.
 */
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

/** What a join asks for: a team, or `any` (the server balances). */
type TeamChoice = TeamId | 'any'

/** Phases in which a newcomer joins a match already under way. */
const MATCH_PHASES: ReadonlySet<RoomInfo['phase']> = new Set([
  'word-draft',
  'drawing',
  'round-results',
  'showdown',
])

const NAME_NEEDED = 'Type a name so your team knows who you are.'

/**
 * Joining takes two steps, for the room's creator too. First a name
 * (prefilled with the account's or the last one typed), then both teams as
 * they are right now, where tapping a team joins it. A player who typed
 * their name with the code on the home page starts on the teams. A practice
 * room has no team to pick, so its name step joins.
 */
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
  const [step, setStep] = useState<'name' | 'team'>(
    nameFromHome && !practice ? 'team' : 'name',
  )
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
    if (practice) void join(practiceTeam ?? 'any')
    else setStep('team')
  }

  if (step === 'team') {
    return (
      <TeamStep
        roomCode={roomCode}
        displayName={displayName}
        error={error}
        pending={pending}
        busy={busy}
        onJoin={(team) => void join(team)}
        onChangeName={() => {
          setError(null)
          setStep('name')
        }}
      />
    )
  }

  const next = encodeURIComponent(`/play/${roomCode}`)

  return (
    <StatusScreen roomCode={roomCode} title="Join the room">
      <form onSubmit={submitName} noValidate className="grid gap-3">
        <div className="grid gap-1.5">
          <label
            htmlFor={`${baseId}-name`}
            className="text-sm font-bold text-[#181713]"
          >
            Your name
          </label>
          <input
            id={`${baseId}-name`}
            name="displayName"
            value={value}
            onChange={(event) => {
              setName(event.target.value.slice(0, MAX_NAME_LENGTH))
              setError(null)
            }}
            maxLength={MAX_NAME_LENGTH}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="go"
            aria-invalid={error ? true : undefined}
            aria-describedby={`${baseId}-name-note`}
            className={cx(
              'min-h-12 w-full rounded-xl border-2 bg-white px-4 text-base text-[#181713] outline-none focus:ring-4 focus:ring-[#5c4cf2]/25',
              error ? 'border-[#c2361b]' : 'border-[#181713]',
            )}
          />
          <p
            id={`${baseId}-name-note`}
            role={error ? 'alert' : undefined}
            className={cx(
              'text-xs leading-5',
              error ? 'font-bold text-[#c2361b]' : 'text-black/50',
            )}
          >
            {error ?? 'Up to 24 characters. Everyone in the room sees it.'}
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

/** Step two: both teams as they stand (refreshed every few seconds). */
function TeamStep({
  roomCode,
  displayName,
  error,
  pending,
  busy,
  onJoin,
  onChangeName,
}: {
  readonly roomCode: string
  readonly displayName: string
  readonly error: string | null
  readonly pending: TeamChoice | null
  readonly busy: boolean
  readonly onJoin: (team: TeamId) => void
  readonly onChangeName: () => void
}) {
  const info = useRoomInfo(roomCode)
  const midMatch = info !== null && MATCH_PHASES.has(info.phase)

  return (
    <StatusScreen roomCode={roomCode} title="Pick a team">
      <div className="grid gap-2">
        <p className="flex min-w-0 items-center gap-2 text-sm text-black/65">
          <span className="min-w-0 [overflow-wrap:anywhere]">
            Playing as <strong className="text-[#181713]">{displayName}</strong>
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={onChangeName}
            className={cx(INLINE_LINK_CLASS, 'shrink-0 disabled:opacity-45')}
          >
            Change name
          </button>
        </p>
        {midMatch ? (
          <p
            data-testid="join-mid-match"
            className="text-sm leading-6 text-black/60"
          >
            A match is under way. You&apos;ll join as a guesser and draw when
            your turn comes.
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm font-bold text-[#c2361b]">
            {error}
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-3">
          {TEAM_IDS.map((team) => (
            <TeamColumn
              key={team}
              team={team}
              seats={info?.teams[team] ?? null}
              pending={pending === team}
              disabled={busy}
              onJoin={() => onJoin(team)}
            />
          ))}
        </div>
      </div>
    </StatusScreen>
  )
}

/** One team as it stands now, with the button that joins it. */
function TeamColumn({
  team,
  seats,
  pending,
  disabled,
  onJoin,
}: {
  readonly team: TeamId
  /** Null until the room's first answer. */
  readonly seats: readonly RoomInfoSeat[] | null
  readonly pending: boolean
  readonly disabled: boolean
  readonly onJoin: () => void
}) {
  const name = TEAM_NAMES[team]
  const full = seats !== null && seats.length >= MAX_MEMBERS_PER_TEAM
  const joinable = !disabled && !full
  return (
    // A tap anywhere on the card joins (the button inside is what keyboards
    // and screen readers use).
    <section
      aria-label={`${name} team`}
      data-testid={`join-team-${team}`}
      onClick={(event) => {
        if (!joinable) return
        if (event.target instanceof Element && event.target.closest('button'))
          return
        onJoin()
      }}
      className={cx(
        'flex min-w-0 flex-col gap-2 rounded-xl border border-black/10 bg-white p-3 transition-colors',
        joinable && 'cursor-pointer hover:border-black/30',
      )}
    >
      <header className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 font-bold text-[#181713]">
          <span aria-hidden="true" style={{ color: TEAM_COLORS[team] }}>
            {TEAM_SYMBOLS[team]}
          </span>
          {name}
        </span>
        <span className="shrink-0 font-mono text-xs font-bold text-black/45 tabular-nums">
          {seats === null ? '…' : `${seats.length}/${MAX_MEMBERS_PER_TEAM}`}
        </span>
      </header>
      <ul
        aria-label={`${name} players`}
        aria-live="polite"
        className="grid min-h-16 content-start gap-1"
      >
        {seats === null ? (
          <li className="h-5 w-2/3 animate-pulse rounded bg-black/5" />
        ) : seats.length === 0 ? (
          <li className="text-sm text-black/40">Nobody yet</li>
        ) : (
          seats.map((seat, index) => (
            <li
              key={`${index}-${seat.name}`}
              className="flex min-w-0 items-center gap-1.5 text-sm text-[#181713]"
            >
              <span className="[overflow-wrap:anywhere]">{seat.name}</span>
              {seat.bot ? (
                <span className="shrink-0 rounded-full bg-black/5 px-1.5 text-[10px] font-bold uppercase tracking-wide text-black/50">
                  Bot
                </span>
              ) : null}
            </li>
          ))
        )}
      </ul>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        block
        className="mt-auto"
        loading={pending}
        disabled={disabled || full}
        onClick={onJoin}
      >
        {full ? `${name} is full` : pending ? 'Joining…' : `Join ${name}`}
      </Button>
    </section>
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
    return <p className="h-6 animate-pulse rounded-lg bg-black/5" aria-hidden />
  }
  if (account.status !== 'guest' && account.username) {
    return (
      <p className="rounded-xl border border-black/10 bg-[#fbf3cf] px-4 py-3 text-sm font-semibold text-[#181713]">
        Playing as <strong>@{account.username}</strong> — stats will be saved
      </p>
    )
  }
  return (
    // Flex items wrap whole, so on a phone the text takes one line and the
    // two links (44 px tall) share the next instead of splitting a sentence.
    <p className="flex flex-wrap items-center gap-x-1.5 rounded-xl border-2 border-dashed border-black/25 px-4 py-1 text-sm text-black/65">
      <span className="py-1">Playing as a guest · Save your stats:</span>
      {/* Each link opens the matching tab of /account. */}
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
  'inline-flex min-h-11 items-center align-middle font-bold text-[#5c4cf2] underline underline-offset-4'
