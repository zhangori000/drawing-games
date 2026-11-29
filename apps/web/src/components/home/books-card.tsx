import { Fragment } from 'react'

import { Carousel } from './carousel'
import {
  Eyebrow,
  PitchTitle,
  PrimaryLink,
  ROWS_CLASS,
  SlideText,
  SlideTitle,
  SwipeHint,
  TeamName,
} from './pitch-parts'

interface Book {
  readonly title: string
  readonly author: string
  readonly soFar: string
  readonly section: string
  readonly words: readonly string[]
  readonly wordCount: number
  readonly nextUp: string
}

const WIND_UP_BIRD: Book = {
  title: 'The Wind-Up Bird Chronicle',
  author: 'Haruki Murakami',
  soFar: 'Book 1 so far',
  section: 'Book 1',
  words: ['the dry well', 'missing cat', 'the wind-up bird'],
  wordCount: 9,
  nextUp: 'Book 2: add after you read it',
}

const WAR_AND_PEACE: Book = {
  title: 'War and Peace',
  author: 'Leo Tolstoy',
  soFar: 'Chapters 1–10 so far',
  section: 'Ch. 1–10',
  words: ['ballroom', 'Natasha', 'Napoleon', 'the comet'],
  wordCount: 12,
  nextUp: 'Ch. 11–20: add after you read them',
}

const TEAMS: readonly { readonly team: 1 | 2; readonly players: string }[] = [
  { team: 1, players: 'Ana, Leo, Maya' },
  { team: 2, players: 'Sam, Jo, Priya' },
]

export function BooksCard() {
  return (
    <Carousel
      label="Read a book together"
      slides={[
        <Fragment key="slide-0">
          <Eyebrow>For book clubs</Eyebrow>
          <PitchTitle>
            Start a book club, or read a book with a friend.
          </PitchTitle>
          <SlideText>
            Keep one word pack per book. Add to it as you read, then draw and
            guess it when you meet.
          </SlideText>
          <ul aria-label="Example books" className={ROWS_CLASS}>
            <BookRow book={WIND_UP_BIRD} cover={<WellCover />} />
            <BookRow book={WAR_AND_PEACE} cover={<CometCover />} />
          </ul>
          <SwipeHint>Swipe to see a pack grow</SwipeHint>
        </Fragment>,

        <Fragment key="slide-1">
          <SlideTitle>A pack that grows as you read</SlideTitle>
          <SlideText>
            After each few chapters, add the things you’d like to draw: people,
            places, objects.
          </SlideText>
          <ul className={ROWS_CLASS}>
            {[WAR_AND_PEACE, WIND_UP_BIRD].map((book) => (
              <li key={book.title} className="flex flex-col gap-2 py-3">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="text-[15px] font-bold">{book.title}</span>
                  <span className="shrink-0 text-[13px] text-ink/65">
                    {book.wordCount} words
                  </span>
                </span>
                <span className="font-mono text-xs font-semibold uppercase tracking-[0.06em] text-ink/65">
                  {book.section}
                </span>
                <span className="flex flex-wrap items-center gap-1.5">
                  {book.words.map((word) => (
                    <span
                      key={word}
                      className="inline-flex h-7.5 items-center rounded-full bg-sunk px-2.5 text-sm font-semibold"
                    >
                      {word}
                    </span>
                  ))}
                  <span className="text-[13px] text-ink/65">
                    +{book.wordCount - book.words.length} more
                  </span>
                </span>
                <span className="text-[13px] text-ink/65">{book.nextUp}</span>
              </li>
            ))}
          </ul>
        </Fragment>,

        <Fragment key="slide-2">
          <SlideTitle>Play it at your next meetup</SlideTitle>
          <SlideText>
            Open a room, pick the book’s word pack, and split into Team 1 and
            Team 2. It only has the chapters you’ve added, so nobody gets
            spoiled.
          </SlideText>
          <ul className={ROWS_CLASS}>
            <li className="flex items-center gap-2.5 py-3">
              <span className="min-w-0 flex-1 text-[15px] font-semibold leading-snug">
                {WAR_AND_PEACE.title}
              </span>
              <span className="shrink-0 text-[13px] text-ink/65">
                {WAR_AND_PEACE.wordCount} words · ch. 1–10
              </span>
            </li>
            {TEAMS.map(({ team, players }) => (
              <li key={team} className="flex items-center gap-2.5 py-3">
                <span className="w-18 shrink-0">
                  <TeamName team={team} />
                </span>
                <span className="min-w-0 flex-1 text-sm leading-5">
                  {players}
                </span>
              </li>
            ))}
          </ul>
          <PrimaryLink href="/words" className="mt-auto">
            Make a word pack for a book
          </PrimaryLink>
        </Fragment>,
      ]}
    />
  )
}

function BookRow({
  book,
  cover,
}: {
  readonly book: Book
  readonly cover: React.ReactNode
}) {
  return (
    <li className="flex items-center gap-3.5 py-2.5">
      {cover}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-base font-semibold leading-snug">
          {book.title}
        </span>
        <span className="text-[13px] text-ink/65">{book.author}</span>
        <span className="text-[13px] text-ink/65">
          {book.soFar} · {book.wordCount} words
        </span>
      </span>
    </li>
  )
}

const COVER_CLASS = 'shrink-0 rounded-md text-white'

function WellCover() {
  return (
    <svg
      viewBox="0 0 60 80"
      width="54"
      height="72"
      role="img"
      aria-label="Drawn cover: a bird and a well under a moon"
      className={COVER_CLASS}
    >
      <rect width="60" height="80" fill="var(--team-a)" />
      <circle cx="44" cy="18" r="7" fill="currentColor" />
      <circle cx="47.5" cy="15.5" r="6.5" fill="var(--team-a)" />
      <g fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M11 32 q5 -5 10 0 q5 -5 10 0" strokeLinecap="round" />
        <ellipse cx="30" cy="56" rx="15" ry="4.5" />
        <path d="M15 56v12a15 4.5 0 0 0 30 0v-12" />
      </g>
    </svg>
  )
}

function CometCover() {
  return (
    <svg
      viewBox="0 0 60 80"
      width="54"
      height="72"
      role="img"
      aria-label="Drawn cover: a comet over a snowy field"
      className={COVER_CLASS}
    >
      <rect width="60" height="80" fill="var(--team-b)" />
      <g stroke="currentColor" strokeLinecap="round">
        <path d="M41 21 L13 45" strokeWidth="2.5" opacity="0.8" />
        <path d="M43 24 L22 49" strokeWidth="1.5" opacity="0.5" />
      </g>
      <circle cx="44" cy="18" r="4.5" fill="currentColor" />
      <path d="M0 62 Q 18 55 32 60 T 60 57 V80 H0 Z" fill="currentColor" />
    </svg>
  )
}
