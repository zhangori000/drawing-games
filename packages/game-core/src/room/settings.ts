import type { OpponentDraftVisibility } from '../settings'

/**
 * Lobby-configurable rules for a live room. Every connected player can see
 * these (except the custom words themselves, which only the host receives;
 * see `RoomSettingsView`); only the host may change them, and only in the
 * lobby.
 */
export type DifficultyMix = 'balanced' | 'easy' | 'mixed' | 'hard'

/**
 * - `hidden-vote`: guessers see nothing about length until a team-majority
 *   vote (available after `hintUnlockSeconds`) reveals blanks for `hintCost`.
 * - `shown`: blanks are visible from the first second at no cost.
 * - `hidden`: length is never revealed.
 */
export type WordLengthMode = 'hidden-vote' | 'shown' | 'hidden'

export type CustomWordsMode = 'mix' | 'only'

/**
 * Which team's drawer picks the one word both teams draw, when
 * `sharedWord` is on:
 * - `trailing`: the team behind on score;
 * - `leading`: the team ahead on score;
 * - `alternate`: the team that did not pick last time.
 * A tie (and round 1) goes to the team that did not pick the previous
 * shared word; Team 1 picks the first one.
 */
export type SharedWordPicker = 'trailing' | 'alternate' | 'leading'

export interface RoomSettings {
  /** Normal rounds before the optional showdown. Even, 2–16. */
  readonly rounds: number
  readonly drawingSeconds: number
  readonly wordDraftSeconds: number
  readonly roundResultsSeconds: number
  /** Cards offered to each drawer during the word draft. 2–5. */
  readonly wordChoiceCount: number
  /** Shared allowance for "seen it" and "don't know it" replacements. 0–5. */
  readonly replacementsPerDrawer: number
  /**
   * Both teams draw the same word each round: one drawer (see
   * `sharedWordPicker`) gets the cards and picks, the other is handed the
   * pick. Off: each drawer picks their own team's word. Rooms saved before
   * this setting existed have no value and play with it off (`sharedWordOn`).
   */
  readonly sharedWord: boolean
  readonly sharedWordPicker: SharedWordPicker
  readonly opponentDraftVisibility: OpponentDraftVisibility
  readonly wordLengthMode: WordLengthMode
  /** Seconds after drawing starts before a length-reveal vote may open. */
  readonly hintUnlockSeconds: number
  /** Points subtracted from a solve after the team revealed the length. */
  readonly hintCost: number
  readonly difficultyMix: DifficultyMix
  /** Enabled curated word packs (ids from @drawing-games/word-bank). */
  readonly packIds: readonly string[]
  /** Host-supplied words, already trimmed and de-duplicated. Host-only. */
  readonly customWords: readonly string[]
  readonly customWordsMode: CustomWordsMode
  /** Show guessers the pack/category name of their team's word. */
  readonly categoryHint: boolean
  readonly showdown: boolean
  readonly showdownSeconds: number
}

export const ROOM_SETTINGS_LIMITS = Object.freeze({
  rounds: Object.freeze({ min: 2, max: 16, step: 2 }),
  // 15 s and 30 s are quick rounds (and handy for testing round flow).
  drawingSeconds: Object.freeze([15, 30, 45, 60, 75, 90, 120] as const),
  wordDraftSeconds: Object.freeze({ min: 10, max: 30 }),
  roundResultsSeconds: Object.freeze({ min: 4, max: 20 }),
  wordChoiceCount: Object.freeze({ min: 2, max: 5 }),
  replacementsPerDrawer: Object.freeze({ min: 0, max: 5 }),
  hintUnlockSeconds: Object.freeze({ min: 0, max: 90 }),
  hintCost: Object.freeze({ min: 0, max: 500 }),
  showdownSeconds: Object.freeze([60, 90, 120, 180] as const),
  customWords: Object.freeze({
    maxCount: 300,
    minLength: 2,
    maxLength: 32,
  }),
  packIds: Object.freeze({ maxCount: 32 }),
})

export const MIN_MEMBERS_PER_TEAM = 2
export const MAX_MEMBERS_PER_TEAM = 8
export const MAX_ROOM_MEMBERS = 16

