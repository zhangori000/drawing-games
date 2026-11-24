import type { SurrenderSettings } from './settings'
import type { GamePhaseName, TeamId, TeamScores } from './types'
import { otherTeam } from './types'

export const SURRENDER_PHASES = [
  'word-draft',
  'drawing',
  'round-results',
  'showdown',
] as const satisfies readonly GamePhaseName[]

export type SurrenderIneligibilityReason =
  | 'disabled'
  | 'phase-not-active'
  | 'too-early'
  | 'not-trailing'
  | 'deficit-too-small'

export type SurrenderEligibility =
  | { readonly eligible: true; readonly deficit: number }
  | {
      readonly eligible: false
      readonly deficit: number
      readonly reason: SurrenderIneligibilityReason
    }

export interface SurrenderEligibilityInput {
  readonly team: TeamId
  readonly scores: TeamScores
  readonly completedRounds: number
  readonly phase: GamePhaseName
  readonly settings: SurrenderSettings
}

export function getSurrenderEligibility(
  input: SurrenderEligibilityInput,
): SurrenderEligibility {
  const deficit = Math.max(
    0,
    normalizeScore(input.scores[otherTeam(input.team)]) -
      normalizeScore(input.scores[input.team]),
  )

  if (!input.settings.enabled) {
    return { eligible: false, deficit, reason: 'disabled' }
  }

  if (!(SURRENDER_PHASES as readonly GamePhaseName[]).includes(input.phase)) {
    return { eligible: false, deficit, reason: 'phase-not-active' }
  }

  if (input.completedRounds < input.settings.minimumCompletedRounds) {
    return { eligible: false, deficit, reason: 'too-early' }
  }

  if (input.settings.minimumPointDeficit > 0 && deficit === 0) {
    return { eligible: false, deficit, reason: 'not-trailing' }
  }

  if (deficit < input.settings.minimumPointDeficit) {
    return { eligible: false, deficit, reason: 'deficit-too-small' }
  }

  return { eligible: true, deficit }
}

function normalizeScore(score: number): number {
  return Number.isFinite(score) ? Math.max(0, score) : 0
}
