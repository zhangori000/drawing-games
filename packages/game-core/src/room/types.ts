import type { DrawingAction } from '@drawing-games/drawing-model'

import type { GuessScoreBreakdown } from '../scoring'
import type {
  TeamId,
  TeamScores,
  WinStreak,
  WordDifficulty,
  WordReplacementReason,
} from '../types'
import type {
  MatchSummaryRecord,
  MemberMatchStats,
  PlayerWordMemory,
  WordHistoryEvent,
} from './records'
import type { RoomSettings, WordLengthMode } from './settings'

export const ROOM_STATE_VERSION = 1 as const

export type RoomPhase =
  | 'lobby'
  | 'mode-pick'
  | 'word-draft'
  | 'drawing'
  | 'round-results'
  | 'showdown'
  | 'stats'

export type RoundMode = 'normal' | 'frenzy'

export interface FrenzyBoard {
  readonly slot: number
  readonly wordIndex: number | null
  readonly canvasId: string | null
  readonly dealtAtMs: number
  readonly strokeCount?: number
}

export type FrenzyOutcome = 'solved' | 'skipped' | 'open'

export interface FrenzyResult {
  readonly slot: number
  readonly wordIndex: number
  readonly canvasId: string
  readonly outcome: FrenzyOutcome
  readonly drawerId: string
  readonly guesserId: string | null
  readonly atMs: number
}

export interface FrenzyTeamState {
  readonly boards: readonly FrenzyBoard[]
  readonly pointer: number
  readonly skipsUsed: number
  readonly results: readonly FrenzyResult[]
}

export interface ModePickState {
  readonly roundNumber: number
  readonly modes: readonly RoundMode[]
  readonly picked: RoundMode
  readonly startedAtMs: number
  /** Mode of each hole, clockwise from the top, shuffled every pick. Absent in rooms stored before holes were drawn. */
  readonly holes?: readonly RoundMode[]
  /** Index into holes of the hole the mouse runs into; its mode is picked. */
  readonly hole?: number
  /** Two other holes the mouse sniffs first, in order. */
  readonly detours?: readonly number[]
}

export type MemberKind = 'human' | 'bot'

export interface RoomMember {
  readonly id: string
  readonly kind: MemberKind
  readonly displayName: string
  readonly team: TeamId
  readonly joinedAtMs: number
  readonly connected: boolean
  readonly lastSeenAtMs: number
  readonly ready: boolean
  readonly accountId: string | null
  readonly memory: PlayerWordMemory
  readonly left?: boolean
}

export interface DraftOption {
  readonly wordId: string
  readonly term: string
  readonly difficulty: WordDifficulty
  readonly packId: string
  readonly packName: string
  readonly definition: string | null
  readonly aliases: readonly string[]
  readonly unrated?: boolean
}

export interface DraftReplacement {
  readonly reason: WordReplacementReason
  readonly actorId: string
  readonly replacedWordId: string
  readonly replacementWordId: string
  readonly atMs: number
}

export type GuessVerdict = 'correct' | 'close' | 'partial' | 'wrong'

export interface GuessRecord {
  readonly id: string
  readonly memberId: string
  readonly text: string
  readonly verdict: GuessVerdict
  readonly atMs: number
}

export interface TeamSolution {
  readonly guesserId: string
  readonly atMs: number
  readonly points: number
  readonly breakdown: GuessScoreBreakdown
}

export interface HintState {
  readonly revealed: boolean
  readonly revealedAtMs: number | null
  readonly votes: Readonly<Record<string, boolean>>
}

export interface TeamRoundState {
  readonly team: TeamId
  readonly drawerId: string
  readonly options: readonly DraftOption[]
  readonly replacements: readonly DraftReplacement[]
  readonly chosenWordId: string | null
  readonly chosenBy: 'drawer' | 'auto' | 'shared' | null
  readonly highlightedWordId?: string | null
  readonly canvasId: string
  readonly strokeCount: number
  readonly inkLength?: number
  readonly inkTail?: InkTail
  readonly firstStrokeAtMs: number | null
  readonly guesses: readonly GuessRecord[]
  readonly solution: TeamSolution | null
  readonly hint: HintState
  readonly formerDrawerIds?: readonly string[]
  readonly lateJoinerIds?: readonly string[]
  readonly frenzy?: FrenzyTeamState
}

