'use client'

import {
  TEAM_IDS,
  otherTeam,
  type FinalRoundView,
  type FinalView,
  type TeamId,
} from '@drawing-games/game-core'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'

import { Button, buttonClassName } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'
import {
  TEAM_COLORS,
  TEAM_INK_COLORS,
  TEAM_SYMBOLS,
} from '@/components/ui/team-badge'
import { plural } from '@/lib/plural'

import {
  finalAccountStatus,
  playedFinishedMatch,
  type FinalAccountStatus,
} from '../../_lib/account-status'
import { finalResultLine, formatSeconds } from '../../_lib/format'
import { useRoomSession } from '../room-session'
import { DifficultyChip } from '../shared/difficulty-chip'
import { Eyebrow, PAGE_CLASS, ScrollPane } from '../shared/layout'
import { AccountLinkModal, type LinkPurpose } from './account-link-modal'
import { EnlargeableDrawing } from './drawing-viewer'
import { StatsTable } from './stats-table'
import { navigateFromOverlay } from '@/lib/navigation/back-button'
import { markLeftRoom } from '@/lib/navigation/left-room'

export function FinalScreen({ final }: { readonly final: FinalView }) {
  const { me } = useRoomSession()
  const status = finalAccountStatus(me)
  const [openAccountLinkPurpose, setOpenAccountLinkPurpose] =
    useState<LinkPurpose | null>(null)
  const [justLinked, setJustLinked] = useState(false)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScrollPane>
        <div className={PAGE_CLASS}>
          <WinnerBanner final={final} />
          <Facts final={final} />
          <AccountStatusPanel
            status={status}
            focusAfterLink={justLinked}
            onLink={() =>
              setOpenAccountLinkPurpose(
                status.kind === 'can-save' ? 'this-match' : 'next-matches',
              )
            }
          />
          <section aria-labelledby="stats-heading" className="grid gap-2">
            <h3
              id="stats-heading"
              className="px-4 text-xl font-bold tracking-[-0.02em] sm:px-1"
            >
              Who did what
            </h3>
            <StatsTable
              members={final.members}
              myId={me.memberId}
              showdown={final.showdown !== null}
            />
          </section>
          <Timeline rounds={final.rounds} />
        </div>
      </ScrollPane>
      <FinalActions final={final} />
      <AccountLinkModal
        open={openAccountLinkPurpose !== null}
        purpose={openAccountLinkPurpose ?? 'this-match'}
        onClose={() => setOpenAccountLinkPurpose(null)}
        onLinked={() => {
          setOpenAccountLinkPurpose(null)
          setJustLinked(true)
        }}
      />
    </div>
  )
}

function useFocusAfterLink(
  ref: RefObject<HTMLElement | null>,
  focusAfterLink: boolean,
): void {
  useEffect(() => {
    if (!focusAfterLink) return
    const id = window.setTimeout(
      () => ref.current?.focus({ preventScroll: true }),
      0,
    )
    return () => window.clearTimeout(id)
  }, [focusAfterLink, ref])
}

const PANEL =
  'border-y border-ink/10 bg-accent/12 px-4 py-3 outline-none focus-visible:ring-4 focus-visible:ring-accent/40 sm:rounded-xl sm:border sm:p-4'

