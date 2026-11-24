export type WordLengthVisibility = 'hidden' | 'shown'

export type WordLengthRevealPolicy = 'disabled' | 'team-majority'

export type OpponentDraftVisibility =
  'options-and-actions' | 'actions-only' | 'hidden'

export interface WordLengthSettings {
  readonly initialVisibility: WordLengthVisibility
  readonly revealPolicy: WordLengthRevealPolicy
  readonly hintCost: number
}

export interface SurrenderSettings {
  readonly enabled: boolean
  readonly minimumCompletedRounds: number
  readonly minimumPointDeficit: number
}

export interface GameSettings {
  readonly rounds: number
  readonly wordChoiceCount: number
  readonly wordDraftSeconds: number
  readonly drawingSeconds: number
  readonly roundResultsSeconds: number
  readonly showdownSeconds: number
  readonly seenRerollsPerDrawer: number
  readonly opponentDraftVisibility: OpponentDraftVisibility
  readonly wordLength: WordLengthSettings
  readonly surrender: SurrenderSettings
}

export const DEFAULT_GAME_SETTINGS: GameSettings = Object.freeze({
  rounds: 6,
  wordChoiceCount: 3,
  wordDraftSeconds: 15,
  drawingSeconds: 90,
  roundResultsSeconds: 8,
  showdownSeconds: 120,
  seenRerollsPerDrawer: 1,
  opponentDraftVisibility: 'actions-only',
  wordLength: Object.freeze({
    initialVisibility: 'hidden',
    revealPolicy: 'team-majority',
    hintCost: 100,
  }),
  surrender: Object.freeze({
    enabled: true,
    minimumCompletedRounds: 0,
    minimumPointDeficit: 0,
  }),
})
