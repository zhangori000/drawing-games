'use client'

import {
  DIFFICULTY_BONUSES,
  MAX_SPEED_POINTS,
  MIN_SPEED_POINTS,
  ownWordCluesAllowed,
  TEAM_NAMES,
  WORD_DIFFICULTIES,
  type MyTeamRoundView,
  type OpponentRoundView,
  type RoundView,
} from '@drawing-games/game-core'

import { useCountdown } from '@/components/ui/countdown'
import { cx } from '@/components/ui/cx'
import { TEAM_COLORS, TEAM_SYMBOLS } from '@/components/ui/team-badge'

import { difficultyStake, plural } from '../../_lib/format'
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

/**
 * Both drawers pick their team's word at the same time; with one shared
 * word, only the picker team's drawer picks and the other team waits for it.
 */
export function DraftScreen({ round }: { readonly round: RoundView }) {
  const { serverNow, view, me } = useRoomSession()
  const { secondsLeft, urgent } = useCountdown(
    round.draftDeadlineAtMs,
    serverNow,
  )
  // Phones: the top bar already shows the countdown, so the big copy goes
  // and the cards become compact rows that all fit on screen.
  const compact = useCompactScreen()
  const mine = round.mine
  const opponent = round.opponent
  if (!mine) return null
  const picker = round.wordPicker
  // Shared word picked by the other team: nothing to pick here.
  const waiting = picker !== null && picker !== mine.team
  const pickerName =
    waiting && opponent
      ? `${opponent.drawerName} (${TEAM_NAMES[opponent.team]})`
      : mine.drawerName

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
                compact ? 'text-2xl' : 'text-3xl sm:text-4xl',
              )}
            >
              {waiting
                ? `${pickerName} is picking the word for both teams…`
                : mine.amDrawer
                  ? mine.chosen
                    ? 'Locked in!'
                    : picker !== null
                      ? 'Pick the word for both teams'
                      : 'Pick your team’s word'
                  : mine.chosen
                    ? `${mine.drawerName} picked a word`
                    : picker !== null
                      ? `${mine.drawerName} is picking the word for both teams…`
                      : `${mine.drawerName} is picking your word…`}
            </h2>
          </div>
          {secondsLeft !== null && !compact ? (
            <p
              className={cx(
                'rounded-xl border border-black/10 px-4 py-2 font-mono text-2xl font-bold tabular-nums',
                urgent
                  ? 'animate-urgent-pulse bg-[#ff6b4a] text-[#181713] motion-reduce:animate-none'
                  : 'bg-white',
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

        {mine.amDrawer && waiting ? (
          <WaitingDrawer pickerName={pickerName} opponent={opponent} />
        ) : mine.amDrawer ? (
          <DrawerDraft
            mine={mine}
            compact={compact}
            sharedWith={
              picker !== null && opponent
                ? `${opponent.drawerName} (${TEAM_NAMES[opponent.team]})`
                : null
            }
          />
        ) : (
          <TeammateDraft mine={mine} />
        )}
        {opponent && picker !== null && !waiting ? (
          <SharedWordNote opponent={opponent} />
        ) : opponent && !(waiting && mine.amDrawer) ? (
          // The waiting drawer already watches the picker's cards above, a
          // swapped card included, so they get no second block about it.
          <OpponentDraft opponent={opponent} />
        ) : null}
      </div>
    </ScrollPane>
  )
}

/**
 * The other team's drawer, waiting for the shared word: they watch the
 * picker's cards, as large as the picker's own, with the one being
 * considered marked live until it is locked in. The mark on the card is the
 * whole indication; the same news is only spoken for screen readers.
 */
function WaitingDrawer({
  pickerName,
  opponent,
}: {
  readonly pickerName: string
  readonly opponent: OpponentRoundView | null
}) {
  const cards = opponent?.options ?? []
  const considering = cards.find((card) => card.highlighted)
  const name = opponent?.drawerName ?? 'They'
  return (
    <Card className="grid gap-3">
      <p data-testid="shared-word-waiting" className="text-lg font-bold">
        You’ll draw the word {name} locks in.
      </p>
      {cards.length > 0 ? (
        <div className="grid gap-2">
          <p
            data-testid="shared-word-considering"
            className="sr-only"
            aria-live="polite"
          >
            {considering
              ? `${name} is looking at “${considering.term}”`
              : `${name} hasn’t chosen yet`}
          </p>
          <ul
            className="grid gap-2 sm:grid-cols-3"
            aria-label={`${pickerName}’s cards`}
          >
            {cards.map((card) => {
              const bonus = DIFFICULTY_BONUSES[card.difficulty]
              return (
                <li
                  key={`${card.term}-${card.difficulty}`}
                  data-testid="shared-word-card"
                  data-highlighted={card.highlighted ? '' : undefined}
                  className={cx(
                    'flex min-h-16 items-center gap-2 rounded-xl border px-3 py-2 transition',
                    card.highlighted
                      ? 'border-[#5c4cf2] bg-[#fbf3cf] ring-4 ring-[#5c4cf2]/40'
                      : 'border-black/10 bg-[#fffdf7]',
                    considering && !card.highlighted && 'opacity-55',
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
                          className="rounded-full bg-[#5c4cf2] px-2 py-0.5 text-[11px] font-bold text-white"
                        >
                          {name} is looking at this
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
                  <span
                    aria-hidden="true"
                    className={cx(
                      'shrink-0 rounded-full px-2 py-0.5 font-mono text-xs font-bold',
                      bonus > 0
                        ? 'bg-[#181713] text-[#fbf3cf]'
                        : 'bg-black/5 text-black/55',
                    )}
                  >
                    {bonus > 0 ? `+${bonus} pts` : 'No bonus'}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}
    </Card>
  )
}

/** The picker team's view of the other team, which only waits. */
function SharedWordNote({
  opponent,
}: {
  readonly opponent: OpponentRoundView
}) {
  return (
    <p className={cx(INSET_CLASS, 'text-sm leading-6 text-black/60')}>
      <span className="font-bold text-[#181713]">
        {opponent.drawerName} ({TEAM_NAMES[opponent.team]})
      </span>{' '}
      watches your pick and draws the same word.
    </p>
  )
}

function DrawerDraft({
  mine,
  compact,
  sharedWith,
}: {
  readonly mine: MyTeamRoundView
  readonly compact: boolean
  /** The other team's drawer, e.g. "Mina (Team 2)", when they draw this word too. */
  readonly sharedWith: string | null
}) {
  if (mine.chosen && mine.word) {
    return (
      <Card className="grid gap-2 bg-[#fbf3cf]">
        <p className="text-sm font-bold text-black/60">You’ll draw</p>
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
            showBonus
            size="md"
          />
        </p>
        <p className="text-sm text-black/60">
          Drawing starts as soon as the other drawer picks. Get your idea ready!
        </p>
      </Card>
    )
  }
  // A host's own words come without meanings to look up.
  const anyDefinition = (mine.options ?? []).some(
    (option) => option.definition !== null,
  )
  return (
    <div className={cx(INSET_CLASS, 'grid', compact ? 'gap-2' : 'gap-3')}>
      {sharedWith && !compact ? (
        <p className="text-sm font-bold leading-5">
          Tap a card, then lock it in. {sharedWith} sees the card you tap; both
          teams draw it and get its bonus.
        </p>
      ) : null}
      {compact ? (
        <p className="text-sm leading-5 text-black/65">
          {sharedWith
            ? 'Tap a word, then lock it in. '
            : 'Tap a word to pick it; harder ones earn a bigger bonus. '}
          Tap{' '}
          {anyDefinition ? (
            <>
              <span className="font-bold text-[#5c4cf2]">?</span> for its
              meaning or to swap it.
            </>
          ) : (
            <>
              <span className="font-bold text-[#5c4cf2]">⇄</span> to swap it.
            </>
          )}
        </p>
      ) : (
        <p className="text-sm leading-6 text-black/65">
          {sharedWith
            ? 'Press a card’s number to choose it and Enter to lock it in. '
            : 'Tap a card to pick it (or press its number). '}
          Harder words score a bigger bonus if your team solves them.{' '}
          {anyDefinition ? (
            <>
              Not sure what one means? Tap <em>What’s this?</em> first.
            </>
          ) : (
            'These are the host’s own words, so there are no meanings to look up.'
          )}
        </p>
      )}
      <DraftCards
        options={mine.options ?? []}
        replacementsLeft={mine.replacementsLeft ?? 0}
        compact={compact}
        {...(sharedWith
          ? { shared: { highlightedWordId: mine.highlightedWordId ?? null } }
          : {})}
      />
    </div>
  )
}

function TeammateDraft({ mine }: { readonly mine: MyTeamRoundView }) {
  const { view } = useRoomSession()
  // With the cards shown to opponents, the room sends guessers no clue
  // about which card was picked (not even its difficulty).
  const clues = ownWordCluesAllowed(view.settings)
  return (
    <Card className="grid gap-4">
      {mine.chosen && mine.difficulty ? (
        <p className="flex flex-wrap items-center gap-2 text-lg font-bold">
          Your word is
          <DifficultyChip difficulty={mine.difficulty} showBonus size="md" />—
          get ready to guess!
        </p>
      ) : mine.chosen ? (
        <p className="text-lg font-bold">
          {mine.drawerName} locked in a word—get ready to guess!
        </p>
      ) : (
        <p className="text-base leading-7 text-black/70">
          You’ll see what {mine.drawerName} draws and race the clock to guess
          it.{' '}
          {clues
            ? 'You only learn how hard it is, never the word.'
            : 'The other team can see the cards, so you get no clues about which one was picked. You’ll see its bonus in the results.'}
        </p>
      )}
      <div>
        <p className="mb-2 text-sm font-bold">What a solve is worth</p>
        <ul className="flex flex-wrap gap-2">
          {WORD_DIFFICULTIES.map((difficulty) => (
            <li key={difficulty}>
              <DifficultyChip difficulty={difficulty} size="md" />
              <span className="sr-only">: </span>
              <span className="ml-1 text-sm font-semibold text-black/60">
                {MIN_SPEED_POINTS}–{MAX_SPEED_POINTS} speed{' '}
                {DIFFICULTY_BONUSES[difficulty] > 0
                  ? `+ ${DIFFICULTY_BONUSES[difficulty]}`
                  : ''}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  )
}

function OpponentDraft({ opponent }: { readonly opponent: OpponentRoundView }) {
  const name = TEAM_NAMES[opponent.team]
  const swaps = opponent.actions ?? []
  const seen = swaps.filter((action) => action.reason === 'seen-before').length
  const unknown = swaps.length - seen
  return (
    <section aria-labelledby="opponent-draft-heading" className={INSET_CLASS}>
      <h3
        id="opponent-draft-heading"
        className="flex flex-wrap items-center gap-2 text-base font-bold"
      >
        <span
          className="inline-flex items-center gap-1 rounded-full border border-black/10 px-2 py-0.5 text-sm text-white"
          style={{ backgroundColor: TEAM_COLORS[opponent.team] }}
        >
          <span aria-hidden="true">{TEAM_SYMBOLS[opponent.team]}</span>
          {name}
        </span>
        {opponent.drawerName} is {opponent.chosen ? 'locked in' : 'choosing'}
        {opponent.chosen ? <span aria-hidden="true">✓</span> : null}
      </h3>
      {opponent.options ? (
        <ul
          className="mt-3 flex flex-wrap gap-2"
          aria-label={`${name}'s cards`}
        >
          {opponent.options.map((option) => (
            <li
              key={`${option.term}-${option.difficulty}`}
              className="flex items-center gap-2 rounded-xl border-2 border-black/15 bg-white px-3 py-2 text-sm font-bold"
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
      <p className="mt-2 text-sm text-black/55">
        {opponent.actions === null
          ? opponent.options
            ? ''
            : `${name}’s draft is hidden in this room.`
          : swaps.length === 0
            ? 'No swaps yet.'
            : [
                seen > 0
                  ? `${plural(seen, 'card')} swapped as “seen it”`
                  : null,
                unknown > 0
                  ? `${plural(unknown, 'card')} swapped as “don’t know it”`
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
        {opponent.options ? ' You won’t see which one they pick.' : ''}
      </p>
    </section>
  )
}
