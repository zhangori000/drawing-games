import {
  countFreshWords,
  letterCount,
  wordPattern,
} from '@drawing-games/word-bank'

import {
  DIFFICULTY_MULTIPLIERS,
  SHOWDOWN_FIRST_CLEAR_BONUS,
  SHOWDOWN_POINTS_PER_CARD,
} from '../scoring'
import { SURRENDER_PHASES } from '../state-machine'
import {
  boardWord,
  FRENZY_FEED_ENTRIES,
  FRENZY_SKIPS_PER_ROUND,
  frenzyCleared,
  frenzyFeatureResult,
  frenzyPairs,
  frenzyPoints,
  frenzySolvedCount,
  isFrenzyRound,
  openBoards,
  playableRoundModes,
} from './frenzy'
import { legacyModePickHoles, MODE_PICK_MS } from './mode-pick'
import type { TeamId, TeamScores } from '../types'
import { otherTeam } from '../types'
import { matchCreditFor } from './account-effects'
import { lobbyBlockers } from './lobby'
import { teamName } from './team-names'
import {
  activeMembers,
  findActiveMember,
  findMember,
  memberName,
  teamRoster,
} from './members'
import { hasMatchActivity } from './records'
import {
  effectiveCategoryHint,
  effectiveHintUnlockSeconds,
  effectiveWordLengthMode,
  MAX_MEMBERS_PER_TEAM,
  MIN_MEMBERS_PER_TEAM,
  opponentCardsVisible,
  ownWordCluesAllowed,
} from './settings'
import { nextPhaseAfterResults } from './results'
import {
  chosenOption,
  countVotes,
  currentDrawerId,
  majorityNeeded,
  requireChosen,
  roundsWon,
  sitOutReason,
  twoThirdsNeeded,
} from './selectors'
import type {
  ModePickState,
  ModePickView,
  MyFrenzyView,
  DraftOption,
  DraftOptionView,
  FinalRoundView,
  FinalView,
  GuessRecord,
  GuessView,
  HintView,
  LobbyView,
  MatchState,
  MatchSummaryView,
  MemberView,
  MeView,
  MyTeamRoundView,
  OpponentRoundView,
  RoomMember,
  RoomSettingsView,
  RoomState,
  RoomView,
  RoundResultsView,
  RoundResultTeamView,
  RoundState,
  RoundView,
  ShowdownMineView,
  ShowdownOpponentView,
  ShowdownState,
  ShowdownView,
  SurrenderView,
  TeamRoundState,
  TeamView,
} from './types'
import {
  countCustomWords,
  drawnInRoom,
  firstRepeatRound,
  firstShortDifficulty,
  roomPool,
  roomUsedKeys,
  unusedWordCount,
} from './words'
import {
  continueHeldBy,
  currentSurrenderVotes,
  hintElectorate,
  surrenderElectorate,
  surrenderEligible,
  surrenderVoteInProgress,
} from './votes'

interface Viewer {
  readonly state: RoomState
  readonly member: RoomMember | null
  readonly now: number
}

const PLAY_PHASES = new Set(['word-draft', 'drawing', 'showdown'])

function seconds(ms: number): number {
  return Math.round(ms / 100) / 10
}

function guessViews(
  viewer: Viewer,
  guesses: readonly GuessRecord[],
  viewerIsDrawer: boolean,
): GuessView[] {
  return guesses.map((guess) => {
    const mine = viewer.member?.id === guess.memberId
    const nearMiss = guess.verdict === 'close' || guess.verdict === 'partial'
    return {
      id: guess.id,
      memberId: guess.memberId,
      memberName: memberName(viewer.state, guess.memberId),
      text: guess.verdict === 'correct' ? null : guess.text,
      verdict: nearMiss && !mine && !viewerIsDrawer ? 'wrong' : guess.verdict,
      atMs: guess.atMs,
      mine,
    }
  })
}

const NO_CUSTOM_WORDS: readonly string[] = Object.freeze([])

function suppliedTheCustomWords(
  state: RoomState,
  member: RoomMember | null,
): boolean {
  return member !== null && state.customWordsOwnerId === member.id
}

function settingsView(viewer: Viewer): RoomSettingsView {
  const { state, member } = viewer
  const settings = state.settings
  return {
    ...settings,
    customWords: suppliedTheCustomWords(state, member)
      ? settings.customWords
      : NO_CUSTOM_WORDS,
    customWordCount: countCustomWords(settings.customWords),
  }
}

