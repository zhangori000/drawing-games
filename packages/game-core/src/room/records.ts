import type { TeamId, WordDifficulty } from '../types'

export const WORD_HISTORY_ROLES = [
  'drew',
  'guessed',
  'missed',
  'offered',
  'seen-report',
  'unknown-report',
] as const

export type WordHistoryRole = (typeof WORD_HISTORY_ROLES)[number]

export interface WordHistoryEvent {
  readonly wordId: string
  readonly term: string
  readonly packId: string
  readonly difficulty: WordDifficulty
  readonly role: WordHistoryRole
  readonly solved: boolean | null
  readonly solveMs: number | null
  readonly points: number | null
  readonly atMs: number
  readonly roomCode: string
  readonly showdown?: true
}

export interface MemberMatchStats {
  readonly roundsDrawn: number
  readonly drawingsSolved: number
  readonly drawerSolveMsTotal: number
  readonly guessesSubmitted: number
  readonly correctGuesses: number
  readonly closeGuesses: number
  readonly timeToCorrectMsTotal: number
  readonly fastestCorrectMs: number | null
  readonly hardWordsSolved: number
  readonly pointsWon: number
  readonly showdownCardsDrawn: number
  readonly showdownCardsGuessed: number
}

export const EMPTY_MEMBER_MATCH_STATS: MemberMatchStats = Object.freeze({
  roundsDrawn: 0,
  drawingsSolved: 0,
  drawerSolveMsTotal: 0,
  guessesSubmitted: 0,
  correctGuesses: 0,
  closeGuesses: 0,
  timeToCorrectMsTotal: 0,
  fastestCorrectMs: null,
  hardWordsSolved: 0,
  pointsWon: 0,
  showdownCardsDrawn: 0,
  showdownCardsGuessed: 0,
})

export function addMemberMatchStats(
  left: MemberMatchStats,
  right: MemberMatchStats,
): MemberMatchStats {
  const fastest =
    left.fastestCorrectMs === null
      ? right.fastestCorrectMs
      : right.fastestCorrectMs === null
        ? left.fastestCorrectMs
        : Math.min(left.fastestCorrectMs, right.fastestCorrectMs)
  return {
    roundsDrawn: left.roundsDrawn + right.roundsDrawn,
    drawingsSolved: left.drawingsSolved + right.drawingsSolved,
    drawerSolveMsTotal: left.drawerSolveMsTotal + right.drawerSolveMsTotal,
    guessesSubmitted: left.guessesSubmitted + right.guessesSubmitted,
    correctGuesses: left.correctGuesses + right.correctGuesses,
    closeGuesses: left.closeGuesses + right.closeGuesses,
    timeToCorrectMsTotal:
      left.timeToCorrectMsTotal + right.timeToCorrectMsTotal,
    fastestCorrectMs: fastest,
    hardWordsSolved: left.hardWordsSolved + right.hardWordsSolved,
    pointsWon: left.pointsWon + right.pointsWon,
    showdownCardsDrawn: left.showdownCardsDrawn + right.showdownCardsDrawn,
    showdownCardsGuessed:
      left.showdownCardsGuessed + right.showdownCardsGuessed,
  }
}

export function hasMatchActivity(stats: MemberMatchStats): boolean {
  return (
    stats.roundsDrawn > 0 ||
    stats.guessesSubmitted > 0 ||
    stats.closeGuesses > 0 ||
    stats.pointsWon > 0 ||
    stats.showdownCardsDrawn > 0 ||
    stats.showdownCardsGuessed > 0
  )
}

export type MatchResult = 'win' | 'loss' | 'tie'

export interface MatchSummaryRecord {
  readonly roomCode: string
  readonly matchNumber: number
  readonly endedAtMs: number
  readonly team: TeamId
  readonly result: MatchResult
  readonly teamScore: number
  readonly opponentScore: number
  readonly endedReason: 'completed' | 'surrender'
  readonly withBots: boolean
  readonly roundsPlayed: number
  readonly stats: MemberMatchStats
}

export interface AccountStats {
  readonly matchesPlayed: number
  readonly wins: number
  readonly losses: number
  readonly ties: number
  readonly roundsDrawn: number
  readonly drawingsSolved: number
  readonly drawerSolveMsTotal: number
  readonly guessesSubmitted: number
  readonly correctGuesses: number
  readonly closeGuesses: number
  readonly timeToCorrectMsTotal: number
  readonly fastestCorrectMs: number | null
  readonly hardWordsSolved: number
  readonly pointsWon: number
  readonly showdownCardsDrawn: number
  readonly showdownCardsGuessed: number
  readonly distinctWordsDrawn: number
}

export const EMPTY_ACCOUNT_STATS: AccountStats = Object.freeze({
  matchesPlayed: 0,
  wins: 0,
  losses: 0,
  ties: 0,
  roundsDrawn: 0,
  drawingsSolved: 0,
  drawerSolveMsTotal: 0,
  guessesSubmitted: 0,
  correctGuesses: 0,
  closeGuesses: 0,
  timeToCorrectMsTotal: 0,
  fastestCorrectMs: null,
  hardWordsSolved: 0,
  pointsWon: 0,
  showdownCardsDrawn: 0,
  showdownCardsGuessed: 0,
  distinctWordsDrawn: 0,
})

export interface PlayerWordMemory {
  readonly avoid: readonly string[]
  readonly soft: readonly string[]
}

export const EMPTY_WORD_MEMORY: PlayerWordMemory = Object.freeze({
  avoid: Object.freeze([]) as readonly string[],
  soft: Object.freeze([]) as readonly string[],
})

export const WORD_MEMORY_LIMITS = Object.freeze({ avoid: 600, soft: 600 })

export interface AccountProfileView {
  readonly accountId: string
  readonly username: string
  readonly displayName: string
  readonly createdAtMs: number
  readonly stats: AccountStats
  readonly recentWords: readonly WordHistoryEvent[]
  readonly recentMatches: readonly MatchSummaryRecord[]
  readonly avoidedWordCount: number
}
