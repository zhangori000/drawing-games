export const TEAM_IDS = ['A', 'B'] as const

export type TeamId = (typeof TEAM_IDS)[number]

export type TeamScores = Readonly<Record<TeamId, number>>

export const WORD_DIFFICULTIES = ['easy', 'medium', 'hard'] as const

export type WordDifficulty = (typeof WORD_DIFFICULTIES)[number]

export const WORD_REPLACEMENT_REASONS = [
  'seen-before',
  'unknown-definition',
] as const

export type WordReplacementReason = (typeof WORD_REPLACEMENT_REASONS)[number]

export interface WinStreak {
  readonly team: TeamId
  readonly wins: number
}

export const GAME_PHASES = [
  'lobby',
  'settings',
  'ready',
  'word-draft',
  'drawing',
  'round-results',
  'showdown',
  'stats',
  'rematch',
] as const

export type GamePhaseName = (typeof GAME_PHASES)[number]

export function otherTeam(team: TeamId): TeamId {
  return team === 'A' ? 'B' : 'A'
}