function meView(viewer: Viewer): MeView | null {
  const { member, state } = viewer
  if (member === null) return null
  const drawing = currentDrawerId(state, member.team) === member.id
  return {
    memberId: member.id,
    team: member.team,
    isHost: state.hostId === member.id,
    role: drawing
      ? 'drawer'
      : PLAY_PHASES.has(state.phase)
        ? 'guesser'
        : 'idle',
    accountId: member.accountId,
    matchCredit: matchCreditFor(state, member),
  }
}

function memberViews(state: RoomState): MemberView[] {
  return activeMembers(state).map((member) => ({
    id: member.id,
    displayName: member.displayName,
    team: member.team,
    kind: member.kind,
    connected: member.connected,
    ready: member.ready,
    isHost: state.hostId === member.id,
    isDrawer: currentDrawerId(state, member.team) === member.id,
    hasAccount: member.accountId !== null,
  }))
}

function teamDrawerId(state: RoomState, team: TeamId): string | null {
  const match = state.match
  if (state.phase === 'round-results' && match?.round) {
    return match.round.teams[team].drawerId
  }
  return currentDrawerId(state, team)
}

function teamView(
  state: RoomState,
  match: MatchState | null,
  team: TeamId,
): TeamView {
  return {
    id: team,
    name: teamName(state, team),
    score: match?.scores[team] ?? 0,
    roundsWon: match === null ? 0 : roundsWon(match, team),
    memberIds: teamRoster(state, team).map((member) => member.id),
    drawerId: teamDrawerId(state, team),
  }
}

function lobbyView(state: RoomState): LobbyView {
  const pool = roomPool(state.settings)
  const remembered = new Set(state.wordMemory.usedWordIds)
  for (const member of activeMembers(state)) {
    for (const id of member.memory.avoid) remembered.add(id)
    for (const id of member.memory.soft) remembered.add(id)
  }
  const blockers = lobbyBlockers(state)
  const unused = unusedWordCount(pool, state.wordMemory.usedWordIds)
  return {
    canStart: blockers.length === 0,
    blockers,
    poolSize: pool.length,
    freshWordCount: countFreshWords(pool, remembered),
    unusedWordCount: unused,
    repeatsFromRound: firstRepeatRound(state.settings, unused),
    difficultyShortfall: firstShortDifficulty(
      state.settings,
      pool,
      state.wordMemory.usedWordIds,
    ),
    minPerTeam: MIN_MEMBERS_PER_TEAM,
    maxPerTeam: MAX_MEMBERS_PER_TEAM,
  }
}

function matchSummaryView(
  state: RoomState,
  match: MatchState,
): MatchSummaryView {
  return {
    number: match.number,
    roundNumber:
      state.phase === 'mode-pick' && match.modePick
        ? match.modePick.roundNumber
        : (match.round?.number ?? 0),
    totalRounds: state.settings.rounds,
    completedRounds: match.completedRounds,
    scores: match.scores,
    winStreak: match.winStreak,
  }
}

function optionView(
  option: DraftOption,
  usedKeys: ReadonlySet<string>,
): DraftOptionView {
  return {
    wordId: option.wordId,
    term: option.term,
    difficulty: option.difficulty,
    packId: option.packId,
    packName: option.packName,
    definition: option.definition,
    unrated: option.unrated === true,
    scoreMultiplier: DIFFICULTY_MULTIPLIERS[option.difficulty],
    drawnBefore: drawnInRoom(usedKeys, option),
  }
}

function draftOptionViews(
  state: RoomState,
  teamRound: TeamRoundState,
): DraftOptionView[] {
  const usedKeys = roomUsedKeys(
    roomPool(state.settings),
    state.wordMemory.usedWordIds,
  )
  return teamRound.options.map((option) => optionView(option, usedKeys))
}