export interface InkTail {
  readonly strokeId: string
  readonly x: number
  readonly y: number
  readonly pointCount?: number
}

export interface RoundState {
  readonly number: number
  readonly startedAtMs: number
  readonly draftDeadlineAtMs: number
  readonly drawingStartedAtMs: number | null
  readonly drawingDeadlineAtMs: number | null
  readonly endedAtMs: number | null
  readonly teams: Readonly<Record<TeamId, TeamRoundState>>
  readonly wordPicker?: TeamId
  readonly scoresBeforeRound: TeamScores
  readonly streakBeforeRound: WinStreak | null
  readonly winner: TeamId | null
  readonly shutdownBonus: number
  readonly absentIds?: readonly string[]
  readonly mode?: RoundMode
  readonly frenzyWords?: readonly DraftOption[]
}

export interface ShowdownTeamState {
  readonly team: TeamId
  readonly cards: readonly DraftOption[]
  readonly cardIndex: number
  readonly drawerId: string | null
  readonly relayTurn: number
  readonly canvasId: string
  readonly cardStartedAtMs: number
  readonly strokeCount: number
  readonly inkLength?: number
  readonly inkTail?: InkTail
  readonly firstStrokeAtMs: number | null
  readonly guesses: readonly GuessRecord[]
  readonly formerDrawerIds?: readonly string[]
  readonly lateJoinerIds?: readonly string[]
  readonly finishedAtMs: number | null
  readonly results?: readonly ShowdownCardResult[]
}

export interface ShowdownCardResult {
  readonly cardIndex: number
  readonly drawerId: string
  readonly guesserId: string | null
  readonly drawerAbsent?: boolean
  readonly solveMs: number | null
  readonly atMs: number
}

export interface ShowdownState {
  readonly startedAtMs: number
  readonly deadlineAtMs: number
  readonly teams: Readonly<Record<TeamId, ShowdownTeamState>>
  readonly firstClearTeam: TeamId | null
  readonly endedAtMs: number | null
}

export interface SurrenderVoteState {
  readonly team: TeamId
  readonly roundNumber: number
  readonly votes: Readonly<Record<string, boolean>>
  readonly windowEndsAtMs?: number
}

export interface MatchState {
  readonly number: number
  readonly startedAtMs: number
  readonly startingMemberIds?: readonly string[]
  readonly scores: TeamScores
  readonly completedRounds: number
  readonly winStreak: WinStreak | null
  readonly drawerTurns: Readonly<Record<TeamId, number>>
  readonly round: RoundState | null
  readonly modePick?: ModePickState | null
  readonly history: readonly RoundState[]
  readonly showdown: ShowdownState | null
  readonly showdownPoints: TeamScores
  readonly surrender: SurrenderVoteState | null
  readonly surrenderVotes?: Readonly<
    Partial<Record<TeamId, SurrenderVoteState>>
  >
  readonly largestLead: TeamScores
  readonly endedAtMs: number | null
  readonly endedReason: 'completed' | 'surrender' | null
  readonly abandoned?: boolean
  readonly winner: TeamId | null
  readonly stats: Readonly<Record<string, MemberMatchStats>>
  readonly withBots: boolean
  readonly guessLimits?: Readonly<Record<string, GuessLimit>>
  readonly creditedMemberIds?: readonly string[]
  readonly summaryAccountIds?: Readonly<Record<string, string>>
}

export interface GuessLimit {
  readonly scope: string
  readonly count: number
  readonly lastAtMs: number
}

export interface RoomWordMemory {
  readonly usedWordIds: readonly string[]
  readonly offeredAt: Readonly<Record<string, number>>
  readonly recentPackIds: readonly string[]
  readonly draftCounter: number
}

export interface BotScheduleItem {
  readonly atMs: number
  readonly botId: string
  readonly action:
    | { readonly type: 'draft.pick' }
    | { readonly type: 'draft.highlight' }
    | { readonly type: 'draw.next-stroke'; readonly canvasId: string }
    | {
        readonly type: 'draw.outline'
        readonly canvasId: string
        readonly index: number
      }
    | {
        readonly type: 'draw.letter'
        readonly canvasId: string
        readonly slot: number
        readonly step?: number
      }
    | {
        readonly type: 'guess'
        readonly canvasId: string
        readonly text: string
        readonly correct: boolean
      }
}

