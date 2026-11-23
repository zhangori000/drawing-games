'use client'

import { TEAM_IDS, TEAM_NAMES, type RoomPhase } from '@drawing-games/game-core'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useSyncExternalStore } from 'react'

import { useGameViewport } from '@/components/layout/game-viewport'
import { Button } from '@/components/ui/button'
import { copyText } from '@/components/ui/copy-button'
import { Countdown } from '@/components/ui/countdown'
import { cx } from '@/components/ui/cx'
import { IconButton } from '@/components/ui/icon-button'
import { Modal } from '@/components/ui/modal'
import { TEAM_COLORS, TEAM_SYMBOLS } from '@/components/ui/team-badge'

import {
  leaveRoomDescription,
  phaseLabel,
  shortPhaseLabel,
  timerLabel,
} from '../_lib/format'
import { ForfeitButton, ForfeitDialog, useCanForfeit } from './forfeit'
import { useTypingOnShortLandscape } from './play/play-layout'
import { useRoomSession } from './room-session'

const noopSubscribe = () => () => {}

/** The invite link everyone shares: this site's origin + /play/CODE. */
export function useInviteLink(roomCode: string): string {
  const origin = useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => '',
  )
  return `${origin}/play/${roomCode}`
}

/**
 * Persistent match header: leave, forfeit (during a match), room code (tap
 * to copy the invite link), round or phase, the countdown, and both scores. While the device keyboard
 * is open it slims from 56 to 44 px so the drawing keeps more of the screen.
 * A landscape phone typing a guess has only about 150 px, so there it steps
 * aside until the keyboard closes; the clue banner shows the clock.
 */