function hintView(
  viewer: Viewer,
  round: RoundState,
  teamRound: TeamRoundState,
): HintView {
  const { state, member, now } = viewer
  const settings = state.settings
  const mode = effectiveWordLengthMode(settings)
  const voting = mode === 'hidden-vote'
  const unlocksAtMs =
    voting && round.drawingStartedAtMs !== null
      ? round.drawingStartedAtMs + effectiveHintUnlockSeconds(settings) * 1000
      : null
  const electorate = hintElectorate(state, teamRound, now)
  const isElector =
    member !== null && electorate.some((entry) => entry.id === member.id)
  return {
    mode,
    revealed: mode === 'shown' || teamRound.hint.revealed,
    unlocksAtMs,
    canVote:
      voting &&
      state.phase === 'drawing' &&
      unlocksAtMs !== null &&
      now >= unlocksAtMs &&
      !teamRound.hint.revealed &&
      teamRound.solution === null &&
      isElector,
    myVote: member === null ? null : (teamRound.hint.votes[member.id] ?? null),
    votesFor: countVotes(teamRound.hint.votes, electorate),
    votesNeeded: majorityNeeded(electorate.length),
    cost: voting ? settings.hintCost : 0,
  }
}

function myFrenzyView(
  viewer: Viewer & { readonly member: RoomMember },
  round: RoundState,
  teamRound: TeamRoundState,
): MyFrenzyView {
  const { state, member } = viewer
  const amDrawer = teamRound.drawerId === member.id
  const frenzy = teamRound.frenzy
  const words = round.frenzyWords ?? []
  const skipsLeft = Math.max(
    0,
    FRENZY_SKIPS_PER_ROUND - (frenzy?.skipsUsed ?? 0),
  )
  const termOf = (wordIndex: number | null) =>
    wordIndex === null ? null : (words[wordIndex]?.term ?? null)
  return {
    boards: (frenzy?.boards ?? []).map((board) => ({
      slot: board.slot,
      canvasId: board.canvasId,
      term: amDrawer ? termOf(board.wordIndex) : null,
      dealtAtMs: board.dealtAtMs,
    })),
    solves: (frenzy?.results ?? []).flatMap((result) =>
      result.outcome === 'open'
        ? []
        : [
            {
              slot: result.slot,
              canvasId: result.canvasId,
              outcome: result.outcome,
              guesserId: result.guesserId,
              guesserName:
                result.guesserId === null
                  ? null
                  : memberName(state, result.guesserId),
              term: amDrawer ? termOf(result.wordIndex) : null,
              atMs: result.atMs,
            },
          ],
    ),
    solvedCount: frenzySolvedCount(teamRound),
    skipsLeft: amDrawer ? skipsLeft : 0,
    canSkip:
      amDrawer &&
      state.phase === 'drawing' &&
      skipsLeft > 0 &&
      (frenzy?.pointer ?? 0) < words.length,
    cleared: frenzyCleared(teamRound),
  }
}

function frenzyTeamRoundView(
  viewer: Viewer & { readonly member: RoomMember },
  round: RoundState,
): MyTeamRoundView {
  const { state, member } = viewer
  const teamRound = round.teams[member.team]
  const amDrawer = teamRound.drawerId === member.id
  const sittingOut = amDrawer ? null : sitOutReason(teamRound, member.id)
  const drawing = state.phase === 'drawing'
  const open = openBoards(teamRound)
  const first = open[0]
  const firstWord = first === undefined ? null : boardWord(round, first)
  return {
    team: member.team,
    drawerId: teamRound.drawerId,
    drawerName: memberName(state, teamRound.drawerId),
    amDrawer,
    options: null,
    highlightedWordId: null,
    replacementsLeft: null,
    chosen: true,
    word:
      amDrawer && firstWord !== null
        ? {
            wordId: firstWord.wordId,
            term: firstWord.term,
            difficulty: firstWord.difficulty,
            definition: firstWord.definition,
            unrated: firstWord.unrated === true,
            packName: firstWord.packName,
            autoPicked: false,
          }
        : null,
    difficulty: 'easy',
    category: null,
    pattern: null,
    letterCount: null,
    canvasId: first?.canvasId ?? teamRound.canvasId,
    guesses: guessViews(
      viewer,
      teamRound.guesses.slice(-FRENZY_FEED_ENTRIES),
      amDrawer,
    ),
    solved: false,
    solution: null,
    hint: { ...hintView(viewer, round, teamRound), canVote: false, cost: 0 },
    canGuess: drawing && !amDrawer && sittingOut === null && open.length > 0,
    sittingOut,
    canDraw: drawing && amDrawer && open.length > 0,
    frenzy: myFrenzyView(viewer, round, teamRound),
  }
}

