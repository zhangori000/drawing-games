import { CUSTOM_PACK_ID, type PlayableWord } from '@drawing-games/word-bank'
import { matchGuess } from '@drawing-games/word-bank'

import type { TeamId } from '../types'
import { TEAM_IDS } from '../types'
import { dropBotCanvas, planBotsForCanvas } from './bots'
import type { RoomContext } from './context'
import {
  emit,
  patchState,
  reject,
  requireMatch,
  requireRound,
  updateMatch,
  updateTeamRound,
} from './context'
import { findActiveMember } from './members'
import type { ActiveCanvas } from './selectors'
import { frenzySecondsOf, roundModesOf, type RoomSettings } from './settings'
import type {
  DraftOption,
  FrenzyBoard,
  FrenzyOutcome,
  FrenzyResult,
  FrenzyTeamState,
  RoomCommand,
  RoomMember,
  RoomState,
  RoundMode,
  RoundState,
  TeamRoundState,
} from './types'
import { recordChosenWords, roomPool, toDraftOption } from './words'

type Command<T extends RoomCommand['type']> = Extract<RoomCommand, { type: T }>

export const FRENZY_POINTS_PER_BOARD = 100
export const FRENZY_SKIPS_PER_ROUND = 2
export const FRENZY_GUESSES_PER_PLAYER = 60
export const FRENZY_MIN_EASY_WORDS = 120
export const FRENZY_BOARD_COUNT = 3
export const FRENZY_FEED_ENTRIES = 20
const FRENZY_BOT_BOARD_BUDGET_MS = 30_000

export function isFrenzyRound(
  round: RoundState | null | undefined,
): round is RoundState & { readonly mode: 'frenzy' } {
  return round?.mode === 'frenzy'
}

export function frenzyListLength(settings: RoomSettings): number {
  return 3 + Math.ceil(frenzySecondsOf(settings) / 3)
}

export function frenzyWordsNeeded(settings: RoomSettings): number {
  return Math.max(3 * frenzyListLength(settings), FRENZY_MIN_EASY_WORDS)
}

function isFrenzyWord(word: PlayableWord): boolean {
  return (
    word.difficulty === 'easy' ||
    (word.packId === CUSTOM_PACK_ID && word.unrated === true)
  )
}

export function frenzyPool(settings: RoomSettings): PlayableWord[] {
  return roomPool(settings).filter(isFrenzyWord)
}

/**
 * The round modes a match can really play. Mix leaves Frenzy out when the
 * room has too few easy words for it, so a room playing a short word pack
 * gets Normal rounds instead of a start that is refused. A room set to
 * Frenzy alone keeps it, and the lobby names the shortfall.
 */
export function playableRoundModes(
  settings: RoomSettings,
): readonly RoundMode[] {
  const modes = roundModesOf(settings)
  if (modes.length < 2 || !modes.includes('frenzy')) return modes
  if (frenzyPool(settings).length >= frenzyWordsNeeded(settings)) return modes
  return modes.filter((mode) => mode !== 'frenzy')
}

function wordsClash(a: PlayableWord, b: PlayableWord): boolean {
  const against = (word: PlayableWord) => ({
    term: word.term,
    aliases: word.aliases,
    otherWords: [],
  })
  const ab = matchGuess(a.term, against(b))
  const ba = matchGuess(b.term, against(a))
  return (
    ab === 'correct' || ab === 'close' || ba === 'correct' || ba === 'close'
  )
}

function buildFrenzyList(
  ctx: RoomContext,
  drawers: readonly RoomMember[],
): DraftOption[] {
  const settings = ctx.state.settings
  const length = frenzyListLength(settings)
  const used = ctx.state.wordMemory.usedWordIds
  const usedAt = new Map(used.map((wordId, index) => [wordId, index]))
  const avoided = new Set(drawers.flatMap((drawer) => drawer.memory.avoid))
  const tier = (word: PlayableWord): number => {
    const seen = usedAt.has(word.id)
    if (!seen && !avoided.has(word.id)) return 0
    if (!seen) return 1
    return 2
  }
  const shuffled = ctx.rng.shuffle(frenzyPool(settings))
  const ordered = shuffled
    .map((word, index) => ({ word, index }))
    .sort((left, right) => {
      const byTier = tier(left.word) - tier(right.word)
      if (byTier !== 0) return byTier
      if (tier(left.word) === 2) {
        return (
          (usedAt.get(left.word.id) ?? 0) - (usedAt.get(right.word.id) ?? 0)
        )
      }
      return left.index - right.index
    })
    .map((entry) => entry.word)
  const chosen: PlayableWord[] = []
  for (const word of ordered) {
    if (chosen.length >= length) break
    if (chosen.some((other) => wordsClash(word, other))) continue
    chosen.push(word)
  }
  return chosen.map(toDraftOption)
}