export interface BotRuntimeState {
  readonly schedule: readonly BotScheduleItem[]
  readonly strokesDrawn: Readonly<Record<string, number>>
}

export interface RoomState {
  readonly version: typeof ROOM_STATE_VERSION
  readonly roomCode: string
  readonly createdAtMs: number
  readonly seq: number
  readonly rngState: number
  readonly phase: RoomPhase
  readonly phaseStartedAtMs: number
  readonly phaseDeadlineAtMs: number | null
  readonly hostId: string | null
  readonly settings: RoomSettings
  readonly customWordsOwnerId?: string
  /** Names the players chose for their teams; a missing team uses the default. */
  readonly teamNames?: Readonly<Partial<Record<TeamId, string>>>
  readonly members: readonly RoomMember[]
  readonly nextBotNumber: number
  readonly match: MatchState | null
  readonly wordMemory: RoomWordMemory
  readonly bots: BotRuntimeState
  readonly lastActivityAtMs: number
  readonly changedAtMs?: number
}

export type RoomCommand =
  | {
      readonly type: 'member.join'
      readonly memberId: string
      readonly displayName: string
      readonly accountId: string | null
      readonly memory: PlayerWordMemory
      readonly preferredTeam?: TeamId
    }
  | {
      readonly type: 'member.presence'
      readonly memberId: string
      readonly connected: boolean
    }
  | { readonly type: 'member.leave'; readonly memberId: string }
  | {
      readonly type: 'member.link-account'
      readonly memberId: string
      readonly accountId: string | null
      readonly memory: PlayerWordMemory
    }
  | {
      readonly type: 'member.rename'
      readonly memberId: string
      readonly displayName: string
    }
  | {
      readonly type: 'lobby.set-team'
      readonly actorId: string
      readonly memberId: string
      readonly team: TeamId
    }
  | { readonly type: 'lobby.shuffle-teams'; readonly actorId: string }
  | {
      readonly type: 'lobby.set-ready'
      readonly actorId: string
      readonly ready: boolean
    }
  | {
      readonly type: 'lobby.update-settings'
      readonly actorId: string
      readonly patch: Partial<RoomSettings>
    }
  | {
      readonly type: 'lobby.add-bot'
      readonly actorId: string
      readonly team: TeamId
    }
  | {
      readonly type: 'lobby.remove-member'
      readonly actorId: string
      readonly memberId: string
    }
  | {
      readonly type: 'lobby.set-team-name'
      readonly actorId: string
      readonly team: TeamId
      readonly name: string
    }
  | {
      readonly type: 'lobby.set-host'
      readonly actorId: string
      readonly memberId: string
    }
  | { readonly type: 'match.start'; readonly actorId: string }
  | {
      readonly type: 'draft.select'
      readonly actorId: string
      readonly wordId: string
    }
  | {
      readonly type: 'draft.replace'
      readonly actorId: string
      readonly wordId: string
      readonly reason: WordReplacementReason
    }
  | {
      readonly type: 'draft.highlight'
      readonly actorId: string
      readonly wordId: string | null
    }
  | {
      readonly type: 'drawing.ops'
      readonly actorId: string
      readonly canvasId?: string
      readonly ops: readonly DrawingAction[]
    }
  | {
      readonly type: 'guess.submit'
      readonly actorId: string
      readonly text: string
    }
  | {
      readonly type: 'hint.vote'
      readonly actorId: string
      readonly approve: boolean
    }
  | {
      readonly type: 'frenzy.skip'
      readonly actorId: string
      readonly canvasId: string
    }
  | {
      readonly type: 'surrender.vote'
      readonly actorId: string
      readonly approve: boolean
    }
  | { readonly type: 'round.continue'; readonly actorId: string }
  | {
      readonly type: 'dev.skip-phase'
      readonly actorId: string
      readonly outcome?: 'win' | 'lose'
    }
  | {
      readonly type: 'match.rematch'
      readonly actorId: string
      readonly mode: 'same-settings' | 'change-settings'
    }