function myTeamRoundView(
  viewer: Viewer & { readonly member: RoomMember },
  round: RoundState,
): MyTeamRoundView {
  if (isFrenzyRound(round)) return frenzyTeamRoundView(viewer, round)
  const { state, member } = viewer
  const settings = state.settings
  const teamRound = round.teams[member.team]
  const amDrawer = teamRound.drawerId === member.id
  const sittingOut = amDrawer ? null : sitOutReason(teamRound, member.id)
  const chosen = chosenOption(teamRound)
  const drawing = state.phase === 'drawing'
  const clues = ownWordCluesAllowed(settings)
  const lengthVisible =
    !amDrawer &&
    drawing &&
    chosen !== null &&
    (effectiveWordLengthMode(settings) === 'shown' || teamRound.hint.revealed)
  const solution = teamRound.solution
  return {
    team: member.team,
    drawerId: teamRound.drawerId,
    drawerName: memberName(state, teamRound.drawerId),
    amDrawer,
    options:
      amDrawer && state.phase === 'word-draft'
        ? draftOptionViews(state, teamRound)
        : null,
    highlightedWordId:
      amDrawer && state.phase === 'word-draft'
        ? (teamRound.highlightedWordId ?? null)
        : null,
    replacementsLeft: amDrawer
      ? Math.max(
          0,
          settings.replacementsPerDrawer - teamRound.replacements.length,
        )
      : null,
    chosen: chosen !== null,
    word:
      amDrawer && chosen !== null
        ? {
            wordId: chosen.wordId,
            term: chosen.term,
            difficulty: chosen.difficulty,
            definition: chosen.definition,
            unrated: chosen.unrated === true,
            packName: chosen.packName,
            autoPicked: teamRound.chosenBy === 'auto',
          }
        : null,
    difficulty:
      chosen !== null && (amDrawer || clues) ? chosen.difficulty : null,
    category:
      !amDrawer && effectiveCategoryHint(settings) && chosen !== null
        ? chosen.packName
        : null,
    pattern: lengthVisible ? wordPattern(chosen.term) : null,
    letterCount: lengthVisible ? letterCount(chosen.term) : null,
    canvasId: teamRound.canvasId,
    guesses: guessViews(viewer, teamRound.guesses, amDrawer),
    solved: solution !== null,
    solution:
      solution === null
        ? null
        : {
            guesserId: solution.guesserId,
            guesserName: memberName(state, solution.guesserId),
            points: solution.points,
            atMs: solution.atMs,
            breakdown: solution.breakdown,
          },
    hint: hintView(viewer, round, teamRound),
    canGuess: drawing && !amDrawer && solution === null && sittingOut === null,
    sittingOut,
    canDraw: drawing && amDrawer,
  }
}

function joinedAfterDraftCardsWereDealt(
  round: RoundState,
  member: RoomMember,
): boolean {
  return (
    member.joinedAtMs > round.startedAtMs ||
    round.teams[member.team].lateJoinerIds?.includes(member.id) === true
  )
}

function opponentRoundView(
  viewer: Viewer,
  round: RoundState,
  team: TeamId,
): OpponentRoundView {
  const { state, member } = viewer
  const teamRound = round.teams[team]
  const visibility = state.settings.opponentDraftVisibility
  const seesDraft = member !== null && state.phase === 'word-draft'
  const seesOwnWordCards =
    seesDraft &&
    opponentCardsVisible(state.settings) &&
    round.wordPicker === undefined &&
    !joinedAfterDraftCardsWereDealt(round, member)
  const watchesSharedPick =
    seesDraft &&
    round.wordPicker === team &&
    round.teams[otherTeam(team)].drawerId === member.id
  const highlighted = teamRound.highlightedWordId ?? null
  if (isFrenzyRound(round)) {
    return {
      team,
      drawerId: teamRound.drawerId,
      drawerName: memberName(state, teamRound.drawerId),
      options: null,
      actions: null,
      chosen: true,
      solved: false,
      guessCount: 0,
      canvasId: teamRound.canvasId,
      canvasAccess: 'none',
      frenzy: {
        solvedCount: frenzySolvedCount(teamRound),
        cleared: frenzyCleared(teamRound),
      },
    }
  }
  const ownSolved =
    member !== null &&
    state.phase === 'drawing' &&
    round.teams[member.team].solution !== null
  return {
    team,
    drawerId: teamRound.drawerId,
    drawerName: memberName(state, teamRound.drawerId),
    options:
      seesOwnWordCards || watchesSharedPick
        ? teamRound.options.map((option) => ({
            term: option.term,
            difficulty: option.difficulty,
            unrated: option.unrated === true,
            highlighted: watchesSharedPick && option.wordId === highlighted,
          }))
        : null,
    actions:
      seesDraft && visibility !== 'hidden'
        ? teamRound.replacements.map((entry) => ({ reason: entry.reason }))
        : null,
    chosen: teamRound.chosenWordId !== null,
    solved: teamRound.solution !== null,
    guessCount: teamRound.guesses.length,
    canvasId: teamRound.canvasId,
    canvasAccess: ownSolved ? 'full' : 'preview',
  }
}

