'use client'

import {
  TEAM_IDS,
  otherTeam,
  type RoundResultTeamView,
  type RoundResultsView,
} from '@drawing-games/game-core'

import { Button } from '@/components/ui/button'
import { useCountdown } from '@/components/ui/countdown'
import { cx } from '@/components/ui/cx'
import { TEAM_COLORS, TEAM_SYMBOLS } from '@/components/ui/team-badge'

import { breakdownParts, formatSeconds, signedPoints } from '../../_lib/format'
import { useRoomSession } from '../room-session'
import { DifficultyChip } from '../shared/difficulty-chip'
import {
  Eyebrow,
  INSET_CLASS,
  PAGE_CLASS,
  ScrollPane,
  SECTION_CLASS,
} from '../shared/layout'
import { ReadOnlyCanvas } from '../shared/room-canvas'

const NEXT_LABELS = {
  'word-draft': { button: 'Next round', countdown: 'Next round in' },
  showdown: { button: 'Start the showdown', countdown: 'Showdown in' },
  stats: { button: 'See final scores', countdown: 'Final scores in' },
} as const

export function ResultsScreen({
  results,
}: {
  readonly results: RoundResultsView
}) {
  const { view, me, actions, pending, serverNow } = useRoomSession()
  const { secondsLeft } = useCountdown(view.phaseDeadlineAtMs, serverNow)
  const next =
    results.nextIsModePick === true
      ? { button: 'Next round', countdown: 'Next round in' }
      : NEXT_LABELS[results.nextPhase]
  const winner = results.winner

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScrollPane>
        <div className={PAGE_CLASS}>
          <header aria-live="polite" className={INSET_CLASS}>
            <Eyebrow>Round {results.roundNumber} results</Eyebrow>
            <h2
              className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl"
              data-testid="round-winner"
            >
              {winner
                ? `${view.teams[winner].name} wins round ${results.roundNumber}`
                : results.teams.A.solved || results.teams.B.solved
                  ? 'Round tied'
                  : 'Nobody solved it'}
            </h2>
            {winner && results.shutdownBonus > 0 ? (
              <p className="mt-2 inline-flex flex-wrap items-center gap-2 rounded-xl border border-ink/10 bg-note px-3 py-2 text-sm font-bold">
                Shutdown bonus {signedPoints(results.shutdownBonus)}:{' '}
                {view.teams[winner].name} ended{' '}
                {view.teams[otherTeam(winner)].name}’s win streak.
              </p>
            ) : null}
          </header>

          {results.mode === 'frenzy' ? (
            <FrenzyResults results={results} myTeam={me.team} />
          ) : null}
          <div
            className={cx(
              'grid gap-2 sm:gap-4 md:grid-cols-2',
              results.mode === 'frenzy' && 'hidden',
            )}
          >
            {TEAM_IDS.map((team) => (
              <TeamResult
                key={team}
                result={results.teams[team]}
                won={winner === team}
                shutdown={winner === team ? results.shutdownBonus : 0}
                mine={me.team === team}
              />
            ))}
          </div>

          <section
            aria-label="Scores"
            className={cx(INSET_CLASS, 'grid grid-cols-2 gap-3')}
            data-testid="results-scores"
          >
            {TEAM_IDS.map((team) => (
              <div
                key={team}
                className="rounded-xl px-4 py-3 text-on-team"
                style={{ backgroundColor: TEAM_COLORS[team] }}
              >
                <p className="text-sm font-bold">
                  <span aria-hidden="true">{TEAM_SYMBOLS[team]} </span>
                  {view.teams[team].name}
                </p>
                <p className="font-mono text-3xl font-bold tabular-nums">
                  {results.scores[team]}
                  <span className="sr-only"> points</span>
                </p>
              </div>
            ))}
          </section>
        </div>
      </ScrollPane>

      <div className="shrink-0 border-t border-ink/10 bg-surface px-4 py-3 sm:px-3">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-bold" aria-live="off">
            {next.countdown}{' '}
            <span className="font-mono tabular-nums">
              {secondsLeft ?? '…'}s
            </span>
          </p>
          {results.canContinue ? (
            <Button
              size="lg"
              loading={pending.has('continue')}
              onClick={() =>
                void pending.run('continue', () => actions.continueRound())
              }
            >
              {next.button}
            </Button>
          ) : results.continueHeldBy !== null ? (
            <p
              className="text-sm font-semibold text-ink/65"
              data-testid="surrender-hold"
            >
              {results.continueHeldBy === me.team
                ? 'Your team is voting on a forfeit.'
                : `${view.teams[results.continueHeldBy].name} is voting on a forfeit.`}
            </p>
          ) : (
            <p className="text-sm text-ink/55">The host can skip ahead.</p>
          )}
        </div>
      </div>
    </div>
  )
}

