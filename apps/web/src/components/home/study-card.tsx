import { Fragment } from 'react'

import {
  DIFFICULTY_MULTIPLIERS,
  getGuessScoreBreakdown,
  type WordDifficulty,
} from '@drawing-games/game-core'

import { cx } from '@/components/ui/cx'
import { DIFFICULTY_LABELS } from '@/lib/difficulty-labels'

import { Carousel } from './carousel'
import {
  Eyebrow,
  PitchTitle,
  PrimaryLink,
  ROWS_CLASS,
  SlideText,
  SlideTitle,
  SwipeHint,
  Tag,
  TeamName,
  type TagTone,
} from './pitch-parts'

const WORD = "Dijkstra's algorithm"
const ROUND_SECONDS = 90
const SECONDS_LEFT_AT_GUESS = 52

const CLASSES: readonly { readonly name: string; readonly tone: TagTone }[] = [
  { name: 'CS 201', tone: 'blue' },
  { name: 'BIO 110', tone: 'green' },
  { name: 'Spanish 2', tone: 'yellow' },
  { name: 'Bar prep', tone: 'red' },
]

const NOTES: readonly { readonly term: string; readonly meaning: string }[] = [
  { term: WORD, meaning: 'finds the shortest path' },
  { term: 'breadth-first search', meaning: 'visits neighbors level by level' },
  { term: 'cycle', meaning: 'a path that ends where it started' },
]

const CHOICES: readonly {
  readonly term: string
  readonly difficulty: WordDifficulty
  readonly tone: TagTone
}[] = [
  { term: 'cycle', difficulty: 'easy', tone: 'green' },
  { term: 'breadth-first search', difficulty: 'medium', tone: 'yellow' },
  { term: WORD, difficulty: 'hard', tone: 'red' },
]

type GuessKind = 'wrong' | 'close' | 'right'

interface Guess {
  readonly who: string
  readonly text: string
  readonly kind: GuessKind
}

const GUESS_CLASSES: Readonly<Record<GuessKind, string>> = {
  wrong: 'bg-sunk text-ink',
  close: 'bg-note text-ink',
  right: 'bg-good-soft text-good-ink',
}

const TEAM_1_GUESSES: readonly Guess[] = [
  { who: 'Maya', text: 'graph?', kind: 'wrong' },
  { who: 'Leo', text: 'subway map?', kind: 'wrong' },
  { who: 'Maya', text: 'shortest path · So close', kind: 'close' },
  { who: 'Leo', text: `${WORD} ✓`, kind: 'right' },
]

const TEAM_2_GUESSES: readonly Guess[] = [
  { who: 'Ana', text: 'road?', kind: 'wrong' },
  { who: 'Sam', text: 'GPS?', kind: 'wrong' },
  { who: 'Ana', text: 'road trip!', kind: 'wrong' },
]

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export function StudyCard() {
  const points = getGuessScoreBreakdown({
    secondsRemaining: SECONDS_LEFT_AT_GUESS,
    roundSeconds: ROUND_SECONDS,
    difficulty: 'hard',
  }).total

  return (
    <Carousel
      label="Use it for studying"
      slides={[
        <Fragment key="slide-0">
          <Eyebrow>For studying</Eyebrow>
          <PitchTitle>You could even use this app for studying.</PitchTitle>
          <SlideText>
            Make a word pack for a class, paste it from your notes, and play it
            with friends.
          </SlideText>
          <ul aria-label="Example classes" className="flex flex-wrap gap-1.5">
            {CLASSES.map((item) => (
              <li key={item.name} className="flex">
                <Tag tone={item.tone} size="md">
                  {item.name}
                </Tag>
              </li>
            ))}
          </ul>
          <div>
            <p className="pb-1.5 text-[13px] font-semibold text-ink/65">
              CS 201 · Week 6: Graphs
            </p>
            <ul className={ROWS_CLASS}>
              {NOTES.map((note) => (
                <li key={note.term} className="py-2 text-sm leading-5">
                  <span className="font-bold">{note.term}</span>
                  <span className="text-ink/65">: {note.meaning}</span>
                </li>
              ))}
            </ul>
          </div>
          <SwipeHint>Swipe to see a round</SwipeHint>
        </Fragment>,

        <Fragment key="slide-1">
          <SlideTitle>Pick a word</SlideTitle>
          <SlideText>
            One drawer gets three words from the pack and has 15 seconds to pick
            one for both teams. Harder words score more.
          </SlideText>
          <ul className={ROWS_CLASS}>
            {CHOICES.map((choice) => {
              const picked = choice.term === WORD
              return (
                <li
                  key={choice.term}
                  className="flex items-center gap-2.5 py-3"
                >
                  <Tag tone={choice.tone}>
                    {DIFFICULTY_LABELS[choice.difficulty]}
                  </Tag>
                  <span
                    className={cx(
                      'min-w-0 flex-1 text-[17px] font-bold leading-snug',
                      !picked && 'text-ink/65',
                    )}
                  >
                    {choice.term}
                  </span>
                  <span className="shrink-0 font-mono text-[13px] font-semibold text-ink/65">
                    ×{DIFFICULTY_MULTIPLIERS[choice.difficulty]}
                  </span>
                </li>
              )
            })}
          </ul>
          <p className="text-sm text-ink/65">
            Picked: <span className="font-bold text-ink">{WORD}</span>
          </p>
        </Fragment>,

        <Fragment key="slide-2">
          <div className="flex items-baseline justify-between gap-3">
            <SlideTitle>Both teams draw</SlideTitle>
            <span className="font-mono text-[15px] font-semibold tabular-nums">
              <span className="sr-only">Time left: </span>
              {clock(SECONDS_LEFT_AT_GUESS)}
            </span>
          </div>
          <SlideText>
            At the same time, on the same clock. Same word here, very different
            drawings.
          </SlideText>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5">
              <TeamName team={1} />
              <GraphDrawing />
            </div>
            <div className="flex flex-col gap-1.5">
              <TeamName team={2} />
              <MapDrawing />
            </div>
          </div>
        </Fragment>,

        <Fragment key="slide-3">
          <SlideTitle>Your team guesses</SlideTitle>
          <SlideText>
            Type as many guesses as you want. A near miss gets a “So close”.
          </SlideText>
          <div className="grid grid-cols-2 gap-3 border-t border-line pt-3">
            <GuessColumn team={1} guesses={TEAM_1_GUESSES} />
            <GuessColumn team={2} guesses={TEAM_2_GUESSES} />
          </div>
        </Fragment>,

        <Fragment key="slide-4">
          <SlideTitle>See the answer</SlideTitle>
          <SlideText>
            Faster guesses score more. Then everyone sees the word and what it
            means.
          </SlideText>
          <dl className={ROWS_CLASS}>
            <div className="flex items-center gap-2 py-3">
              <dt className="min-w-0 flex-1 text-[15px] font-semibold">
                <span
                  aria-hidden="true"
                  className="mr-2 inline-block size-2.5 rounded-full bg-team-a"
                />
                Team 1 got it with {clock(SECONDS_LEFT_AT_GUESS)} left
              </dt>
              <dd className="shrink-0 font-mono text-sm font-semibold tabular-nums">
                +{points}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3">
              <dt className="text-[15px] font-bold">{WORD}</dt>
              <dd className="text-sm leading-5 text-ink/65">
                Finds the shortest path from one point to every other by always
                visiting the closest unvisited point next.
              </dd>
            </div>
          </dl>
          <PrimaryLink href="/words" className="mt-auto">
            Make a word pack
          </PrimaryLink>
        </Fragment>,
      ]}
    />
  )
}