function roundView(viewer: Viewer, round: RoundState): RoundView {
  const { member } = viewer
  return {
    number: round.number,
    draftDeadlineAtMs: round.draftDeadlineAtMs,
    drawingStartedAtMs: round.drawingStartedAtMs,
    drawingDeadlineAtMs: round.drawingDeadlineAtMs,
    wordPicker: round.wordPicker ?? null,
    mode: round.mode ?? 'normal',
    mine:
      member === null ? null : myTeamRoundView({ ...viewer, member }, round),
    opponent: opponentRoundView(
      viewer,
      round,
      member === null ? 'B' : otherTeam(member.team),
    ),
  }
}

function frenzyResultTeamView(
  state: RoomState,
  round: RoundState,
  team: TeamId,
): RoundResultTeamView {
  const teamRound = round.teams[team]
  const words = round.frenzyWords ?? []
  const feature = frenzyFeatureResult(round, team)
  const featureWord =
    feature === null ? (words[0] ?? null) : (words[feature.wordIndex] ?? null)
  const solved = feature?.outcome === 'solved'
  const solverId = solved ? (feature?.guesserId ?? null) : null
  const results = [...(teamRound.frenzy?.results ?? [])].sort(
    (left, right) => left.wordIndex - right.wordIndex,
  )
  return {
    team,
    drawerId: teamRound.drawerId,
    drawerName: memberName(state, teamRound.drawerId),
    wordId: featureWord?.wordId ?? '',
    term: featureWord?.term ?? '',
    definition: featureWord?.definition ?? null,
    difficulty: featureWord?.difficulty ?? 'easy',
    unrated: featureWord?.unrated === true,
    packName: featureWord?.packName ?? '',
    solved,
    solverId,
    solverName: solverId === null ? null : memberName(state, solverId),
    solveSeconds: null,
    points: frenzyPoints(teamRound),
    breakdown: null,
    hintUsed: false,
    canvasId: feature?.canvasId ?? teamRound.canvasId,
    frenzy: {
      solvedCount: frenzySolvedCount(teamRound),
      words: results.map((result) => ({
        term: words[result.wordIndex]?.term ?? '',
        outcome: result.outcome,
        solverName:
          result.guesserId === null
            ? null
            : memberName(state, result.guesserId),
        canvasId: result.canvasId,
      })),
    },
  }
}

function resultTeamView(
  state: RoomState,
  round: RoundState,
  team: TeamId,
): RoundResultTeamView {
  if (isFrenzyRound(round)) return frenzyResultTeamView(state, round, team)
  const teamRound = round.teams[team]
  const word = requireChosen(teamRound)
  const solution = teamRound.solution
  return {
    team,
    drawerId: teamRound.drawerId,
    drawerName: memberName(state, teamRound.drawerId),
    wordId: word.wordId,
    term: word.term,
    definition: word.definition,
    difficulty: word.difficulty,
    unrated: word.unrated === true,
    packName: word.packName,
    solved: solution !== null,
    solverId: solution?.guesserId ?? null,
    solverName:
      solution === null ? null : memberName(state, solution.guesserId),
    solveSeconds:
      solution === null || round.drawingStartedAtMs === null
        ? null
        : seconds(solution.atMs - round.drawingStartedAtMs),
    points: solution?.points ?? 0,
    breakdown: solution?.breakdown ?? null,
    hintUsed: teamRound.hint.revealed,
    canvasId: teamRound.canvasId,
  }
}