function boardCanvasId(base: string, wordIndex: number): string {
  return `${base}-w${wordIndex}`
}

function frenzyTeamRound(
  team: TeamId,
  drawer: RoomMember,
  canvasId: string,
  words: readonly DraftOption[],
  now: number,
): TeamRoundState {
  const boards: FrenzyBoard[] = []
  for (let slot = 0; slot < FRENZY_BOARD_COUNT; slot += 1) {
    const hasWord = slot < words.length
    boards.push({
      slot,
      wordIndex: hasWord ? slot : null,
      canvasId: hasWord ? boardCanvasId(canvasId, slot) : null,
      dealtAtMs: now,
    })
  }
  return {
    team,
    drawerId: drawer.id,
    options: [],
    replacements: [],
    chosenWordId: null,
    chosenBy: null,
    canvasId,
    strokeCount: 0,
    firstStrokeAtMs: null,
    guesses: [],
    solution: null,
    hint: { revealed: false, revealedAtMs: null, votes: {} },
    frenzy: {
      boards,
      pointer: Math.min(FRENZY_BOARD_COUNT, words.length),
      skipsUsed: 0,
      results: [],
    },
  }
}

export interface FrenzyRoundStart {
  readonly number: number
  readonly drawers: Readonly<Record<TeamId, RoomMember>>
  readonly canvasIds: Readonly<Record<TeamId, string>>
}

export function startFrenzyRound(
  ctx: RoomContext,
  start: FrenzyRoundStart,
): void {
  const match = requireMatch(ctx.state)
  const words = buildFrenzyList(ctx, [start.drawers.A, start.drawers.B])
  const deadline = ctx.now + frenzySecondsOf(ctx.state.settings) * 1000
  const round: RoundState = {
    number: start.number,
    startedAtMs: ctx.now,
    draftDeadlineAtMs: ctx.now,
    drawingStartedAtMs: ctx.now,
    drawingDeadlineAtMs: deadline,
    endedAtMs: null,
    teams: {
      A: frenzyTeamRound(
        'A',
        start.drawers.A,
        start.canvasIds.A,
        words,
        ctx.now,
      ),
      B: frenzyTeamRound(
        'B',
        start.drawers.B,
        start.canvasIds.B,
        words,
        ctx.now,
      ),
    },
    scoresBeforeRound: match.scores,
    streakBeforeRound: match.winStreak,
    winner: null,
    shutdownBonus: 0,
    mode: 'frenzy',
    frenzyWords: words,
  }
  updateMatch(ctx, (current) => ({
    ...current,
    round,
    modePick: null,
    surrender: null,
    surrenderVotes: {},
  }))
  patchState(ctx, {
    phase: 'drawing',
    phaseStartedAtMs: ctx.now,
    phaseDeadlineAtMs: deadline,
  })
  recordChosenWords(ctx, words.slice(0, FRENZY_BOARD_COUNT))
  for (const team of TEAM_IDS) {
    for (const board of round.teams[team].frenzy?.boards ?? []) {
      if (board.canvasId === null) continue
      emit(ctx, { type: 'canvas.reset', canvasId: board.canvasId, team })
      planBoardBots(ctx, team, board)
    }
  }
}

function reservedTerms(round: RoundState): string[] {
  return (round.frenzyWords ?? []).map((word) => word.term)
}

function planBoardBots(
  ctx: RoomContext,
  team: TeamId,
  board: FrenzyBoard,
): void {
  const round = requireRound(ctx.state)
  const word =
    board.wordIndex === null ? undefined : round.frenzyWords?.[board.wordIndex]
  if (word === undefined || board.canvasId === null) return
  planBotsForCanvas(ctx, {
    team,
    canvasId: board.canvasId,
    drawerId: round.teams[team].drawerId,
    term: word.term,
    aliases: word.aliases,
    difficulty: word.difficulty,
    budgetMs: FRENZY_BOT_BOARD_BUDGET_MS,
    reservedTerms: reservedTerms(round),
    canMiss: false,
  })
}

export function replanFrenzyBots(ctx: RoomContext, team: TeamId): void {
  const round = requireRound(ctx.state)
  for (const board of round.teams[team].frenzy?.boards ?? []) {
    planBoardBots(ctx, team, board)
  }
}

