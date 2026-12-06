import type { OpponentDraftVisibility } from '../settings'
import type { RoundMode } from './types'

export type DifficultyMix = 'balanced' | 'easy' | 'mixed' | 'hard'

export type WordLengthMode = 'hidden-vote' | 'shown' | 'hidden'

export type CustomWordsMode = 'mix' | 'only'

export type SharedWordPicker = 'trailing' | 'alternate' | 'leading'

export interface RoomSettings {
  readonly rounds: number
  readonly drawingSeconds: number
  readonly wordDraftSeconds: number
  readonly roundResultsSeconds: number
  readonly wordChoiceCount: number
  readonly replacementsPerDrawer: number
  readonly sharedWord: boolean
  readonly sharedWordPicker: SharedWordPicker
  readonly opponentDraftVisibility: OpponentDraftVisibility
  readonly wordLengthMode: WordLengthMode
  readonly hintUnlockSeconds: number
  readonly hintCost: number
  readonly difficultyMix: DifficultyMix
  readonly packIds: readonly string[]
  readonly customWords: readonly string[]
  readonly customWordsMode: CustomWordsMode
  readonly categoryHint: boolean
  readonly showdown: boolean
  readonly showdownSeconds: number
  readonly roundModes?: readonly RoundMode[]
  readonly frenzySeconds?: number
}

export const ROUND_MODES: readonly RoundMode[] = Object.freeze([
  'normal',
  'frenzy',
])

export const OFFERED_ROUND_MODES: readonly RoundMode[] = ROUND_MODES

export const MIX_OFFERED = true

export const DEFAULT_FRENZY_SECONDS = 60

export function roundModesOf(settings: RoomSettings): readonly RoundMode[] {
  const modes = settings.roundModes
  return modes === undefined || modes.length === 0 ? ['normal'] : modes
}

export function frenzySecondsOf(settings: RoomSettings): number {
  return settings.frenzySeconds ?? DEFAULT_FRENZY_SECONDS
}

export const ROOM_SETTINGS_LIMITS = Object.freeze({
  rounds: Object.freeze({ min: 2, max: 16, step: 2 }),
  drawingSeconds: Object.freeze([15, 30, 45, 60, 75, 90, 120] as const),
  wordDraftSeconds: Object.freeze({ min: 10, max: 30 }),
  roundResultsSeconds: Object.freeze({ min: 4, max: 20 }),
  wordChoiceCount: Object.freeze({ min: 2, max: 5 }),
  replacementsPerDrawer: Object.freeze({ min: 0, max: 5 }),
  hintUnlockSeconds: Object.freeze({ min: 0, max: 90 }),
  hintCost: Object.freeze({ min: 0, max: 500 }),
  showdownSeconds: Object.freeze([60, 90, 120, 180] as const),
  frenzySeconds: Object.freeze([15, 30, 45, 60, 75, 90, 120] as const),
  customWords: Object.freeze({
    maxCount: 300,
    minLength: 2,
    maxLength: 32,
  }),
  packIds: Object.freeze({ maxCount: 64 }),
})

export const MIN_MEMBERS_PER_TEAM = 2
export const MAX_MEMBERS_PER_TEAM = 8
export const MAX_ROOM_MEMBERS = 16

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
  sharedWord: true,
  sharedWordPicker: 'trailing',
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
  roundModes: Object.freeze(['normal', 'frenzy']) as readonly RoundMode[],
  frenzySeconds: DEFAULT_FRENZY_SECONDS,
})

export const TEAM_NAMES = Object.freeze({ A: 'Team 1', B: 'Team 2' } as const)

export function sharedWordOn(settings: RoomSettings): boolean {
  return settings.sharedWord === true
}

export function opponentCardsVisible(settings: RoomSettings): boolean {
  return (
    settings.opponentDraftVisibility === 'options-and-actions' &&
    !sharedWordOn(settings)
  )
}

export function ownWordCluesAllowed(settings: RoomSettings): boolean {
  return !opponentCardsVisible(settings)
}

export function effectiveWordLengthMode(
  settings: RoomSettings,
): WordLengthMode {
  return ownWordCluesAllowed(settings) ? settings.wordLengthMode : 'hidden'
}

export function effectiveCategoryHint(settings: RoomSettings): boolean {
  return settings.categoryHint && ownWordCluesAllowed(settings)
}

const HINT_VOTE_MIN_REMAINING_SECONDS = 15

export function effectiveHintUnlockSeconds(settings: RoomSettings): number {
  const latest = Math.max(
    settings.drawingSeconds - HINT_VOTE_MIN_REMAINING_SECONDS,
    Math.floor(settings.drawingSeconds / 2),
  )
  return Math.max(0, Math.min(settings.hintUnlockSeconds, latest))
}