function resultsView(
  viewer: Viewer,
  match: MatchState,
  round: RoundState,
): RoundResultsView {
  const { state } = viewer
  const heldBy = continueHeldBy(state, viewer.now)
  return {
    roundNumber: round.number,
    teams: {
      A: resultTeamView(state, round, 'A'),
      B: resultTeamView(state, round, 'B'),
    },
    winner: round.winner,
    shutdownBonus: round.shutdownBonus,
    scores: match.scores,
    nextPhase: nextPhaseAfterResults(state),
    nextIsModePick:
      nextPhaseAfterResults(state) === 'word-draft' &&
      playableRoundModes(state.settings).length > 1,
    mode: round.mode ?? 'normal',
    frenzyPairs: isFrenzyRound(round)
      ? frenzyPairs(round).map((pair) => ({
          term: round.frenzyWords?.[pair.wordIndex]?.term ?? '',
          canvasIds: pair.canvasIds,
        }))
      : [],
    canContinue:
      heldBy === null &&
      viewer.member !== null &&
      state.hostId === viewer.member.id,
    continueHeldBy: heldBy,
  }
}

function showdownMineView(
  viewer: Viewer,
  showdown: ShowdownState,
  team: TeamId,
): ShowdownMineView {
  const { state, member } = viewer
  const teamState = showdown.teams[team]
  const finished = teamState.finishedAtMs !== null
  const amDrawer = member !== null && teamState.drawerId === member.id
  const sittingOut =
    member === null || amDrawer || finished
      ? null
      : sitOutReason(teamState, member.id)
  const card = teamState.cards[teamState.cardIndex]
  return {
    team,
    cardIndex: teamState.cardIndex,
    cardCount: teamState.cards.length,
    cleared: teamState.cardIndex,
    drawerId: teamState.drawerId,
    drawerName:
      teamState.drawerId === null
        ? null
        : memberName(state, teamState.drawerId),
    amDrawer,
    word:
      amDrawer && !finished && card !== undefined
        ? {
            term: card.term,
            difficulty: card.difficulty,
            unrated: card.unrated === true,
          }
        : null,
    canvasId: teamState.canvasId,
    guesses: guessViews(viewer, teamState.guesses, amDrawer),
    finished,
    canGuess: !finished && !amDrawer && sittingOut === null,
    sittingOut,
    canDraw: amDrawer && !finished,
  }
}

function showdownOpponentView(
  viewer: Viewer,
  showdown: ShowdownState,
  team: TeamId,
): ShowdownOpponentView {
  const { state, member } = viewer
  const teamState = showdown.teams[team]
  const ownFinished =
    member !== null && showdown.teams[member.team].finishedAtMs !== null
  return {
    team,
    cardCount: teamState.cards.length,
    cleared: teamState.cardIndex,
    drawerName:
      teamState.drawerId === null
        ? null
        : memberName(state, teamState.drawerId),
    canvasId: teamState.canvasId,
    canvasAccess: ownFinished ? 'full' : 'preview',
    finished: teamState.finishedAtMs !== null,
  }
}

function showdownView(viewer: Viewer, showdown: ShowdownState): ShowdownView {
  const { member } = viewer
  return {
    deadlineAtMs: showdown.deadlineAtMs,
    mine:
      member === null ? null : showdownMineView(viewer, showdown, member.team),
    opponent: showdownOpponentView(
      viewer,
      showdown,
      member === null ? 'B' : otherTeam(member.team),
    ),
    firstClearTeam: showdown.firstClearTeam,
    pointsPerCard: SHOWDOWN_POINTS_PER_CARD,
    finishBonus: SHOWDOWN_FIRST_CLEAR_BONUS,
  }
}

function finalRoundView(state: RoomState, round: RoundState): FinalRoundView {
  const team = (id: TeamId) => {
    const result = resultTeamView(state, round, id)
    return {
      wordId: result.wordId,
      term: result.term,
      difficulty: result.difficulty,
      drawerName: result.drawerName,
      solved: result.solved,
      solverName: result.solverName,
      solveSeconds: result.solveSeconds,
      points: result.points,
      canvasId: result.canvasId,
    }
  }
  return {
    number: round.number,
    winner: round.winner,
    teams: { A: team('A'), B: team('B') },
  }
}

function byTeam(value: (team: TeamId) => number): TeamScores {
  return { A: value('A'), B: value('B') }
}

function finalMembers(
  state: RoomState,
  match: MatchState,
): FinalView['members'] {
  const order = new Map(
    state.members.map((member, index) => [member.id, index]),
  )
  const rank = (id: string) => order.get(id) ?? Number.MAX_SAFE_INTEGER
  return Object.entries(match.stats)
    .sort(([left], [right]) => rank(left) - rank(right))
    .flatMap(([memberId, stats]) => {
      const member = findMember(state, memberId)
      const left = member === undefined || member.left === true
      if (left && !hasMatchActivity(stats)) return []
      return [
        {
          memberId,
          displayName: memberName(state, memberId),
          team: member?.team ?? 'A',
          kind: member?.kind ?? 'human',
          left,
          stats,
        },
      ]
    })
}