function AccountStatusPanel({
  status,
  focusAfterLink,
  onLink,
}: {
  readonly status: FinalAccountStatus
  readonly focusAfterLink: boolean
  readonly onLink: () => void
}) {
  const panelRef = useRef<HTMLElement>(null)
  useFocusAfterLink(panelRef, focusAfterLink && status.kind !== 'saved')
  switch (status.kind) {
    case 'saved':
      return (
        <StatsSaved username={status.username} focusLink={focusAfterLink} />
      )
    case 'can-save':
      return (
        <AccountOffer
          heading="Create a quick account to keep your stats"
          onLink={onLink}
        >
          Username and password only — no email. It saves this match, and from
          then on your word history and match stats follow you, and you won’t be
          offered words you’ve already drawn.
        </AccountOffer>
      )
    case 'saved-elsewhere':
      return status.username === null ? (
        <AccountOffer
          heading={`This match is saved to @${status.savedTo}`}
          buttonLabel="Log in or sign up"
          onLink={onLink}
        >
          This seat is signed out now. Log in again (or create another quick
          account) to save your next matches here.
        </AccountOffer>
      ) : (
        <section
          ref={panelRef}
          tabIndex={-1}
          data-testid="stats-saved-elsewhere"
          aria-label="Where this match is saved"
          className={cx(PANEL, 'py-3 text-sm leading-6')}
        >
          <strong className="font-bold">
            This match is saved to @{status.savedTo}
          </strong>
          <span className="text-ink/65">
            {' '}
            · You’re signed in as @{status.username} now, so your next matches
            here are saved there.
          </span>
        </section>
      )
    case 'next-only': {
      const why = status.played
        ? 'Nothing from this match was saved.'
        : 'You didn’t play in this match, so there’s nothing from it to save.'
      return status.username === null ? (
        <AccountOffer heading="Save your next matches" onLink={onLink}>
          {why} A quick account — username and password, no email — keeps your
          word history and match stats from your next match on.
        </AccountOffer>
      ) : (
        <section
          ref={panelRef}
          tabIndex={-1}
          data-testid="stats-next-only"
          aria-label="Stats from the next match"
          className={cx(PANEL, 'py-3 text-sm leading-6')}
        >
          <strong className="font-bold">Signed in as @{status.username}</strong>
          <span className="text-ink/65">
            {' '}
            · {why} Your next matches here will be saved.
          </span>
        </section>
      )
    }
  }
}

function AccountOffer({
  heading,
  buttonLabel = 'Create a quick account',
  onLink,
  children,
}: {
  readonly heading: string
  readonly buttonLabel?: string
  readonly onLink: () => void
  readonly children: ReactNode
}) {
  return (
    <section
      data-testid="account-prompt"
      className={cx(PANEL, 'grid gap-3 sm:flex sm:items-center')}
    >
      <p className="min-w-0 flex-1 text-sm leading-6">
        <strong className="block text-base font-bold">{heading}</strong>
        {children}
      </p>
      <Button variant="primary" onClick={onLink}>
        {buttonLabel}
      </Button>
    </section>
  )
}

function StatsSaved({
  username,
  focusLink,
}: {
  readonly username: string
  readonly focusLink: boolean
}) {
  const linkRef = useRef<HTMLAnchorElement>(null)
  useFocusAfterLink(linkRef, focusLink)
  return (
    <section
      data-testid="stats-saved"
      aria-label="Stats saved"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-ink/10 bg-accent/12 px-4 py-3 sm:rounded-xl sm:border"
    >
      <p className="min-w-0 flex-1 text-sm leading-6">
        <span
          aria-hidden="true"
          className="mr-2 inline-grid size-6 place-items-center rounded-full bg-ink align-middle text-xs font-bold text-note"
        >
          ✓
        </span>
        <strong className="font-bold">Stats saved to @{username}</strong>
        <span className="text-ink/65"> · this match is in your history.</span>
      </p>
      <Link
        ref={linkRef}
        href="/me"
        target="_blank"
        className={buttonClassName('secondary', 'sm')}
      >
        See your stats
        <span className="sr-only"> (opens in a new tab)</span>
      </Link>
    </section>
  )
}

