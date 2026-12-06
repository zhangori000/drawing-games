'use client'

import {
  type MyTeamRoundView,
  type OpponentRoundView,
  type RoomView,
  type RoundView,
  type WordDifficulty,
} from '@drawing-games/game-core'

import { useCountdown } from '@/components/ui/countdown'
import { cx } from '@/components/ui/cx'
import { TEAM_COLORS, TEAM_SYMBOLS } from '@/components/ui/team-badge'
import { plural } from '@/lib/plural'

import {
  difficultyMultiplierLabel,
  difficultyStake,
  multipliesScore,
} from '../../_lib/format'
import { roundRoles } from '../../_lib/round-roles'
import { useCompactScreen } from '../../_lib/use-media-query'
import { useRoomSession } from '../room-session'
import { DifficultyChip } from '../shared/difficulty-chip'
import {
  Card,
  Eyebrow,
  INSET_CLASS,
  PAGE_CLASS,
  ScrollPane,
} from '../shared/layout'
import { DraftCards } from './draft-cards'
import { RoundRoles } from './round-roles'

export function DraftScreen({ round }: { readonly round: RoundView }) {
  const { serverNow, view, me } = useRoomSession()
  const { secondsLeft, urgent } = useCountdown(
    round.draftDeadlineAtMs,
    serverNow,
  )
  const isPhoneLayout = useCompactScreen()
  const mine = round.mine
  const opponent = round.opponent
  if (!mine) return null
  const sharedWordPickerTeam = round.wordPicker
  const oneWordForBothTeams = sharedWordPickerTeam !== null
  const otherTeamPicks =
    oneWordForBothTeams && sharedWordPickerTeam !== mine.team

  return (
    <ScrollPane>
      <div className={PAGE_CLASS}>
        <header
          className={cx(
            INSET_CLASS,
            'flex flex-wrap items-end justify-between gap-3',
          )}
        >
          <div>
            <Eyebrow>Round {round.number} · word draft</Eyebrow>
            <h2
              className={cx(
                'font-bold tracking-[-0.04em]',
                isPhoneLayout ? 'text-2xl' : 'text-3xl sm:text-4xl',
              )}
            >
              {draftHeading({
                teams: view.teams,
                mine,
                opponent,
                oneWordForBothTeams,
                otherTeamPicks,
              })}
            </h2>
          </div>
          {secondsLeft !== null && !isPhoneLayout ? (
            <p
              className={cx(
                'rounded-xl border border-ink/10 px-4 py-2 font-mono text-2xl font-bold tabular-nums',
                urgent
                  ? 'animate-urgent-pulse bg-alert text-on-alert motion-reduce:animate-none'
                  : 'bg-surface',
              )}
              aria-hidden="true"
            >
              {secondsLeft}s
            </p>
          ) : null}
        </header>

        {opponent ? (
          <div className={INSET_CLASS}>
            <RoundRoles
              teams={roundRoles({
                members: view.members,
                meId: me.memberId,
                mine,
                opponent,
              })}
            />
          </div>
        ) : null}

        {mine.amDrawer && otherTeamPicks ? (
          <WatchTheOtherDrawerPick picker={opponent} />
        ) : mine.amDrawer ? (
          <DrawerDraft
            mine={mine}
            isPhoneLayout={isPhoneLayout}
            oneWordForBothTeams={oneWordForBothTeams}
          />
        ) : (
          <GuesserDraft mine={mine} />
        )}
        {opponent && !oneWordForBothTeams ? (
          <OpponentDraft opponent={opponent} />
        ) : null}
      </div>
    </ScrollPane>
  )
}

function draftHeading({
  teams,
  mine,
  opponent,
  oneWordForBothTeams,
  otherTeamPicks,
}: {
  readonly teams: RoomView['teams']
  readonly mine: MyTeamRoundView
  readonly opponent: OpponentRoundView | null
  readonly oneWordForBothTeams: boolean
  readonly otherTeamPicks: boolean
}): string {
  if (otherTeamPicks) {
    const picker = opponent
      ? `${opponent.drawerName} (${teams[opponent.team].name})`
      : mine.drawerName
    return `${picker} is picking the word for both teams…`
  }
  if (mine.amDrawer) {
    if (mine.chosen) return 'Locked in!'
    return oneWordForBothTeams
      ? 'Pick the word for both teams'
      : 'Pick your team’s word'
  }
  if (mine.chosen) return `${mine.drawerName} picked a word`
  return oneWordForBothTeams
    ? `${mine.drawerName} is picking the word for both teams…`
    : `${mine.drawerName} is picking your word…`
}