export function openBoards(teamRound: TeamRoundState): FrenzyBoard[] {
  return (teamRound.frenzy?.boards ?? []).filter(
    (board) => board.wordIndex !== null && board.canvasId !== null,
  )
}

export function boardWord(
  round: RoundState,
  board: FrenzyBoard,
): DraftOption | null {
  return board.wordIndex === null
    ? null
    : (round.frenzyWords?.[board.wordIndex] ?? null)
}

export function frenzyBoardCanvas(
  state: RoomState,
  team: TeamId,
  canvasId: string,
): ActiveCanvas | null {
  if (state.phase !== 'drawing') return null
  const round = state.match?.round
  if (!isFrenzyRound(round)) return null
  const teamRound = round.teams[team]
  const board = openBoards(teamRound).find(
    (entry) => entry.canvasId === canvasId,
  )
  const word = board === undefined ? null : boardWord(round, board)
  if (board === undefined || word === null) return null
  return {
    team,
    canvasId,
    drawerId: teamRound.drawerId,
    term: word.term,
    aliases: word.aliases,
    difficulty: word.difficulty,
    strokeCount: board.strokeCount ?? 0,
    inkLength: (board.strokeCount ?? 0) > 0 ? (teamRound.inkLength ?? 0) : 0,
    startedAtMs: board.dealtAtMs,
    formerDrawerIds: teamRound.formerDrawerIds ?? [],
    lateJoinerIds: teamRound.lateJoinerIds ?? [],
  }
}

export function frenzySolvedCount(teamRound: TeamRoundState): number {
  return (teamRound.frenzy?.results ?? []).filter(
    (result) => result.outcome === 'solved',
  ).length
}

export function frenzyPoints(teamRound: TeamRoundState): number {
  return frenzySolvedCount(teamRound) * FRENZY_POINTS_PER_BOARD
}

export function frenzyCleared(teamRound: TeamRoundState): boolean {
  return teamRound.frenzy !== undefined && openBoards(teamRound).length === 0
}

export function closeBoard(
  ctx: RoomContext,
  team: TeamId,
  slot: number,
  outcome: Exclude<FrenzyOutcome, 'open'>,
  guesserId: string | null,
): void {
  const round = requireRound(ctx.state)
  const teamRound = round.teams[team]
  const frenzy = teamRound.frenzy
  const board = frenzy?.boards[slot]
  if (
    frenzy === undefined ||
    board === undefined ||
    board.wordIndex === null ||
    board.canvasId === null
  ) {
    return
  }
  const words = round.frenzyWords ?? []
  const result: FrenzyResult = {
    slot,
    wordIndex: board.wordIndex,
    canvasId: board.canvasId,
    outcome,
    drawerId: teamRound.drawerId,
    guesserId,
    atMs: ctx.now,
  }
  const nextIndex = frenzy.pointer < words.length ? frenzy.pointer : null
  const nextBoard: FrenzyBoard = {
    slot,
    wordIndex: nextIndex,
    canvasId:
      nextIndex === null ? null : boardCanvasId(teamRound.canvasId, nextIndex),
    dealtAtMs: ctx.now,
  }
  const nextFrenzy: FrenzyTeamState = {
    boards: frenzy.boards.map((entry) =>
      entry.slot === slot ? nextBoard : entry,
    ),
    pointer: nextIndex === null ? frenzy.pointer : frenzy.pointer + 1,
    skipsUsed: frenzy.skipsUsed + (outcome === 'skipped' ? 1 : 0),
    results: [...frenzy.results, result],
  }
  updateTeamRound(ctx, team, (current) => ({ ...current, frenzy: nextFrenzy }))
  dropBotCanvas(ctx, board.canvasId)
  if (nextBoard.canvasId !== null && nextIndex !== null) {
    const word = words[nextIndex]
    if (word !== undefined) recordChosenWords(ctx, [word])
    emit(ctx, { type: 'canvas.reset', canvasId: nextBoard.canvasId, team })
    planBoardBots(ctx, team, nextBoard)
  }
}

export function countBoardStrokes(
  teamRound: TeamRoundState,
  canvasId: string,
  strokesEnded: number,
): TeamRoundState {
  const frenzy = teamRound.frenzy
  if (frenzy === undefined || strokesEnded === 0) return teamRound
  return {
    ...teamRound,
    frenzy: {
      ...frenzy,
      boards: frenzy.boards.map((board) =>
        board.canvasId === canvasId
          ? { ...board, strokeCount: (board.strokeCount ?? 0) + strokesEnded }
          : board,
      ),
    },
  }
}