export function TopBar() {
  const { view, roomCode, serverNow } = useRoomSession()
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [confirmForfeit, setConfirmForfeit] = useState(false)
  const slim = useGameViewport().keyboardOpen
  const typingOnShortLandscape = useTypingOnShortLandscape()
  const hidden =
    typingOnShortLandscape &&
    (view.phase === 'drawing' || view.phase === 'showdown')

  return (
    <header
      data-testid="top-bar"
      className={cx(
        // Phones tighten up so leave, forfeit, the round, the clock and both
        // scores fit on one line in full (390 px with the dev skip too); the
        // room code gives up its place while a match runs.
        'relative z-10 flex shrink-0 items-center gap-1 border-b border-black/10 bg-[#fffdf7] px-2 sm:gap-3 sm:px-4',
        slim ? 'h-11' : 'h-14',
        hidden && 'hidden',
      )}
    >
      <IconButton
        label="Leave room"
        onClick={() => setConfirmLeave(true)}
        className={slim ? 'size-9!' : 'max-sm:size-10'}
      >
        <span aria-hidden="true" className="text-xl font-bold leading-none">
          ←
        </span>
      </IconButton>
      <ForfeitButton slim={slim} onClick={() => setConfirmForfeit(true)} />
      <InviteChip
        roomCode={roomCode}
        slim={slim}
        inMatch={MATCH_PHASES.has(view.phase)}
      />
      <p className="shrink-0 whitespace-nowrap text-xs font-bold sm:text-sm">
        <span className="sm:hidden">{shortPhaseLabel(view)}</span>
        <span className="hidden sm:inline">{phaseLabel(view)}</span>
      </p>
      <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
        <DevSkipButton slim={slim} />
        <Countdown
          deadlineAtMs={view.phaseDeadlineAtMs}
          serverNow={serverNow}
          label={timerLabel(view)}
          className={slim ? 'py-1!' : undefined}
        />
        <Scores />
      </div>
      <LeaveDialog
        open={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        onForfeit={() => {
          setConfirmLeave(false)
          setConfirmForfeit(true)
        }}
      />
      <ForfeitDialog
        open={confirmForfeit}
        onClose={() => setConfirmForfeit(false)}
      />
    </header>
  )
}

/** Development builds only (`next dev`); the room server also checks. */
const DEV_TOOLS = process.env.NODE_ENV === 'development'

/** What the dev skip does in each phase that has a deadline. */
const DEV_SKIP_LABELS: Readonly<Partial<Record<RoomPhase, string>>> = {
  'word-draft': 'Dev: start drawing',
  drawing: 'Dev: end round',
  'round-results': 'Dev: next round',
  showdown: 'Dev: end showdown',
}

/** Phases in which the dev skip can also decide who wins the round. */
const DEV_OUTCOME_PHASES: ReadonlySet<RoomPhase> = new Set([
  'word-draft',
  'drawing',
])

const DEV_MENU_ITEM_CLASS =
  'min-h-11 rounded-md px-3 text-left text-sm font-bold text-[#181713] hover:bg-black/5 focus-visible:bg-black/5 focus-visible:outline-none'

/**
 * Lets the host jump ahead while testing (`next dev` only): it ends the
 * current phase as its clock would, so the next round, the results and the
 * bots' turns come without waiting. During a round it opens a short menu
 * instead, to end the round as it stands or with the host's team winning
 * or losing it.
 */
function DevSkipButton({ slim }: { readonly slim: boolean }) {
  const { view, me, actions, pending } = useRoomSession()
  // The menu belongs to the phase it was opened in: a new phase closes it.
  const [openPhase, setOpenPhase] = useState<RoomPhase | null>(null)
  const label = DEV_SKIP_LABELS[view.phase]
  if (!DEV_TOOLS || !me.isHost || label === undefined) return null
  const canDecide = DEV_OUTCOME_PHASES.has(view.phase)
  const open = canDecide && openPhase === view.phase
  const run = (outcome?: 'win' | 'lose') => {
    setOpenPhase(null)
    void pending.run('dev-skip', () => actions.devSkipPhase(outcome))
  }
  const plain = label.replace('Dev: ', '')
  return (
    // Not a positioning box: the menu hangs from the top bar's right edge,
    // so it stays on a 320 px screen wherever the button sits.
    <div className="shrink-0">
      <button
        type="button"
        data-testid="dev-skip"
        aria-label={canDecide ? 'Dev: skip ahead' : label}
        aria-haspopup={canDecide ? 'menu' : undefined}
        aria-expanded={canDecide ? open : undefined}
        title={canDecide ? 'Dev: skip ahead' : label}
        disabled={pending.has('dev-skip')}
        onClick={() => {
          if (canDecide) setOpenPhase(open ? null : view.phase)
          else run()
        }}
        className={cx(
          'inline-flex shrink-0 items-center gap-1 rounded-lg border border-dashed border-black/40 px-1.5 text-xs font-bold text-black/70 transition hover:bg-black/5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#5c4cf2]/35 disabled:opacity-50',
          slim ? 'min-h-9' : 'min-h-10',
        )}
      >
        <span aria-hidden="true">⏭</span>
        <span aria-hidden="true" className="hidden sm:inline">
          {canDecide ? 'skip' : plain}
        </span>
        {canDecide ? <span aria-hidden="true">▾</span> : null}
      </button>
      {open ? (
        <div
          role="menu"
          aria-label="Dev: skip ahead"
          data-testid="dev-skip-menu"
          className="absolute right-2 top-full z-40 mt-1 grid w-60 max-w-[calc(100vw-1rem)] gap-0.5 rounded-lg border border-dashed border-black/40 bg-white p-1 shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            className={DEV_MENU_ITEM_CLASS}
            onClick={() => run()}
          >
            {plain.charAt(0).toUpperCase() + plain.slice(1)}
          </button>
          <button
            type="button"
            role="menuitem"
            className={DEV_MENU_ITEM_CLASS}
            onClick={() => run('win')}
          >
            End round: my team wins
          </button>
          <button
            type="button"
            role="menuitem"
            className={DEV_MENU_ITEM_CLASS}
            onClick={() => run('lose')}
          >
            End round: my team loses
          </button>
        </div>
      ) : null}
    </div>
  )
}

function Scores() {
  const { view } = useRoomSession()
  return (
    <div
      role="group"
      aria-label="Scores"
      className="flex items-center gap-1"
      data-testid="top-scores"
    >
      {TEAM_IDS.map((team) => (
        <span
          key={team}
          className="inline-flex min-w-10 items-center justify-center gap-0.5 rounded-full px-1.5 py-1 font-mono text-sm font-bold tabular-nums text-white sm:min-w-12 sm:gap-1 sm:px-2"
          style={{ backgroundColor: TEAM_COLORS[team] }}
        >
          <span aria-hidden="true">{TEAM_SYMBOLS[team]}</span>
          <span className="sr-only">{TEAM_NAMES[team]}</span>
          {view.teams[team].score}
        </span>
      ))}
    </div>
  )
}

/** Phases in which a phone's top bar has no room for the room code. */
const MATCH_PHASES: ReadonlySet<RoomPhase> = new Set([
  'word-draft',
  'drawing',
  'round-results',
  'showdown',
])

function InviteChip({
  roomCode,
  slim,
  inMatch,
}: {
  readonly roomCode: string
  readonly slim: boolean
  /** A match is running: phones hide the chip (the lobby shows the code). */
  readonly inMatch: boolean
}) {
  const link = useInviteLink(roomCode)
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')

  useEffect(() => {
    if (state === 'idle') return
    const id = window.setTimeout(() => setState('idle'), 1600)
    return () => window.clearTimeout(id)
  }, [state])

  return (
    <button
      type="button"
      onClick={async () =>
        setState((await copyText(link)) ? 'copied' : 'failed')
      }
      aria-label={`Room ${roomCode}. Copy invite link`}
      title="Copy invite link"
      className={cx(
        'inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-black/10 px-2.5 font-mono text-sm font-bold tracking-[0.12em] transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#5c4cf2]/35 max-sm:px-2 max-sm:tracking-[0.06em] sm:px-3',
        slim ? 'min-h-9' : 'min-h-11',
        inMatch && 'max-sm:hidden',
        state === 'copied'
          ? 'bg-[#1f9d72] text-white'
          : 'bg-white hover:bg-[#fbf3cf]',
      )}
    >
      <span data-testid="room-code">{roomCode}</span>
      <span
        aria-live="polite"
        className="font-sans text-[11px] font-bold tracking-normal opacity-70"
      >
        {state === 'copied' ? (
          'Copied!'
        ) : state === 'failed' ? (
          'Copy failed'
        ) : (
          <span className="hidden sm:inline">Copy link</span>
        )}
      </span>
    </button>
  )
}

function LeaveDialog({
  open,
  onClose,
  onForfeit,
}: {
  readonly open: boolean
  readonly onClose: () => void
  /** Opens the forfeit dialog instead (offered while a match runs). */
  readonly onForfeit: () => void
}) {
  const { view, actions, pending } = useRoomSession()
  const router = useRouter()
  const canForfeit = useCanForfeit()

  const leave = () =>
    pending.run('leave', async () => {
      await actions.leave()
      router.push('/')
    })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Leave the room?"
      description={leaveRoomDescription(view)}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Stay
          </Button>
          {canForfeit ? (
            <Button
              variant="secondary"
              onClick={onForfeit}
              data-testid="leave-forfeit"
            >
              Forfeit match
            </Button>
          ) : null}
          <Button
            variant="accent"
            loading={pending.has('leave')}
            onClick={() => void leave()}
          >
            Leave room
          </Button>
        </>
      }
    />
  )
}