export type RoomEffect =
  | {
      readonly type: 'canvas.reset'
      readonly canvasId: string
      readonly team: TeamId
    }
  | {
      readonly type: 'canvas.ops'
      readonly canvasId: string
      readonly team: TeamId
      readonly ops: readonly DrawingAction[]
      readonly origin: 'member' | 'bot'
      readonly actorId: string
    }
  | {
      readonly type: 'guess.feedback'
      readonly memberId: string
      readonly text: string
      readonly verdict: GuessVerdict
    }
  | {
      readonly type: 'account.words'
      readonly accountId: string
      readonly events: readonly WordHistoryEvent[]
    }
  | {
      readonly type: 'account.match'
      readonly accountId: string
      readonly summary: MatchSummaryRecord
    }

export type RoomErrorCode =
  'NOT_ALLOWED' | 'BAD_COMMAND' | 'ROOM_FULL' | 'STALE_CLIENT'

export interface RoomError {
  readonly code: RoomErrorCode
  readonly message: string
}

export type RoomCommandResult =
  | {
      readonly ok: true
      readonly state: RoomState
      readonly effects: readonly RoomEffect[]
    }
  | {
      readonly ok: false
      readonly state: RoomState
      readonly effects: readonly RoomEffect[]
      readonly error: RoomError
    }

export interface RoomAdvanceResult {
  readonly state: RoomState
  readonly effects: readonly RoomEffect[]
}

export interface CanvasAccess {
  readonly full: readonly string[]
  readonly preview: readonly string[]
}

export interface CanvasPreview {
  readonly cols: number
  readonly rows: number
  readonly cells: readonly (string | null)[]
}

export interface RoomView {
  readonly roomCode: string
  readonly seq: number
  readonly phase: RoomPhase
  readonly phaseStartedAtMs: number
  readonly phaseDeadlineAtMs: number | null
  readonly hostId: string | null
  readonly me: MeView | null
  readonly settings: RoomSettingsView
  readonly members: readonly MemberView[]
  readonly teams: Readonly<Record<TeamId, TeamView>>
  readonly lobby: LobbyView | null
  readonly match: MatchSummaryView | null
  readonly round: RoundView | null
  readonly results: RoundResultsView | null
  readonly showdown: ShowdownView | null
  readonly final: FinalView | null
  readonly surrender: SurrenderView | null
  readonly modePick?: ModePickView | null
}

export interface ModePickView {
  readonly roundNumber: number
  readonly modes: readonly RoundMode[]
  readonly picked: RoundMode
  readonly startedAtMs: number
  readonly durationMs: number
  /** Mode of each hole, clockwise from the top. */
  readonly holes: readonly RoundMode[]
  /** Index into holes of the hole the mouse runs into. */
  readonly hole: number
  /** Two other holes the mouse sniffs first, in order. */
  readonly detours: readonly number[]
}

export interface RoomSettingsView extends RoomSettings {
  readonly customWordCount: number
}

export interface MeView {
  readonly memberId: string
  readonly team: TeamId
  readonly isHost: boolean
  readonly role: 'drawer' | 'guesser' | 'idle'
  readonly accountId: string | null
  readonly matchCredit: MatchCreditView | null
}

export interface MatchCreditView {
  readonly played: boolean
  readonly savedTo: string | null
}

export interface MemberView {
  readonly id: string
  readonly displayName: string
  readonly team: TeamId
  readonly kind: MemberKind
  readonly connected: boolean
  readonly ready: boolean
  readonly isHost: boolean
  readonly isDrawer: boolean
  readonly hasAccount: boolean
}

export interface TeamView {
  readonly id: TeamId
  readonly name: string
  readonly score: number
  readonly roundsWon: number
  readonly memberIds: readonly string[]
  readonly drawerId: string | null
}

export interface LobbyView {
  readonly canStart: boolean
  readonly blockers: readonly string[]
  readonly poolSize: number
  readonly freshWordCount: number
  readonly unusedWordCount: number
  readonly repeatsFromRound: number | null
  readonly difficultyShortfall: {
    readonly difficulty: WordDifficulty
    readonly fromRound: number
  } | null
  readonly minPerTeam: number
  readonly maxPerTeam: number
}

