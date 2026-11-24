export type OpponentDraftVisibility =
  'options-and-actions' | 'actions-only' | 'hidden'

export interface SurrenderSettings {
  readonly enabled: boolean
  readonly minimumCompletedRounds: number
  readonly minimumPointDeficit: number
}
