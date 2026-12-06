'use client'

import { MAX_DISPLAY_NAME_LENGTH } from '@drawing-games/game-core'
import { useRouter } from 'next/navigation'
import { useId, useState, useSyncExternalStore, type FormEvent } from 'react'

import { useAccount } from '@/lib/account/account-provider'
import {
  getRememberedDisplayName,
  normalizeDisplayName,
  saveJoinName,
} from '@/lib/identity'
import {
  createRoom,
  formatRoomCodeInput,
  getRoomInfo,
  normalizeRoomCodeInput,
} from '@/lib/realtime/rooms-api'

import { Button } from '../ui/button'
import { cx } from '../ui/cx'
import { forgetLeftRoom } from '@/lib/navigation/left-room'

type Busy = 'create' | 'practice' | 'practice-watch' | 'join' | null
type JoinField = 'code' | 'name'

interface ActionError {
  readonly for: 'create' | 'join'
  readonly field: JoinField | null
  readonly message: string
}

const DEV_TOOLS = process.env.NODE_ENV === 'development'

const START_SEARCH = {
  create: '',
  practice: '?practice=1',
  'practice-watch': '?practice=1&team=B',
} as const

const FIELD_LABEL_CLASS =
  'px-1 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-ink/55'
const FIELD_CLASS =
  'min-h-12 w-full min-w-0 rounded-xl border border-ink/10 bg-paper px-4 text-base outline-none placeholder:text-ink/25 focus:ring-4 focus:ring-accent/25'

const noopRememberedNameSubscription = () => () => {}
const getServerRememberedNameSnapshot = () => ''

export function HomeActions() {
  const router = useRouter()
  const account = useAccount()
  const baseId = useId()
  const codeId = `${baseId}-code`
  const nameId = `${baseId}-name`
  const errorId = `${baseId}-error`
  const remembered = useSyncExternalStore(
    noopRememberedNameSubscription,
    getRememberedDisplayName,
    getServerRememberedNameSnapshot,
  )
  const [code, setCode] = useState('')
  const [typedName, setTypedName] = useState<string | null>(null)
  const [busy, setBusy] = useState<Busy>(null)
  const [error, setError] = useState<ActionError | null>(null)

  const name = typedName ?? (account.profile?.displayName || remembered)

  const start = async (kind: keyof typeof START_SEARCH) => {
    if (busy) return
    setBusy(kind)
    setError(null)
    try {
      const roomCode = await createRoom()
      forgetLeftRoom()
      router.push(`/play/${roomCode}${START_SEARCH[kind]}`)
    } catch (caught) {
      setError({ for: 'create', field: null, message: messageOf(caught) })
      setBusy(null)
    }
  }

  const failJoin = (field: JoinField, message: string) => {
    setError({ for: 'join', field, message })
    document.getElementById(field === 'code' ? codeId : nameId)?.focus()
  }

  const join = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    const roomCode = normalizeRoomCodeInput(code)
    if (!roomCode) {
      failJoin('code', 'Room codes are 4–8 letters and numbers.')
      return
    }
    const displayName = normalizeDisplayName(name)
    if (!displayName) {
      failJoin('name', 'Type a name so your team knows who you are.')
      return
    }
    setBusy('join')
    setError(null)
    try {
      const info = await getRoomInfo(roomCode)
      if (!info.exists) {
        setBusy(null)
        failJoin(
          'code',
          `Room not found. Check the code “${roomCode}” and try again.`,
        )
        return
      }
      saveJoinName(roomCode, displayName)
      forgetLeftRoom()
      router.push(`/play/${roomCode}`)
    } catch (caught) {
      setError({ for: 'join', field: null, message: messageOf(caught) })
      setBusy(null)
    }
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Button
          size="lg"
          loading={busy === 'create'}
          disabled={busy !== null && busy !== 'create'}
          onClick={() => void start('create')}
        >
          Create a room
        </Button>
        <Button
          size="lg"
          variant="lime"
          loading={busy === 'practice'}
          disabled={busy !== null && busy !== 'practice'}
          onClick={() => void start('practice')}
        >
          Practice with bots
        </Button>
      </div>
      {DEV_TOOLS ? (
        <button
          type="button"
          data-testid="dev-practice-watch"
          disabled={busy !== null}
          onClick={() => void start('practice-watch')}
          className="min-h-11 rounded-lg border border-dashed border-ink/40 px-3 text-sm font-bold text-ink/70 transition hover:bg-ink/5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35 disabled:opacity-50"
        >
          Dev: practice where a bot picks the word and I draw it
        </button>
      ) : null}
      {error?.for === 'create' ? (
        <p role="alert" className="text-sm font-semibold text-bad">
          {error.message}
        </p>
      ) : null}

      <form
        onSubmit={join}
        aria-label="Join a room"
        className="rounded-xl border border-ink/10 bg-surface p-3"
        noValidate
      >
        <div className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-2 sm:grid-cols-[9.5rem_minmax(0,1fr)_auto] sm:items-end">
          <div className="grid gap-1.5">
            <label htmlFor={codeId} className={FIELD_LABEL_CLASS}>
              Room code
            </label>
            <input
              id={codeId}
              value={code}
              onChange={(event) => {
                setCode(formatRoomCodeInput(event.target.value))
                if (error?.for === 'join') setError(null)
              }}
              placeholder="ABCDE"
              inputMode="text"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="characters"
              spellCheck={false}
              enterKeyHint="go"
              maxLength={10}
              aria-invalid={error?.field === 'code' || undefined}
              aria-describedby={error?.field === 'code' ? errorId : undefined}
              className={cx(
                FIELD_CLASS,
                'font-mono font-bold uppercase tracking-[0.3em] placeholder:tracking-[0.3em]',
              )}
            />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor={nameId} className={FIELD_LABEL_CLASS}>
              Your name
            </label>
            <input
              id={nameId}
              value={name}
              onChange={(event) => {
                setTypedName(
                  event.target.value.slice(0, MAX_DISPLAY_NAME_LENGTH),
                )
                if (error?.for === 'join') setError(null)
              }}
              maxLength={MAX_DISPLAY_NAME_LENGTH}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="go"
              aria-invalid={error?.field === 'name' || undefined}
              aria-describedby={error?.field === 'name' ? errorId : undefined}
              className={FIELD_CLASS}
            />
          </div>
          <Button
            type="submit"
            variant="dark"
            size="lg"
            className="col-span-2 sm:col-span-1"
            loading={busy === 'join'}
            disabled={busy !== null && busy !== 'join'}
          >
            Join
          </Button>
        </div>
        {error?.for === 'join' ? (
          <p
            id={errorId}
            role="alert"
            className="px-1 pt-2 text-sm font-semibold text-bad"
          >
            {error.message}
          </p>
        ) : null}
      </form>
    </div>
  )
}

function messageOf(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : 'Something went wrong. Try again.'
}