function WinnerBanner({ final }: { readonly final: FinalView }) {
  const { me, view } = useRoomSession()
  const winner = final.winner
  const loser = winner ? otherTeam(winner) : null
  const headline = winner
    ? `${TEAM_SYMBOLS[winner]} ${view.teams[winner].name} wins!`
    : 'It’s a tie!'
  const sub =
    final.endedReason === 'surrender' && loser
      ? `${view.teams[loser].name} forfeited.`
      : winner === null
        ? 'Dead level after every round. Rematch?'
        : !playedFinishedMatch(me)
          ? 'You didn’t play this one. You’re in for the rematch.'
          : finalResultLine(
              winner === me.team ? 'won' : 'lost',
              final.scores.A - final.scores.B,
            )
  return (
    <section
      aria-labelledby="final-heading"
      className={cx(
        'px-4 py-4 sm:rounded-xl sm:p-7',
        winner ? 'text-on-team' : 'text-white',
      )}
      style={{ backgroundColor: winner ? TEAM_COLORS[winner] : '#181713' }}
    >
      <Eyebrow className="text-current! opacity-70">Final score</Eyebrow>
      <h2
        id="final-heading"
        aria-live="polite"
        data-testid="final-winner"
        className="mt-1 text-4xl font-bold tracking-[-0.05em] sm:text-6xl"
      >
        {headline}
      </h2>
      <p className="mt-2 text-base font-semibold opacity-85">{sub}</p>
      <div
        className="mt-5 flex flex-wrap items-end gap-4"
        data-testid="final-scores"
      >
        {TEAM_IDS.map((team) => (
          <p
            key={team}
            className={cx(team !== winner && winner !== null && 'opacity-75')}
          >
            <span className="block text-sm font-bold">
              <span aria-hidden="true">{TEAM_SYMBOLS[team]} </span>
              {view.teams[team].name}
            </span>
            <span className="font-mono text-5xl font-bold tabular-nums">
              {final.scores[team]}
            </span>
          </p>
        ))}
      </div>
    </section>
  )
}

