'use client'

import {
  type FrenzyBoardView,
  type FrenzySolveView,
  type MyFrenzyView,
  type MyTeamRoundView,
  type OpponentRoundView,
  type RoundView,
} from '@drawing-games/game-core'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { useDrawingTools } from '@/components/drawing/use-drawing-tools'
import { GuessDock } from '@/components/guess/guess-dock'
import { cx } from '@/components/ui/cx'
import { frenzyScopeId } from '@/lib/realtime/room-client'

import { useRoomSession } from '../room-session'
import { DrawerCanvas, ReadOnlyCanvas } from '../shared/room-canvas'
import { BannerTimer } from './banners'
import { DrawerToolbar } from './drawer-toolbar'
import { FrenzyHelp } from './frenzy-help'
import { GuessFeed, LatestTeamGuess } from './guess-feed'
import { PlayLayout } from './play-layout'
import { Scoreboard } from './scoreboard'
import { useFeedbackForCanvas } from './use-feedback-for-canvas'

const BANNER =
  'relative flex h-[3.75rem] shrink-0 items-center gap-2 border-b border-ink/10 px-3'
const GOT_IT_MS = 1100
/** The drawer needs longer to read who got it and what to draw next. */
const DRAWER_GOT_IT_MS = 1800
const SKIP_CONFIRM_MS = 2000
const BOARD_GAP_PX = 6

export function FrenzyScreen({ round }: { readonly round: RoundView }) {
  const mine = round.mine
  const opponent = round.opponent
  if (!mine?.frenzy || !opponent) return null
  return mine.amDrawer ? (
    <FrenzyDrawer
      round={round}
      mine={mine}
      frenzy={mine.frenzy}
      opponent={opponent}
    />
  ) : (
    <FrenzyGuesser
      round={round}
      mine={mine}
      frenzy={mine.frenzy}
      opponent={opponent}
    />
  )
}

interface FrenzyPartProps {
  readonly round: RoundView
  readonly mine: MyTeamRoundView
  readonly frenzy: MyFrenzyView
  readonly opponent: OpponentRoundView
}

function countsLine(
  frenzy: MyFrenzyView,
  opponent: OpponentRoundView,
  opponentName: string,
): string {
  const theirs = opponent.frenzy?.solvedCount ?? 0
  return `Got ${frenzy.solvedCount} · ${opponentName} got ${theirs}`
}

function useFreshSolves(
  solves: readonly FrenzySolveView[],
  showForMs: number = GOT_IT_MS,
): FrenzySolveView[] {
  const baseline = useRef<number | null>(null)
  if (baseline.current === null) {
    baseline.current = solves.reduce(
      (latest, solve) => Math.max(latest, solve.atMs),
      0,
    )
  }
  const [fresh, setFresh] = useState<FrenzySolveView[]>([])
  const latestAt = solves.reduce(
    (latest, solve) => Math.max(latest, solve.atMs),
    0,
  )
  useEffect(() => {
    const since = baseline.current ?? 0
    const added = solves.filter(
      (solve) => solve.outcome === 'solved' && solve.atMs > since,
    )
    if (added.length === 0) return
    baseline.current = latestAt
    setFresh((current) => [...current, ...added])
    const timer = window.setTimeout(() => {
      setFresh((current) => current.filter((solve) => !added.includes(solve)))
    }, showForMs)
    return () => window.clearTimeout(timer)
  }, [latestAt, solves, showForMs])
  return fresh
}

function storedSlotKey(round: RoundView): string {
  return `dd.frenzy.bigSlot.${round.number}.${round.drawingStartedAtMs ?? 0}`
}

function useBigSlot(round: RoundView, boards: readonly FrenzyBoardView[]) {
  const [slot, setSlot] = useState<number>(() => {
    if (typeof window === 'undefined') return 0
    const stored = Number(window.sessionStorage.getItem(storedSlotKey(round)))
    return Number.isInteger(stored) && stored >= 0 && stored < 3 ? stored : 0
  })
  const choose = (next: number) => {
    setSlot(next)
    try {
      window.sessionStorage.setItem(storedSlotKey(round), String(next))
    } catch {
      return
    }
  }
  const chosen = boards.find((board) => board.slot === slot)
  if (chosen?.canvasId) return { slot, choose }
  const fallback = boards.find((board) => board.canvasId !== null)
  return { slot: fallback?.slot ?? slot, choose }
}