function WatchTheOtherDrawerPick({
  picker,
}: {
  readonly picker: OpponentRoundView | null
}) {
  const cards = picker?.options ?? []
  const consideredCard = cards.find((card) => card.highlighted)
  const pickerName = picker?.drawerName ?? 'They'
  return (
    <Card className="grid gap-3">
      <p data-testid="shared-word-waiting" className="text-lg font-bold">
        You’ll draw the word {pickerName} locks in.
      </p>
      {cards.length > 0 ? (
        <div className="grid gap-2">
          <p
            data-testid="shared-word-considering"
            className="sr-only"
            aria-live="polite"
          >
            {consideredCard
              ? `${pickerName} is looking at “${consideredCard.term}”`
              : `${pickerName} hasn’t chosen yet`}
          </p>
          <ul
            className="grid gap-2 sm:grid-cols-3"
            aria-label={`${pickerName}’s cards`}
          >
            {cards.map((card) => (
              <li
                key={`${card.term}-${card.difficulty}`}
                data-testid="shared-word-card"
                data-highlighted={card.highlighted ? '' : undefined}
                className={cx(
                  'flex min-h-16 items-center gap-2 rounded-xl border px-3 py-2 transition',
                  card.highlighted
                    ? 'border-accent bg-note ring-4 ring-accent/40'
                    : 'border-ink/10 bg-surface',
                  consideredCard && !card.highlighted && 'opacity-55',
                )}
              >
                <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <DifficultyChip
                      difficulty={card.difficulty}
                      unrated={card.unrated}
                    />
                    {card.highlighted ? (
                      <span
                        aria-hidden="true"
                        className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold text-on-accent"
                      >
                        {pickerName} is looking at this
                      </span>
                    ) : null}
                  </span>
                  <span className="break-words text-xl font-bold leading-tight tracking-[-0.03em]">
                    {card.term}
                  </span>
                  <span className="sr-only">
                    , {difficultyStake(card.difficulty, card.unrated)}
                    {card.highlighted ? ', being considered' : ''}
                  </span>
                </span>
                <ScoreMultiplierPill difficulty={card.difficulty} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Card>
  )
}

function ScoreMultiplierPill({
  difficulty,
}: {
  readonly difficulty: WordDifficulty
}) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'shrink-0 rounded-full px-2 py-0.5 font-mono text-xs font-bold',
        multipliesScore(difficulty)
          ? 'bg-ink text-note'
          : 'bg-ink/5 text-ink/55',
      )}
    >
      {difficultyMultiplierLabel(difficulty)}
    </span>
  )
}

function DrawerDraft({
  mine,
  isPhoneLayout,
  oneWordForBothTeams,
}: {
  readonly mine: MyTeamRoundView
  readonly isPhoneLayout: boolean
  readonly oneWordForBothTeams: boolean
}) {
  if (mine.chosen && mine.word) {
    return (
      <Card className="grid gap-2 bg-note">
        <p className="text-sm font-bold text-ink/60">You’ll draw</p>
        <p className="flex flex-wrap items-center gap-3">
          <strong
            data-testid="drawer-word"
            className="text-4xl font-bold tracking-[-0.04em]"
          >
            {mine.word.term}
          </strong>
          <DifficultyChip
            difficulty={mine.word.difficulty}
            unrated={mine.word.unrated}
            showMultiplier
            size="md"
          />
        </p>
        <p className="text-sm text-ink/60">
          Waiting for the other drawer to pick.
        </p>
      </Card>
    )
  }
  const keyboardHint = oneWordForBothTeams
    ? 'Press a card’s number to choose it and Enter to lock it in.'
    : 'Tap a card to pick it, or press its number.'
  return (
    <div className={cx(INSET_CLASS, 'grid', isPhoneLayout ? 'gap-2' : 'gap-3')}>
      {isPhoneLayout ? (
        oneWordForBothTeams ? null : (
          <p className="text-sm leading-5 text-ink/65">
            Tap a word to pick it.
          </p>
        )
      ) : (
        <p className="text-sm leading-6 text-ink/65">{keyboardHint}</p>
      )}
      <DraftCards
        options={mine.options ?? []}
        replacementsLeft={mine.replacementsLeft ?? 0}
        compact={isPhoneLayout}
        {...(oneWordForBothTeams
          ? { shared: { highlightedWordId: mine.highlightedWordId ?? null } }
          : {})}
      />
    </div>
  )
}

function GuesserDraft({ mine }: { readonly mine: MyTeamRoundView }) {
  if (!mine.chosen) return null
  return (
    <Card>
      {mine.difficulty ? (
        <p className="flex flex-wrap items-center gap-2 text-lg font-bold">
          Your word is
          <DifficultyChip
            difficulty={mine.difficulty}
            showMultiplier
            size="md"
          />
        </p>
      ) : (
        <p className="text-lg font-bold">{mine.drawerName} locked in a word.</p>
      )}
    </Card>
  )
}

function OpponentDraft({ opponent }: { readonly opponent: OpponentRoundView }) {
  const { view } = useRoomSession()
  const teamName = view.teams[opponent.team].name
  const swapCount = opponent.actions?.length ?? 0
  return (
    <section
      aria-labelledby="opponent-draft-heading"
      data-testid="opponent-draft"
      className={INSET_CLASS}
    >
      <h3
        id="opponent-draft-heading"
        className="flex flex-wrap items-center gap-2 text-base font-bold"
      >
        <span
          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-sm text-on-team"
          style={{ backgroundColor: TEAM_COLORS[opponent.team] }}
        >
          <span aria-hidden="true">{TEAM_SYMBOLS[opponent.team]}</span>
          {teamName}
        </span>
        {opponent.drawerName} is {opponent.chosen ? 'locked in' : 'choosing'}
        {opponent.chosen ? <span aria-hidden="true">✓</span> : null}
      </h3>
      {opponent.options ? (
        <ul
          className="mt-3 flex flex-wrap gap-2"
          aria-label={`${teamName}'s cards`}
        >
          {opponent.options.map((option) => (
            <li
              key={`${option.term}-${option.difficulty}`}
              className="flex items-center gap-2 rounded-xl border-2 border-ink/15 bg-surface px-3 py-2 text-sm font-bold"
            >
              {option.term}
              <span className="sr-only">
                , {difficultyStake(option.difficulty)}
              </span>
              <DifficultyChip difficulty={option.difficulty} />
            </li>
          ))}
        </ul>
      ) : null}
      {swapCount > 0 ? (
        <p className="mt-2 text-sm text-ink/55">
          {plural(swapCount, 'card')} swapped
        </p>
      ) : null}
    </section>
  )
}