function Facts({ final }: { readonly final: FinalView }) {
  const { view } = useRoomSession()
  const showdown = final.showdown
  const rows: {
    readonly label: string
    readonly value: (team: TeamId) => string
  }[] = [
    { label: 'Rounds won', value: (team) => String(final.roundsWon[team]) },
    {
      label: 'Largest lead',
      value: (team) =>
        final.largestLead[team] > 0 ? `+${final.largestLead[team]}` : '—',
    },
  ]
  if (showdown) {
    rows.push({
      label: 'Showdown',
      value: (team) =>
        `${showdown.cleared[team]}/${showdown.cardCounts[team]} · +${showdown.points[team]}`,
    })
  }
  return (
    <section
      aria-label="Match facts"
      data-testid="final-facts"
      className="border-y border-ink/10 bg-surface px-4 py-2 sm:rounded-xl sm:border"
    >
      <table className="w-full text-[15px]">
        <thead>
          <tr>
            <td />
            {TEAM_IDS.map((team) => (
              <th
                key={team}
                scope="col"
                className="pb-1 pt-1.5 text-right text-sm font-semibold"
              >
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="size-2.5 rounded-full"
                    style={{ backgroundColor: TEAM_COLORS[team] }}
                  />
                  {view.teams[team].name}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-ink/[0.07]">
          {rows.map((row) => (
            <tr key={row.label}>
              <th
                scope="row"
                className="py-2 pr-3 text-left font-normal text-ink/60"
              >
                {row.label}
              </th>
              {TEAM_IDS.map((team) => (
                <td
                  key={team}
                  className="whitespace-nowrap py-2 pl-3 text-right font-bold tabular-nums"
                >
                  {row.value(team)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {showdown ? (
        <p className="border-t border-ink/[0.07] py-2 text-sm text-ink/60">
          {showdown.firstClearTeam
            ? `${view.teams[showdown.firstClearTeam].name} finished the showdown first.`
            : 'Nobody cleared every showdown card.'}
        </p>
      ) : null}
    </section>
  )
}

function Timeline({ rounds }: { readonly rounds: readonly FinalRoundView[] }) {
  const { view } = useRoomSession()
  if (rounds.length === 0) return null
  return (
    <section aria-labelledby="timeline-heading" className="grid gap-3">
      <h3
        id="timeline-heading"
        className="px-4 text-xl font-bold tracking-[-0.02em] sm:px-1"
      >
        Round by round
      </h3>
      <ol className="grid gap-2 sm:gap-3">
        {rounds.map((round) => (
          <li
            key={round.number}
            className="border-y border-ink/10 bg-surface px-4 py-3 sm:rounded-xl sm:border sm:p-4"
          >
            <p className="mb-2 flex items-center gap-2 text-sm font-bold">
              Round {round.number}
              {round.winner ? (
                <span
                  className="rounded-full px-2 py-0.5 text-xs text-on-team"
                  style={{ backgroundColor: TEAM_COLORS[round.winner] }}
                >
                  {TEAM_SYMBOLS[round.winner]} {view.teams[round.winner].name}{' '}
                  won
                </span>
              ) : (
                <span className="rounded-full bg-ink/5 px-2 py-0.5 text-xs">
                  Tied
                </span>
              )}
            </p>
            <div className="grid grid-cols-2 gap-3">
              {TEAM_IDS.map((team) => {
                const entry = round.teams[team]
                return (
                  <div
                    key={team}
                    // minmax(0, 1fr) lets the drawing shrink below its
                    // canvas's pixel width, so two fit side by side on a phone.
                    className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-1.5 md:grid-cols-[11rem_minmax(0,1fr)] md:gap-x-3"
                  >
                    <EnlargeableDrawing
                      className="md:row-span-2"
                      drawing={{
                        canvasId: entry.canvasId,
                        label: `${view.teams[team].name}: ${entry.drawerName}'s drawing of ${entry.term}`,
                        term: entry.term,
                        drawerName: entry.drawerName,
                      }}
                    />
                    <p className="flex flex-wrap items-center gap-1.5">
                      <strong className="font-bold">{entry.term}</strong>
                      <DifficultyChip difficulty={entry.difficulty} />
                    </p>
                    <p className="text-xs leading-5 text-ink/60">
                      <span
                        style={{ color: TEAM_INK_COLORS[team] }}
                        aria-hidden="true"
                      >
                        {TEAM_SYMBOLS[team]}{' '}
                      </span>
                      {entry.drawerName} drew ·{' '}
                      {entry.solved
                        ? `${entry.solverName ?? 'someone'} got it${entry.solveSeconds !== null ? ` in ${formatSeconds(entry.solveSeconds)}` : ''} · ${plural(entry.points, 'pt')}`
                        : 'not solved'}
                    </p>
                  </div>
                )
              })}
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

function FinalActions({ final }: { readonly final: FinalView }) {
  const { actions, pending, roomCode } = useRoomSession()
  const router = useRouter()
  const home = () =>
    pending.run('home', async () => {
      navigateFromOverlay()
      await actions.leave()
      markLeftRoom(roomCode)
      router.replace('/')
    })
  return (
    <div className="shrink-0 border-t border-ink/10 bg-surface px-4 py-3 sm:px-3">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-2">
        {final.canRematch ? (
          <>
            <Button
              size="lg"
              variant="success"
              loading={pending.has('rematch-same')}
              onClick={() =>
                void pending.run('rematch-same', () =>
                  actions.rematch('same-settings'),
                )
              }
            >
              Run it back
            </Button>
            <Button
              size="lg"
              variant="secondary"
              loading={pending.has('rematch-change')}
              onClick={() =>
                void pending.run('rematch-change', () =>
                  actions.rematch('change-settings'),
                )
              }
            >
              Change settings
            </Button>
          </>
        ) : (
          <p className="text-sm font-semibold text-ink/60">
            Waiting for the host to start a rematch…
          </p>
        )}
        <Button
          size="lg"
          variant="ghost"
          className="ml-auto"
          loading={pending.has('home')}
          onClick={() => void home()}
        >
          Back to home
        </Button>
      </div>
    </div>
  )
}