export function bothTeamsCleared(state: RoomState): boolean {
  const round = state.match?.round
  if (!isFrenzyRound(round)) return false
  return TEAM_IDS.every((team) => frenzyCleared(round.teams[team]))
}

export function handleFrenzySkip(
  ctx: RoomContext,
  command: Command<'frenzy.skip'>,
): void {
  const actor = findActiveMember(ctx.state, command.actorId)
  if (actor === undefined) reject('NOT_ALLOWED', 'You are not in this room.')
  const round = ctx.state.match?.round
  if (ctx.state.phase !== 'drawing' || !isFrenzyRound(round)) {
    reject('NOT_ALLOWED', 'Skips are only for Frenzy rounds.')
  }
  const teamRound = round.teams[actor.team]
  if (teamRound.drawerId !== actor.id) {
    reject('NOT_ALLOWED', 'Only the drawer can skip a word.')
  }
  const board = openBoards(teamRound).find(
    (entry) => entry.canvasId === command.canvasId,
  )
  if (board === undefined) {
    reject('STALE_CLIENT', 'That board already has a new word.')
  }
  const frenzy = teamRound.frenzy as FrenzyTeamState
  if (frenzy.skipsUsed >= FRENZY_SKIPS_PER_ROUND) {
    reject('NOT_ALLOWED', 'No skips left this round.')
  }
  if (frenzy.pointer >= (round.frenzyWords ?? []).length) {
    reject('NOT_ALLOWED', 'There are no more words to skip to.')
  }
  closeBoard(ctx, actor.team, board.slot, 'skipped', null)
}

export function closeOpenBoardsAtRoundEnd(round: RoundState): RoundState {
  if (!isFrenzyRound(round)) return round
  const teams = { ...round.teams }
  for (const team of TEAM_IDS) {
    const teamRound = teams[team]
    const frenzy = teamRound.frenzy
    if (frenzy === undefined) continue
    const open: FrenzyResult[] = openBoards(teamRound).map((board) => ({
      slot: board.slot,
      wordIndex: board.wordIndex as number,
      canvasId: board.canvasId as string,
      outcome: 'open',
      drawerId: teamRound.drawerId,
      guesserId: null,
      atMs: round.endedAtMs ?? board.dealtAtMs,
    }))
    teams[team] = {
      ...teamRound,
      frenzy: { ...frenzy, results: [...frenzy.results, ...open] },
    }
  }
  return { ...round, teams }
}

export function frenzyDealtWordIds(round: RoundState): string[] {
  const words = round.frenzyWords ?? []
  const ids = new Set<string>()
  for (const team of TEAM_IDS) {
    const frenzy = round.teams[team].frenzy
    for (const result of frenzy?.results ?? []) {
      const word = words[result.wordIndex]
      if (word !== undefined) ids.add(word.wordId)
    }
    for (const board of frenzy?.boards ?? []) {
      const word = board.wordIndex === null ? undefined : words[board.wordIndex]
      if (word !== undefined) ids.add(word.wordId)
    }
  }
  return [...ids]
}

export function frenzyPairs(round: RoundState): {
  readonly wordIndex: number
  readonly canvasIds: Record<TeamId, string>
}[] {
  const solvedBy = (team: TeamId) =>
    new Map(
      (round.teams[team].frenzy?.results ?? [])
        .filter((result) => result.outcome === 'solved')
        .map((result) => [result.wordIndex, result.canvasId] as const),
    )
  const a = solvedBy('A')
  const b = solvedBy('B')
  return [...a.keys()]
    .filter((index) => b.has(index))
    .sort((left, right) => left - right)
    .slice(0, 3)
    .map((wordIndex) => ({
      wordIndex,
      canvasIds: {
        A: a.get(wordIndex) as string,
        B: b.get(wordIndex) as string,
      },
    }))
}

export function frenzyFeatureResult(
  round: RoundState,
  team: TeamId,
): FrenzyResult | null {
  const results = [...(round.teams[team].frenzy?.results ?? [])].sort(
    (left, right) => left.wordIndex - right.wordIndex,
  )
  return (
    results.find((result) => result.outcome === 'solved') ?? results[0] ?? null
  )
}

export function frenzyShowcaseCanvasIds(round: RoundState): string[] {
  const ids = new Set<string>()
  for (const pair of frenzyPairs(round)) {
    ids.add(pair.canvasIds.A)
    ids.add(pair.canvasIds.B)
  }
  for (const team of TEAM_IDS) {
    const feature = frenzyFeatureResult(round, team)
    if (feature !== null) ids.add(feature.canvasId)
  }
  return [...ids]
}
