import { difficultySlots, type PlayableWord } from '@drawing-games/word-bank'

import type { TeamId } from '../types'
import { planBotDraftPick } from './bots'
import type { RoomContext } from './context'
import { emit, patchState, requireMatch, updateMatch } from './context'
import { startFrenzyRound } from './frenzy'
import { nextRotationDrawer } from './members'
import { chooseWordPicker, wordAudience } from './shared-word'
import type {
  DraftOption,
  RoomMember,
  RoundMode,
  RoundState,
  TeamRoundState,
} from './types'
import {
  freshShareFor,
  recordOffers,
  roomPool,
  selectDraftWords,
  toDraftOption,
} from './words'

function roundCanvasId(
  matchNumber: number,
  roundNumber: number,
  team: TeamId,
): string {
  return `m${matchNumber}-r${roundNumber}-${team}`
}

function draftCards(
  ctx: RoomContext,
  pool: readonly PlayableWord[],
  drawer: RoomMember,
  opponentCards: readonly DraftOption[],
  maxFreshCards: number | undefined,
  shared: boolean,
): DraftOption[] {
  const settings = ctx.state.settings
  const random = () => ctx.rng.next()
  const slots = difficultySlots(
    settings.difficultyMix,
    settings.wordChoiceCount,
    random,
  )
  const words = selectDraftWords(
    {
      pool,
      slots,
      drawer,
      teammates: wordAudience(ctx.state, drawer, shared),
      ownCards: [],
      opponentCards,
      replacedWordIds: [],
      wordMemory: ctx.state.wordMemory,
      ...(maxFreshCards === undefined ? {} : { maxFreshCards }),
    },
    random,
  )
  recordOffers(
    ctx,
    words.map((word) => word.id),
  )
  return words.map(toDraftOption)
}

function teamRound(
  team: TeamId,
  drawer: RoomMember,
  options: DraftOption[],
  canvasId: string,
): TeamRoundState {
  return {
    team,
    drawerId: drawer.id,
    options,
    replacements: [],
    chosenWordId: null,
    chosenBy: null,
    canvasId,
    strokeCount: 0,
    firstStrokeAtMs: null,
    guesses: [],
    solution: null,
    hint: { revealed: false, revealedAtMs: null, votes: {} },
  }
}

export function startRound(ctx: RoomContext, mode: RoundMode = 'normal'): void {
  const match = requireMatch(ctx.state)
  const number = match.completedRounds + 1
  const settings = ctx.state.settings
  if (mode === 'frenzy') {
    const previousRound = match.history[match.history.length - 1]
    const drawers = {
      A: nextRotationDrawer(
        ctx.state,
        'A',
        previousRound?.teams.A.drawerId ?? null,
        ctx.now,
      ),
      B: nextRotationDrawer(
        ctx.state,
        'B',
        previousRound?.teams.B.drawerId ?? null,
        ctx.now,
      ),
    }
    startFrenzyRound(ctx, {
      number,
      drawers,
      canvasIds: {
        A: roundCanvasId(match.number, number, 'A'),
        B: roundCanvasId(match.number, number, 'B'),
      },
    })
    return
  }
  const pool = roomPool(settings)
  const wordPicker = chooseWordPicker(settings, match.scores, match.history)

  const previous = match.history[match.history.length - 1]
  const drawerA = nextRotationDrawer(
    ctx.state,
    'A',
    previous?.teams.A.drawerId ?? null,
    ctx.now,
  )
  const drawerB = nextRotationDrawer(
    ctx.state,
    'B',
    previous?.teams.B.drawerId ?? null,
    ctx.now,
  )
  let optionsA: DraftOption[] = []
  let optionsB: DraftOption[] = []
  if (wordPicker === undefined) {
    const shareA = freshShareFor(
      pool,
      ctx.state.wordMemory.usedWordIds,
      settings.wordChoiceCount,
      number,
    )
    optionsA = draftCards(ctx, pool, drawerA, [], shareA, false)
    optionsB = draftCards(ctx, pool, drawerB, optionsA, undefined, false)
  } else if (wordPicker === 'A') {
    optionsA = draftCards(ctx, pool, drawerA, [], undefined, true)
  } else {
    optionsB = draftCards(ctx, pool, drawerB, [], undefined, true)
  }

  const draftDeadlineAtMs = ctx.now + settings.wordDraftSeconds * 1000
  const round: RoundState = {
    number,
    startedAtMs: ctx.now,
    draftDeadlineAtMs,
    drawingStartedAtMs: null,
    drawingDeadlineAtMs: null,
    endedAtMs: null,
    teams: {
      A: teamRound(
        'A',
        drawerA,
        optionsA,
        roundCanvasId(match.number, number, 'A'),
      ),
      B: teamRound(
        'B',
        drawerB,
        optionsB,
        roundCanvasId(match.number, number, 'B'),
      ),
    },
    ...(wordPicker === undefined ? {} : { wordPicker }),
    scoresBeforeRound: match.scores,
    streakBeforeRound: match.winStreak,
    winner: null,
    shutdownBonus: 0,
  }

  updateMatch(ctx, (current) => ({
    ...current,
    round,
    ...(current.modePick === undefined ? {} : { modePick: null }),
    surrender: null,
    surrenderVotes: {},
  }))
  patchState(ctx, {
    phase: 'word-draft',
    phaseStartedAtMs: ctx.now,
    phaseDeadlineAtMs: draftDeadlineAtMs,
  })
  for (const team of ['A', 'B'] as const) {
    emit(ctx, {
      type: 'canvas.reset',
      canvasId: round.teams[team].canvasId,
      team,
    })
  }
  if (wordPicker !== 'B') planBotDraftPick(ctx, drawerA.id)
  if (wordPicker !== 'A') planBotDraftPick(ctx, drawerB.id)
}