export interface MatchSummaryView {
  readonly number: number
  readonly roundNumber: number
  readonly totalRounds: number
  readonly completedRounds: number
  readonly scores: TeamScores
  readonly winStreak: WinStreak | null
}

export interface DraftOptionView {
  readonly wordId: string
  readonly term: string
  readonly difficulty: WordDifficulty
  readonly packId: string
  readonly packName: string
  readonly definition: string | null
  readonly unrated: boolean
  readonly scoreMultiplier: number
  readonly drawnBefore: boolean
}

export interface GuessView {
  readonly id: string
  readonly memberId: string
  readonly memberName: string
  readonly text: string | null
  readonly verdict: GuessVerdict
  readonly atMs: number
  readonly mine: boolean
}

export interface HintView {
  readonly mode: WordLengthMode
  readonly revealed: boolean
  readonly unlocksAtMs: number | null
  readonly canVote: boolean
  readonly myVote: boolean | null
  readonly votesFor: number
  readonly votesNeeded: number
  readonly cost: number
}

export interface MyTeamRoundView {
  readonly team: TeamId
  readonly drawerId: string
  readonly drawerName: string
  readonly amDrawer: boolean
  readonly options: readonly DraftOptionView[] | null
  readonly highlightedWordId: string | null
  readonly replacementsLeft: number | null
  readonly chosen: boolean
  readonly word: {
    readonly wordId: string
    readonly term: string
    readonly difficulty: WordDifficulty
    readonly definition: string | null
    readonly unrated: boolean
    readonly packName: string
    readonly autoPicked: boolean
  } | null
  readonly difficulty: WordDifficulty | null
  readonly category: string | null
  readonly pattern: string | null
  readonly letterCount: number | null
  readonly canvasId: string
  readonly guesses: readonly GuessView[]
  readonly solved: boolean
  readonly solution: {
    readonly guesserId: string
    readonly guesserName: string
    readonly points: number
    readonly atMs: number
    readonly breakdown: GuessScoreBreakdown
  } | null
  readonly hint: HintView
  readonly canGuess: boolean
  readonly sittingOut: SitOutReason | null
  readonly canDraw: boolean
  readonly frenzy?: MyFrenzyView | null
}

export interface FrenzyBoardView {
  readonly slot: number
  readonly canvasId: string | null
  readonly term: string | null
  readonly dealtAtMs: number
}

export interface FrenzySolveView {
  readonly slot: number
  readonly canvasId: string
  readonly outcome: 'solved' | 'skipped'
  readonly guesserId: string | null
  readonly guesserName: string | null
  readonly term: string | null
  readonly atMs: number
}

export interface MyFrenzyView {
  readonly boards: readonly FrenzyBoardView[]
  readonly solves: readonly FrenzySolveView[]
  readonly solvedCount: number
  readonly skipsLeft: number
  readonly canSkip: boolean
  readonly cleared: boolean
}

export interface OpponentFrenzyView {
  readonly solvedCount: number
  readonly cleared: boolean
}

export type SitOutReason = 'former-drawer' | 'joined-mid-turn'

export interface OpponentRoundView {
  readonly team: TeamId
  readonly drawerId: string
  readonly drawerName: string
  readonly options:
    | readonly {
        readonly term: string
        readonly difficulty: WordDifficulty
        readonly unrated: boolean
        readonly highlighted: boolean
      }[]
    | null
  readonly actions: readonly { readonly reason: WordReplacementReason }[] | null
  readonly chosen: boolean
  readonly solved: boolean
  readonly guessCount: number
  readonly canvasId: string
  readonly canvasAccess: 'full' | 'preview' | 'none'
  readonly frenzy?: OpponentFrenzyView | null
}

export interface RoundView {
  readonly number: number
  readonly draftDeadlineAtMs: number
  readonly drawingStartedAtMs: number | null
  readonly drawingDeadlineAtMs: number | null
  readonly wordPicker: TeamId | null
  readonly mine: MyTeamRoundView | null
  readonly opponent: OpponentRoundView | null
  readonly mode?: RoundMode
}

