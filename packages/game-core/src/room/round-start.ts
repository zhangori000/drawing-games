import { difficultySlots, type PlayableWord } from '@drawing-games/word-bank'

import type { TeamId } from '../types'
import { planBotDraftPick } from './bots'
import type { RoomContext } from './context'
import { emit, patchState, requireMatch, updateMatch } from './context'
import { nextRotationDrawer } from './members'
import { chooseWordPicker, wordAudience } from './shared-word'
import type {
  DraftOption,
  RoomMember,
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

/**
 * Draws one drawer's draft cards and records them as offered. `shared`: the
 * hand picks the word for both teams, so it steers away from words anyone
 * in the room has met, not only the drawer's teammates.
 */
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

/**
 * Opens the next normal round: picks both drawers from the rotation, deals
 * the cards, resets both canvases, and starts the word-draft deadline.
 *
 * Each team picking its own word: deals team A's cards then team B's
 * (excluding A's). When the room has too few never-drawn words for two full
 * hands, A takes only its share (`freshShareFor`), so B is never left with
 * drawn words while fresh ones went to A.
 *
 * Shared word: only the picker team's drawer (`chooseWordPicker`) gets
 * cards; the other team gets the pick when it is locked (see `lockWord`).
 */
export function startRound(ctx: RoomContext): void {
  const match = requireMatch(ctx.state)
  const number = match.completedRounds + 1
  const settings = ctx.state.settings
  const pool = roomPool(settings)
  const wordPicker = chooseWordPicker(settings, match.scores, match.history)

  // Each team's rotation continues after whoever drew its last round
  // (after any mid-turn takeover), so nobody draws twice in a row.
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

  // Each round starts with no forfeit vote (a vote lasts one round).
  updateMatch(ctx, (current) => ({
    ...current,
    round,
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
  // A bot drawer picks only when it has cards of its own.
  if (wordPicker !== 'B') planBotDraftPick(ctx, drawerA.id)
  if (wordPicker !== 'A') planBotDraftPick(ctx, drawerB.id)
}