function GuessColumn({
  team,
  guesses,
}: {
  readonly team: 1 | 2
  readonly guesses: readonly Guess[]
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <TeamName team={team} />
      <ul className="flex flex-col items-start gap-1.5">
        {guesses.map((guess, position) => (
          <li
            key={position}
            className={cx(
              'rounded-lg px-2 py-1 text-[13px] leading-snug',
              GUESS_CLASSES[guess.kind],
            )}
          >
            <strong>{guess.who}</strong> {guess.text}
          </li>
        ))}
      </ul>
    </div>
  )
}

const SKETCH_CLASS =
  'h-auto w-full rounded-xl border border-line bg-paper text-ink'

function GraphDrawing() {
  return (
    <svg
      viewBox="0 0 160 150"
      role="img"
      aria-label="Team 1 draws dots joined by numbered lines and marks the shortest way through"
      className={SKETCH_CLASS}
    >
      <g
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        fill="none"
      >
        <path d="M22 30 L84 20" />
        <path d="M22 30 L46 96" />
        <path d="M84 20 L138 58" />
        <path d="M46 96 L120 124" />
        <path d="M138 58 L120 124" />
        <path d="M46 96 L138 58" />
      </g>
      <path
        d="M22 30 L46 96 L120 124"
        stroke="var(--team-a)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <g fill="var(--paper)" stroke="currentColor" strokeWidth="2.5">
        <circle cx="22" cy="30" r="9" />
        <circle cx="84" cy="20" r="9" />
        <circle cx="46" cy="96" r="9" />
        <circle cx="138" cy="58" r="9" />
        <circle cx="120" cy="124" r="9" />
      </g>
      <g
        aria-hidden="true"
        fontFamily="var(--font-mono)"
        fontSize="12"
        fontWeight="600"
        fill="var(--bad-ink)"
      >
        <text x="50" y="18">
          4
        </text>
        <text x="24" y="70">
          2
        </text>
        <text x="116" y="32">
          5
        </text>
        <text x="78" y="122">
          3
        </text>
        <text x="136" y="96">
          1
        </text>
        <text x="96" y="72">
          9
        </text>
      </g>
      <path d="M10 4 L10 18 L20 11 Z" fill="var(--team-a)" />
    </svg>
  )
}

function MapDrawing() {
  return (
    <svg
      viewBox="0 0 160 150"
      role="img"
      aria-label="Team 2 draws a winding road with houses, a car and a map pin"
      className={SKETCH_CLASS}
    >
      <path
        d="M10 130 C 40 100, 30 70, 70 70 S 110 40, 140 24"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        fill="none"
      />
      <g
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
        fill="none"
      >
        <path d="M20 60 h18 v16 h-18 z M20 60 l9 -9 l9 9" />
        <path d="M100 96 h18 v16 h-18 z M100 96 l9 -9 l9 9" />
      </g>
      <path
        d="M140 6 a10 10 0 0 1 10 10 c0 8 -10 18 -10 18 s-10 -10 -10 -18 a10 10 0 0 1 10 -10 z"
        fill="var(--team-b)"
      />
      <circle cx="140" cy="16" r="3.5" fill="var(--paper)" />
      <g stroke="currentColor" strokeWidth="2">
        <rect
          x="18"
          y="112"
          width="26"
          height="11"
          rx="3"
          fill="var(--alert-soft)"
        />
        <circle cx="24" cy="125" r="3.5" fill="currentColor" />
        <circle cx="38" cy="125" r="3.5" fill="currentColor" />
      </g>
      <path
        d="M44 112 C 60 90, 60 76, 80 72 S 118 44, 136 32"
        stroke="var(--team-b)"
        strokeWidth="3"
        strokeDasharray="2 7"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  )
}