function FrenzyDrawer({ round, mine, frenzy, opponent }: FrenzyPartProps) {
  const { view, actions } = useRoomSession()
  const tools = useDrawingTools()
  const big = useBigSlot(round, frenzy.boards)
  const fresh = useFreshSolves(frenzy.solves, DRAWER_GOT_IT_MS)
  const bigBoard = frenzy.boards.find((board) => board.slot === big.slot)
  const others = frenzy.boards.filter((board) => board.slot !== big.slot)
  const latest = fresh[fresh.length - 1]
  const [confirmFor, setConfirmFor] = useState<string | null>(null)

  useEffect(() => {
    if (confirmFor === null) return
    const timer = window.setTimeout(() => setConfirmFor(null), SKIP_CONFIRM_MS)
    return () => window.clearTimeout(timer)
  }, [confirmFor])

  const bigCanvasId = bigBoard?.canvasId ?? null
  const confirming = confirmFor !== null && confirmFor === bigCanvasId
  const onSkip = () => {
    if (bigCanvasId === null) return
    if (!confirming) {
      setConfirmFor(bigCanvasId)
      return
    }
    setConfirmFor(null)
    void actions.skipFrenzyWord(bigCanvasId).catch(() => {})
  }

  const banner = (
    <div className={cx(BANNER, 'bg-note')}>
      <div className="min-w-0 flex-1">
        <p
          className={cx(
            'truncate font-mono text-[10px] font-bold uppercase tracking-[0.16em]',
            latest ? 'text-good' : 'text-ink/55',
          )}
          aria-live="polite"
        >
          {latest
            ? `${latest.guesserName ?? 'Your team'} got it · ${latest.term ?? ''}`
            : `Frenzy · draw this · ${countsLine(frenzy, opponent, view.teams[opponent.team].name)}`}
        </p>
        <strong
          key={bigBoard?.term ?? 'none'}
          data-testid="frenzy-big-word"
          className="block animate-word-pop truncate text-xl font-bold leading-7 tracking-[-0.02em]"
        >
          {bigBoard?.term ?? 'No more words'}
        </strong>
      </div>
      {frenzy.canSkip && bigCanvasId !== null ? (
        <button
          type="button"
          onClick={onSkip}
          data-testid="frenzy-skip"
          className={cx(
            'min-h-11 w-[8.5rem] shrink-0 rounded-xl border px-2 text-xs font-bold',
            confirming
              ? 'border-bad bg-bad text-white'
              : 'border-ink/10 bg-surface text-ink',
          )}
        >
          {confirming ? 'Tap again to skip' : `Skip · ${frenzy.skipsLeft}`}
        </button>
      ) : null}
      <FrenzyHelp role="drawer" />
      <BannerTimer />
    </div>
  )

  const canvas =
    bigCanvasId !== null && mine.canDraw ? (
      <div
        className={cx(
          'relative size-full rounded-xl transition-shadow',
          latest?.slot === big.slot
            ? 'shadow-[0_0_0_3px_var(--good)]'
            : undefined,
        )}
      >
        {latest?.slot === big.slot ? (
          <div
            key={latest.atMs}
            role="status"
            data-testid="frenzy-next-word"
            className="pointer-events-none absolute inset-x-3 top-3 z-10 grid animate-word-pop justify-items-center gap-0.5 rounded-xl bg-good px-4 py-3 text-center text-white shadow-lg"
          >
            <span className="text-sm font-semibold">
              ✓ {latest.guesserName ?? 'Your team'} got “{latest.term ?? ''}”
            </span>
            <span className="text-xs font-semibold opacity-85">
              Board cleared. Now draw:
            </span>
            <span className="text-2xl font-bold tracking-[-0.02em]">
              {bigBoard?.term ?? 'No more words'}
            </span>
          </div>
        ) : null}
        <DrawerCanvas
          key={bigCanvasId}
          canvasId={bigCanvasId}
          label={`Your board. Draw ${bigBoard?.term ?? 'your word'} here.`}
          tool={tools.tool}
          color={tools.color}
          width={tools.width}
          className="size-full"
          testId="team-canvas"
        />
      </div>
    ) : (
      <EmptyBoard text="You cleared the whole list!" />
    )

  const smallBoards = (
    <div className="flex min-w-0 flex-wrap items-start gap-2 p-1.5">
      {others.some((board) => board.canvasId !== null) ? (
        <p
          data-testid="frenzy-switch-hint"
          className="basis-full px-0.5 text-xs font-semibold text-ink/55"
        >
          Your other words · tap one to draw it big
        </p>
      ) : null}
      {others.map((board) => (
        <button
          key={board.slot}
          type="button"
          data-testid={`frenzy-small-${board.slot}`}
          disabled={board.canvasId === null}
          onClick={() => big.choose(board.slot)}
          className={cx(
            'flex w-[6.75rem] shrink-0 flex-col items-stretch gap-0.5 rounded-lg border bg-surface p-0.5 text-left',
            fresh.some((solve) => solve.slot === board.slot)
              ? 'border-good'
              : 'border-ink/10',
          )}
        >
          {board.canvasId ? (
            <ReadOnlyCanvas
              key={board.canvasId}
              canvasId={board.canvasId}
              label={`Small board: ${board.term ?? ''}`}
              className="aspect-[4/3] w-full"
            />
          ) : (
            <span className="grid aspect-[4/3] w-full place-items-center text-[10px] font-semibold text-ink/45">
              No more words
            </span>
          )}
          <span className="truncate px-0.5 text-[12px] font-bold leading-4">
            {board.term ?? '—'}
          </span>
        </button>
      ))}
    </div>
  )

  return (
    <PlayLayout
      banner={banner}
      canvas={canvas}
      tools={
        bigCanvasId !== null && mine.canDraw ? (
          <DrawerToolbar canvasId={bigCanvasId} tools={tools} />
        ) : null
      }
      dock={null}
      feed={smallBoards}
      opponent={null}
      aside={<Scoreboard />}
    />
  )
}