export interface FrenzyResultWordView {
  readonly term: string
  readonly outcome: FrenzyOutcome
  readonly solverName: string | null
  readonly canvasId: string
}

export interface FrenzyPairView {
  readonly term: string
  readonly canvasIds: Readonly<Record<TeamId, string>>
}

export interface RoundResultTeamView {
  readonly team: TeamId
  readonly drawerId: string
  readonly drawerName: string
  readonly wordId: string
  readonly term: string
  readonly definition?: string | null
  readonly difficulty: WordDifficulty
  readonly unrated: boolean
  readonly packName: string
  readonly solved: boolean
  readonly solverId: string | null
  readonly solverName: string | null
  readonly solveSeconds: number | null
  readonly points: number
  readonly breakdown: GuessScoreBreakdown | null
  readonly hintUsed: boolean
  readonly canvasId: string
  readonly frenzy?: {
    readonly solvedCount: number
    readonly words: readonly FrenzyResultWordView[]
  } | null
}

export interface RoundResultsView {
  readonly roundNumber: number
  readonly teams: Readonly<Record<TeamId, RoundResultTeamView>>
  readonly winner: TeamId | null
  readonly shutdownBonus: number
  readonly scores: TeamScores
  readonly nextPhase: 'word-draft' | 'showdown' | 'stats'
  readonly nextIsModePick?: boolean
  readonly mode?: RoundMode
  readonly frenzyPairs?: readonly FrenzyPairView[]
  readonly canContinue: boolean
  readonly continueHeldBy: TeamId | null
}

export interface ShowdownMineView {
  readonly team: TeamId
  readonly cardIndex: number
  readonly cardCount: number
  readonly cleared: number
  readonly drawerId: string | null
  readonly drawerName: string | null
  readonly amDrawer: boolean
  readonly word: {
    readonly term: string
    readonly difficulty: WordDifficulty
    readonly unrated: boolean
  } | null
  readonly canvasId: string
  readonly guesses: readonly GuessView[]
  readonly finished: boolean
  readonly canGuess: boolean
  readonly sittingOut: SitOutReason | null
  readonly canDraw: boolean
}

export interface ShowdownOpponentView {
  readonly team: TeamId
  readonly cardCount: number
  readonly cleared: number
  readonly drawerName: string | null
  readonly canvasId: string
  readonly canvasAccess: 'full' | 'preview'
  readonly finished: boolean
}

export interface ShowdownView {
  readonly deadlineAtMs: number
  readonly mine: ShowdownMineView | null
  readonly opponent: ShowdownOpponentView | null
  readonly firstClearTeam: TeamId | null
  readonly pointsPerCard: number
  readonly finishBonus: number
}

export interface FinalRoundView {
  readonly number: number
  readonly winner: TeamId | null
  readonly teams: Readonly<
    Record<
      TeamId,
      {
        readonly wordId: string
        readonly term: string
        readonly difficulty: WordDifficulty
        readonly drawerName: string
        readonly solved: boolean
        readonly solverName: string | null
        readonly solveSeconds: number | null
        readonly points: number
        readonly canvasId: string
      }
    >
  >
}

export interface FinalView {
  readonly winner: TeamId | null
  readonly endedReason: 'completed' | 'surrender'
  readonly scores: TeamScores
  readonly roundsWon: TeamScores
  readonly largestLead: TeamScores
  readonly showdown: {
    readonly cleared: TeamScores
    readonly cardCounts: TeamScores
    readonly firstClearTeam: TeamId | null
    readonly points: TeamScores
  } | null
  readonly rounds: readonly FinalRoundView[]
  readonly members: readonly {
    readonly memberId: string
    readonly displayName: string
    readonly team: TeamId
    readonly kind: MemberKind
    readonly left: boolean
    readonly stats: MemberMatchStats
  }[]
  readonly canRematch: boolean
}

export interface SurrenderView {
  readonly team: TeamId
  readonly eligible: boolean
  readonly votesFor: number
  readonly votesNeeded: number
  readonly myVote: boolean | null
  readonly canVote: boolean
  readonly yesVoterIds: readonly string[]
  readonly open: boolean
}