function TeamResult({
  result,
  won,
  shutdown,
  mine,
}: {
  readonly result: RoundResultTeamView
  readonly won: boolean
  readonly shutdown: number
  readonly mine: boolean
}) {
  const { view } = useRoomSession()
  const name = view.teams[result.team].name
  const total = result.points + shutdown
  return (
    <article
      aria-label={`${name} this round`}
      className={cx(SECTION_CLASS, 'sm:overflow-hidden')}
    >
      <header
        className="flex items-center gap-2 px-4 py-2 text-on-team"
        style={{ backgroundColor: TEAM_COLORS[result.team] }}
      >
        <span className="font-bold">
          <span aria-hidden="true">{TEAM_SYMBOLS[result.team]} </span>
          {name}
          {mine ? (
            <span className="ml-1 text-xs font-bold text-on-team/70">
              (you)
            </span>
          ) : null}
        </span>
        {won ? (
          <span className="ml-auto rounded-full bg-note px-2 py-0.5 text-xs font-bold text-ink">
            Round winner
          </span>
        ) : null}
      </header>
      <div className="grid gap-3 px-4 py-3">
        <div>
          <p className="text-xs font-semibold text-ink/55">
            {result.drawerName} drew
          </p>
          <p className="flex flex-wrap items-center gap-2">
            <strong
              className="text-2xl font-bold tracking-[-0.03em]"
              data-testid="result-word"
            >
              {result.term}
            </strong>
            <DifficultyChip
              difficulty={result.difficulty}
              unrated={result.unrated}
              showMultiplier
            />
            <span className="text-xs font-semibold text-ink/50">
              {result.packName}
            </span>
          </p>
          {result.definition ? (
            <p
              className="mt-1 text-sm leading-6 text-ink/65"
              data-testid="result-definition"
            >
              {result.definition}
            </p>
          ) : null}
        </div>
        <ReadOnlyCanvas
          canvasId={result.canvasId}
          label={`${name}'s drawing of ${result.term}`}
          className="aspect-[4/3] w-full"
        />
        {result.solved && result.breakdown ? (
          <div className="grid gap-2">
            <p className="text-sm font-bold">
              {result.solverName} solved it
              {result.solveSeconds !== null
                ? ` in ${formatSeconds(result.solveSeconds)}`
                : ''}
            </p>
            <dl className="grid gap-1 text-sm">
              {breakdownParts(
                result.breakdown,
                result.difficulty,
                result.unrated,
              ).map((part) => (
                <div key={part.label} className="flex justify-between gap-2">
                  <dt className="text-ink/65">{part.label}</dt>
                  <dd className="font-mono font-bold tabular-nums">
                    {signedPoints(part.points)}
                  </dd>
                </div>
              ))}
              {shutdown > 0 ? (
                <div className="flex justify-between gap-2">
                  <dt className="text-ink/65">Shutdown bonus</dt>
                  <dd className="font-mono font-bold tabular-nums">
                    {signedPoints(shutdown)}
                  </dd>
                </div>
              ) : null}
              <div className="mt-1 flex justify-between gap-2 border-t-2 border-ink/10 pt-1">
                <dt className="font-bold">Round total</dt>
                <dd className="font-mono text-base font-bold tabular-nums">
                  {signedPoints(total)}
                </dd>
              </div>
            </dl>
          </div>
        ) : (
          <p className="text-sm font-semibold text-ink/60">
            Not solved · 0 points
          </p>
        )}
      </div>
    </article>
  )
}

function FrenzyResults({
  results,
  myTeam,
}: {
  readonly results: RoundResultsView
  readonly myTeam: string
}) {
  const { view } = useRoomSession()
  const pairs = results.frenzyPairs ?? []
  return (
    <div className="grid gap-3" data-testid="frenzy-results">
      <section className={cx(INSET_CLASS, 'grid gap-2 sm:grid-cols-2')}>
        {TEAM_IDS.map((team) => {
          const result = results.teams[team]
          const frenzy = result.frenzy
          return (
            <div
              key={team}
              className={cx(
                'rounded-xl border border-ink/10 bg-surface px-3 py-2',
                team === myTeam && 'ring-2 ring-ink/10',
              )}
            >
              <p className="text-sm font-bold">
                <span aria-hidden="true">{TEAM_SYMBOLS[team]} </span>
                {view.teams[team].name} · {frenzy?.solvedCount ?? 0} words ·{' '}
                {signedPoints(result.points)}
              </p>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {(frenzy?.words ?? []).map((word, index) => (
                  <li
                    key={`${word.canvasId}-${index}`}
                    className={cx(
                      'rounded-full border px-2 py-0.5 text-xs font-semibold',
                      word.outcome === 'solved'
                        ? 'border-good/30 bg-good-soft text-good-ink'
                        : word.outcome === 'skipped'
                          ? 'border-ink/10 text-ink/45 line-through'
                          : 'border-ink/10 text-ink/60',
                    )}
                  >
                    {word.term}
                    {word.outcome === 'solved' && word.solverName
                      ? ` · ${word.solverName}`
                      : word.outcome === 'open'
                        ? ' · unsolved'
                        : ''}
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </section>
      {pairs.length > 0 ? (
        <section
          className={cx(INSET_CLASS, 'grid gap-2')}
          aria-label="Same word, two drawings"
        >
          <Eyebrow>Same word, two drawings</Eyebrow>
          <div className="flex snap-x gap-3 overflow-x-auto pb-1">
            {pairs.map((pair) => (
              <div key={pair.term} className="w-[18rem] shrink-0 snap-start">
                <p className="mb-1 text-sm font-bold">{pair.term}</p>
                <div className="grid grid-cols-2 gap-2">
                  {TEAM_IDS.map((team) => (
                    <ReadOnlyCanvas
                      key={team}
                      canvasId={pair.canvasIds[team]}
                      label={`${view.teams[team].name}'s ${pair.term}`}
                      className="aspect-[4/3] w-full overflow-hidden rounded-lg border border-ink/10 bg-surface"
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}