function EmptyBoard({ text }: { readonly text: string }) {
  return (
    <div className="grid size-full place-items-center rounded-xl border border-dashed border-ink/15 bg-surface text-sm font-semibold text-ink/55">
      {text}
    </div>
  )
}

type Arrangement = 'row' | 'two-one' | 'column'

function bestArrangement(
  width: number,
  height: number,
): { readonly arrangement: Arrangement; readonly boardWidth: number } {
  const ratio = 4 / 3
  const gap = BOARD_GAP_PX
  const options: { arrangement: Arrangement; boardWidth: number }[] = [
    {
      arrangement: 'row',
      boardWidth: Math.min((width - 2 * gap) / 3, height * ratio),
    },
    {
      arrangement: 'two-one',
      boardWidth: Math.min((width - gap) / 2, ((height - gap) / 2) * ratio),
    },
    {
      arrangement: 'column',
      boardWidth: Math.min(width, ((height - 2 * gap) / 3) * ratio),
    },
  ]
  return options.reduce((best, option) =>
    option.boardWidth > best.boardWidth ? option : best,
  )
}

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () =>
      setSize({ width: element.clientWidth, height: element.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return { ref, size }
}

function BoardGallery({ boards }: { readonly boards: readonly ReactNode[] }) {
  const { ref, size } = useSize<HTMLDivElement>()
  const { arrangement, boardWidth } = bestArrangement(size.width, size.height)
  const width = Math.max(0, Math.floor(boardWidth))
  const style = { width, height: Math.floor((width * 3) / 4) }
  const tile = (node: ReactNode, index: number) => (
    <div key={index} style={style} className="shrink-0">
      {node}
    </div>
  )
  return (
    <div
      ref={ref}
      data-testid="frenzy-gallery"
      data-arrangement={arrangement}
      className="flex size-full min-h-0 min-w-0 items-center justify-center"
    >
      {width === 0 ? null : arrangement === 'two-one' ? (
        <div
          className="flex flex-col items-center"
          style={{ gap: BOARD_GAP_PX }}
        >
          <div className="flex" style={{ gap: BOARD_GAP_PX }}>
            {boards.slice(0, 2).map(tile)}
          </div>
          {boards.slice(2).map((node, index) => tile(node, index + 2))}
        </div>
      ) : (
        <div
          className={cx(
            'flex',
            arrangement === 'column' ? 'flex-col' : 'flex-row',
          )}
          style={{ gap: BOARD_GAP_PX }}
        >
          {boards.map(tile)}
        </div>
      )}
    </div>
  )
}

function FrenzyGuesser({ round, mine, frenzy, opponent }: FrenzyPartProps) {
  const { view, actions } = useRoomSession()
  const feedback = useFeedbackForCanvas(frenzyScopeId(round))
  const fresh = useFreshSolves(frenzy.solves)

  const boards = frenzy.boards.map((board) => {
    const solved = fresh.find((solve) => solve.slot === board.slot)
    return (
      <div
        key={board.slot}
        className={cx(
          'relative size-full overflow-hidden rounded-xl border bg-surface',
          solved
            ? 'border-good shadow-[0_0_0_2px_var(--good)]'
            : 'border-ink/10',
        )}
      >
        {board.canvasId ? (
          <ReadOnlyCanvas
            key={board.canvasId}
            canvasId={board.canvasId}
            label={`Board ${board.slot + 1}, drawn by ${mine.drawerName}`}
            className="size-full"
            testId={`frenzy-board-${board.slot}`}
          />
        ) : (
          <EmptyBoard text="No more words" />
        )}
        {solved ? (
          <span
            data-testid="got-it-badge"
            className="pointer-events-none absolute inset-x-1 top-1 flex justify-center"
          >
            <span className="max-w-full truncate rounded-full bg-good px-2 py-0.5 text-[11px] font-bold text-white">
              ✓ {solved.guesserName ?? 'Got it'}
            </span>
          </span>
        ) : null}
      </div>
    )
  })

  const banner = (
    <div className={cx(BANNER, 'bg-surface')}>
      <div className="min-w-0 flex-1">
        <p className="truncate font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-ink/55">
          Frenzy · guess any board
        </p>
        <p className="truncate text-sm font-bold">
          {mine.drawerName} is drawing ·{' '}
          {countsLine(frenzy, opponent, view.teams[opponent.team].name)}
        </p>
      </div>
      <FrenzyHelp role="guesser" />
      <BannerTimer />
    </div>
  )

  const latest = fresh[fresh.length - 1]
  const disabledReason = mine.canGuess
    ? null
    : frenzy.cleared
      ? 'You cleared the whole list!'
      : mine.sittingOut === 'former-drawer'
        ? 'You drew this round, so cheer them on!'
        : mine.sittingOut === 'joined-mid-turn'
          ? 'You joined during this round. You play from the next one.'
          : 'Guessing is closed.'

  return (
    <PlayLayout
      banner={banner}
      canvas={<BoardGallery boards={boards} />}
      dock={
        <div data-testid="guess-dock">
          <GuessDock
            onGuess={actions.guess}
            feedback={feedback}
            idleStatus={
              latest ? (
                <span className="text-xs font-bold text-good">
                  {latest.guesserName ?? 'Your team'} got it! New word on that
                  board.
                </span>
              ) : (
                <LatestTeamGuess guesses={mine.guesses} />
              )
            }
            disabledReason={disabledReason}
          />
        </div>
      }
      feed={
        <GuessFeed
          guesses={mine.guesses}
          label="Team guesses"
          emptyText="Type any word you see on the boards."
        />
      }
      opponent={null}
      aside={<Scoreboard />}
    />
  )
}