function finalView(viewer: Viewer, match: MatchState): FinalView {
  const { state } = viewer
  const showdown = match.showdown
  return {
    winner: match.winner,
    endedReason: match.endedReason ?? 'completed',
    scores: match.scores,
    roundsWon: byTeam((team) => roundsWon(match, team)),
    largestLead: match.largestLead,
    showdown:
      showdown === null
        ? null
        : {
            cleared: byTeam((team) => showdown.teams[team].cardIndex),
            cardCounts: byTeam((team) => showdown.teams[team].cards.length),
            firstClearTeam: showdown.firstClearTeam,
            points: match.showdownPoints,
          },
    rounds: match.history.map((round) => finalRoundView(state, round)),
    members: finalMembers(state, match),
    canRematch: viewer.member !== null && state.hostId === viewer.member.id,
  }
}

function surrenderView(
  viewer: Viewer & { readonly member: RoomMember },
): SurrenderView {
  const { state, member, now } = viewer
  const team = member.team
  const eligible = surrenderEligible(state, team)
  const electorate = surrenderElectorate(state, team, now)
  const votes = currentSurrenderVotes(state, team)
  return {
    team,
    eligible,
    votesFor: countVotes(votes, electorate),
    votesNeeded: twoThirdsNeeded(electorate.length),
    myVote: votes[member.id] ?? null,
    canVote: eligible && electorate.some((entry) => entry.id === member.id),
    yesVoterIds: electorate
      .filter((entry) => votes[entry.id] === true)
      .map((entry) => entry.id),
    open: surrenderVoteInProgress(state, team, now),
  }
}

function forfeitPhase(phase: RoomState['phase']): boolean {
  return (SURRENDER_PHASES as readonly string[]).includes(phase)
}

export function projectView(
  state: RoomState,
  viewerId: string | null,
  nowMs: number,
): RoomView {
  const member =
    viewerId === null ? undefined : findActiveMember(state, viewerId)
  const viewer: Viewer = { state, member: member ?? null, now: nowMs }
  const match = state.phase === 'lobby' ? null : state.match
  const round = match?.round ?? null
  const phase = state.phase
  return {
    roomCode: state.roomCode,
    seq: state.seq,
    phase,
    phaseStartedAtMs: state.phaseStartedAtMs,
    phaseDeadlineAtMs: state.phaseDeadlineAtMs,
    hostId: state.hostId,
    me: meView(viewer),
    settings: settingsView(viewer),
    members: memberViews(state),
    teams: { A: teamView(state, match, 'A'), B: teamView(state, match, 'B') },
    lobby: phase === 'lobby' ? lobbyView(state) : null,
    match: match === null ? null : matchSummaryView(state, match),
    round:
      (phase === 'word-draft' || phase === 'drawing') && round !== null
        ? roundView(viewer, round)
        : null,
    results:
      phase === 'round-results' && match !== null && round !== null
        ? resultsView(viewer, match, round)
        : null,
    showdown:
      phase === 'showdown' && match?.showdown
        ? showdownView(viewer, match.showdown)
        : null,
    final:
      phase === 'stats' && match !== null ? finalView(viewer, match) : null,
    surrender:
      forfeitPhase(phase) && match !== null && viewer.member !== null
        ? surrenderView({ ...viewer, member: viewer.member })
        : null,
    modePick:
      phase === 'mode-pick' && match?.modePick
        ? modePickView(match.modePick)
        : null,
  }
}

function modePickView(pick: ModePickState): ModePickView {
  const legacy =
    pick.holes === undefined ||
    pick.hole === undefined ||
    pick.detours === undefined
      ? legacyModePickHoles(pick)
      : null
  return {
    roundNumber: pick.roundNumber,
    modes: pick.modes,
    picked: pick.picked,
    startedAtMs: pick.startedAtMs,
    durationMs: MODE_PICK_MS,
    holes: legacy?.holes ?? pick.holes ?? [],
    hole: legacy?.hole ?? pick.hole ?? 0,
    detours: legacy?.detours ?? pick.detours ?? [],
  }
}
