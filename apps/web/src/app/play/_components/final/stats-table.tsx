import type { FinalView } from '@drawing-games/game-core'
import type { ReactNode } from 'react'

import { cx } from '@/components/ui/cx'
import { TEAM_INK_COLORS, TEAM_SYMBOLS } from '@/components/ui/team-badge'

import { formatMs } from '../../_lib/format'
import { useRoomSession } from '../room-session'

type FinalMember = FinalView['members'][number]

export function StatsTable({
  members,
  myId,
  showdown,
}: {
  readonly members: readonly FinalMember[]
  readonly myId: string
  readonly showdown: boolean
}) {
  const { view } = useRoomSession()
  const sorted = [...members].sort((left, right) =>
    left.team === right.team ? 0 : left.team === 'A' ? -1 : 1,
  )
  return (
    <div className="grid gap-2">
      <div className="overflow-x-auto overscroll-x-contain border-y border-ink/10 bg-surface sm:rounded-xl sm:border">
        <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
          <caption className="sr-only">Per-player stats for this match</caption>
          <thead>
            <tr className="border-b border-ink/10 font-mono text-[11px] uppercase tracking-[0.12em] text-ink/55">
              <th
                scope="col"
                className="sticky left-0 z-[1] min-w-36 bg-surface px-3 py-2"
              >
                Player
              </th>
              <th scope="col" className="px-2 py-2 text-right">
                Drawings solved
              </th>
              <th scope="col" className="px-2 py-2 text-right">
                Correct guesses
              </th>
              <th scope="col" className="px-2 py-2 text-right">
                Accuracy
              </th>
              <th scope="col" className="px-2 py-2 text-right">
                Fastest
              </th>
              <th scope="col" className="px-2 py-2 text-right">
                Close calls
              </th>
              <th scope="col" className="px-2 py-2 text-right">
                Hard words
              </th>
              <th scope="col" className="px-2 py-2 text-right">
                Points won
              </th>
              {showdown ? (
                <th scope="col" className="px-3 py-2 text-right">
                  Showdown cards
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {sorted.map((member) => {
              const stats = member.stats
              const accuracy =
                stats.guessesSubmitted > 0
                  ? `${Math.round((stats.correctGuesses / stats.guessesSubmitted) * 100)}%`
                  : '—'
              const mine = member.memberId === myId
              return (
                <tr
                  key={member.memberId}
                  data-left={member.left ? 'true' : undefined}
                  className={cx(
                    'border-b border-ink/10 last:border-b-0',
                    mine && 'bg-note/50',
                    member.left && 'text-ink/70',
                  )}
                >
                  <th
                    scope="row"
                    className={cx(
                      'sticky left-0 z-[1] min-w-36 max-w-48 px-3 py-2 font-bold',
                      // A pinned cell needs a solid background, or the numbers
                      // scrolling under it would show through.
                      mine
                        ? 'bg-[color-mix(in_srgb,var(--note)_50%,var(--surface))]'
                        : 'bg-surface',
                    )}
                  >
                    <span className="flex items-start gap-1.5">
                      <span
                        aria-hidden="true"
                        className="shrink-0"
                        style={{ color: TEAM_INK_COLORS[member.team] }}
                      >
                        {TEAM_SYMBOLS[member.team]}
                      </span>
                      <span className="sr-only">
                        {view.teams[member.team].name}:{' '}
                      </span>
                      <span className="grid min-w-0">
                        <span className="break-words">
                          {member.displayName}
                        </span>
                        {member.kind === 'bot' || member.left ? (
                          <span className="text-xs font-medium text-ink/50">
                            {member.kind === 'bot' ? 'Bot' : null}
                            {member.kind === 'bot' && member.left
                              ? ' · '
                              : null}
                            {member.left ? (
                              <span data-testid="left-tag">Left</span>
                            ) : null}
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </th>
                  <Cell>
                    {stats.drawingsSolved}/{stats.roundsDrawn}
                  </Cell>
                  <Cell>
                    {stats.correctGuesses}/{stats.guessesSubmitted}
                  </Cell>
                  <Cell>{accuracy}</Cell>
                  <Cell>{formatMs(stats.fastestCorrectMs)}</Cell>
                  <Cell>{stats.closeGuesses}</Cell>
                  <Cell>{stats.hardWordsSolved}</Cell>
                  <Cell strong>{stats.pointsWon}</Cell>
                  {showdown ? (
                    <Cell>
                      {stats.showdownCardsDrawn} drawn ·{' '}
                      {stats.showdownCardsGuessed} guessed
                    </Cell>
                  ) : null}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <StatsPollLink />
    </div>
  )
}

/**
 * Dual Draw is in beta, so players pick which stats get recorded next. The
 * poll is the idea board's Stats topic: liking an idea is a vote, and anyone
 * can post a new stat. It opens in a new tab so the room stays open here.
 */
function StatsPollLink() {
  return (
    <a
      href="/ideas?topic=stats"
      target="_blank"
      rel="noopener"
      data-testid="stats-poll"
      className="mx-4 flex min-h-11 items-center gap-3 rounded-xl bg-ink/[0.05] px-3 py-2 text-sm hover:bg-ink/[0.08] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35 sm:mx-0"
    >
      <span aria-hidden="true" className="text-lg">
        📊
      </span>
      <span className="grid flex-1">
        <span className="font-bold">What stats should we record?</span>
        <span className="text-xs text-ink/60">
          Beta: vote for a stat or suggest a new one
        </span>
      </span>
      <span aria-hidden="true" className="text-ink/50">
        ›
      </span>
    </a>
  )
}

function Cell({
  children,
  strong = false,
}: {
  readonly children: ReactNode
  readonly strong?: boolean
}) {
  return (
    <td
      className={cx(
        'whitespace-nowrap px-2 py-2 text-right font-mono tabular-nums',
        strong && 'font-bold',
      )}
    >
      {children}
    </td>
  )
}