/**
 * Pack ids enabled for a new room. Must stay in sync with the
 * `defaultEnabled` flags in `@drawing-games/word-bank` pack metadata; a test
 * in game-core asserts the two agree.
 */
export const DEFAULT_ROOM_PACK_IDS: readonly string[] = Object.freeze([
  'everyday',
  'animals',
  'food',
  'nature',
  'places',
  'jobs',
  'sports',
  'fantasy',
  'vehicles',
  'space-science',
  'biology',
  'chemistry',
  'physics',
  'earth-science',
  'technology',
  'body-health',
  'silly',
  'mishaps',
  'law',
  'history',
  'money',
])

export const DEFAULT_ROOM_SETTINGS: RoomSettings = Object.freeze({
  rounds: 6,
  drawingSeconds: 90,
  wordDraftSeconds: 15,
  roundResultsSeconds: 8,
  wordChoiceCount: 3,
  replacementsPerDrawer: 1,
  // One word for both teams, picked by the team that is behind (ADR 0009).
  sharedWord: true,
  sharedWordPicker: 'trailing',
  // Opponents see swaps, not cards: with the cards, a seat on the other team
  // plus the guessers' own clues would point at the exact word.
  opponentDraftVisibility: 'actions-only',
  wordLengthMode: 'hidden-vote',
  hintUnlockSeconds: 30,
  hintCost: 100,
  difficultyMix: 'balanced',
  packIds: DEFAULT_ROOM_PACK_IDS,
  customWords: Object.freeze([]) as readonly string[],
  customWordsMode: 'mix',
  categoryHint: true,
  showdown: true,
  showdownSeconds: 120,
})

export const TEAM_NAMES = Object.freeze({ A: 'Team 1', B: 'Team 2' } as const)

/** Whether both teams draw one shared word (absent in older saved rooms). */
export function sharedWordOn(settings: RoomSettings): boolean {
  return settings.sharedWord === true
}

/**
 * Whether opponents may see a drawer's draft cards. Never with a shared
 * word: the other team's word is the same one, so the cards plus their own
 * clues would name it.
 */
export function opponentCardsVisible(settings: RoomSettings): boolean {
  return (
    settings.opponentDraftVisibility === 'options-and-actions' &&
    !sharedWordOn(settings)
  )
}

/**
 * Whether guessers get clues about their own word that tell draft cards
 * apart: its difficulty (bonus), category, and letter blanks. They are off
 * while opponents see the draft cards (`options-and-actions` with each team
 * picking its own word), because anyone on the other team could then match
 * a clue to one of the cards they saw and hand over the exact answer.
 * Drawers always see their own word.
 */
export function ownWordCluesAllowed(settings: RoomSettings): boolean {
  return !opponentCardsVisible(settings)
}

/** The word-length mode in effect (`hidden` while cards are shown). */
export function effectiveWordLengthMode(
  settings: RoomSettings,
): WordLengthMode {
  return ownWordCluesAllowed(settings) ? settings.wordLengthMode : 'hidden'
}

/** Whether guessers see their word's category right now. */
export function effectiveCategoryHint(settings: RoomSettings): boolean {
  return settings.categoryHint && ownWordCluesAllowed(settings)
}

/** The length-reveal vote leaves at least this much of the round to use. */
const HINT_VOTE_MIN_REMAINING_SECONDS = 15

/**
 * Seconds into drawing when the length-reveal vote opens. The host's
 * `hintUnlockSeconds`, but never later than 15 s before the end, or halfway
 * through rounds of 30 s or less, so a short round still gets a vote. With
 * the default 30 s, rounds of 45 s and longer are unchanged; a 15 s round
 * opens the vote at 7 s and a 30 s round at 15 s.
 */
export function effectiveHintUnlockSeconds(settings: RoomSettings): number {
  const latest = Math.max(
    settings.drawingSeconds - HINT_VOTE_MIN_REMAINING_SECONDS,
    Math.floor(settings.drawingSeconds / 2),
  )
  return Math.max(0, Math.min(settings.hintUnlockSeconds, latest))
}
