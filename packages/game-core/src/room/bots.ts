import { matchGuess } from '@drawing-games/word-bank'

import type { TeamId, WordDifficulty } from '../types'
import {
  LETTER_TRAY_CELLS,
  renderLetterPuzzle,
  type PuzzleLayout,
} from './bot-font'
import type { RoomContext } from './context'
import { patchState } from './context'
import { findMember, teamRoster } from './members'
import { effectiveWordLengthMode } from './settings'
import { roomPool } from './words'
import type { BotScheduleItem, RoomState } from './types'

const BOT_DRAFT_PICK_DELAY_MS = { min: 2_000, max: 5_000 } as const
const BOT_SHARED_WORD_PICK_DELAY_MS = { min: 4_000, max: 7_000 } as const
const BOT_SHARED_WORD_FIRST_LOOK_MS = 900
const BOT_SHARED_WORD_LOOK_INTERVAL_MS = 1_200
const BOT_BLANK_STROKE_INTERVAL_MS = { min: 250, max: 450 } as const
const BOT_MAX_REVEALED_LETTER_SHARE = 0.6
const BOT_LETTER_REVEAL_WINDOW_OF_TIME_BUDGET = {
  start: 0.15,
  end: 0.75,
} as const
const BOT_LETTER_REVEAL_JITTER_MS = 1_500

const BOT_SOLVE_TIMING_BY_DIFFICULTY: Readonly<
  Record<WordDifficulty, { min: number; max: number; miss: number }>
> = Object.freeze({
  easy: { min: 0.2, max: 0.6, miss: 0.08 },
  medium: { min: 0.3, max: 0.7, miss: 0.12 },
  hard: { min: 0.4, max: 0.85, miss: 0.2 },
})
const BOT_WRONG_GUESSES_BEFORE_ANSWER = { min: 1, max: 3 } as const
const BOT_FIRST_GUESS_DELAY_MS = 1_500
const TRIES_TO_FIND_A_SAFELY_WRONG_GUESS = 12

export function scheduleBotItem(ctx: RoomContext, item: BotScheduleItem): void {
  const schedule = ctx.state.bots.schedule
  let index = schedule.length
  while (
    index > 0 &&
    (schedule[index - 1] as BotScheduleItem).atMs > item.atMs
  ) {
    index -= 1
  }
  patchState(ctx, {
    bots: {
      ...ctx.state.bots,
      schedule: [...schedule.slice(0, index), item, ...schedule.slice(index)],
    },
  })
}

export function takeNextBotItem(ctx: RoomContext): BotScheduleItem | null {
  const [first, ...rest] = ctx.state.bots.schedule
  if (first === undefined) return null
  patchState(ctx, { bots: { ...ctx.state.bots, schedule: rest } })
  return first
}

export function dropBotCanvas(ctx: RoomContext, canvasId: string): void {
  const { schedule, strokesDrawn } = ctx.state.bots
  const remaining = schedule.filter(
    (item) =>
      item.action.type === 'draft.pick' ||
      item.action.type === 'draft.highlight' ||
      item.action.canvasId !== canvasId,
  )
  if (remaining.length === schedule.length && !(canvasId in strokesDrawn)) {
    return
  }
  const progress = Object.fromEntries(
    Object.entries(strokesDrawn).filter(([id]) => id !== canvasId),
  )
  patchState(ctx, { bots: { schedule: remaining, strokesDrawn: progress } })
}

export function clearBots(ctx: RoomContext): void {
  const { schedule, strokesDrawn } = ctx.state.bots
  if (schedule.length === 0 && Object.keys(strokesDrawn).length === 0) return
  patchState(ctx, { bots: { schedule: [], strokesDrawn: {} } })
}

export function planBotDraftPick(ctx: RoomContext, drawerId: string): void {
  const bot = findMember(ctx.state, drawerId)
  if (bot?.kind !== 'bot') return
  const shared = ctx.state.match?.round?.wordPicker === bot.team
  const delay = shared ? BOT_SHARED_WORD_PICK_DELAY_MS : BOT_DRAFT_PICK_DELAY_MS
  const pickAtMs = ctx.now + ctx.rng.int(delay.min, delay.max)
  if (shared) {
    for (
      let atMs = ctx.now + BOT_SHARED_WORD_FIRST_LOOK_MS;
      atMs <= pickAtMs - BOT_SHARED_WORD_LOOK_INTERVAL_MS;
      atMs += BOT_SHARED_WORD_LOOK_INTERVAL_MS
    ) {
      scheduleBotItem(ctx, {
        atMs,
        botId: drawerId,
        action: { type: 'draft.highlight' },
      })
    }
  }
  scheduleBotItem(ctx, {
    atMs: pickAtMs,
    botId: drawerId,
    action: { type: 'draft.pick' },
  })
}

export interface CanvasPlan {
  readonly team: TeamId
  readonly canvasId: string
  readonly drawerId: string
  readonly term: string
  readonly aliases: readonly string[]
  readonly difficulty: WordDifficulty
  readonly budgetMs: number
  readonly reservedTerms: readonly string[]
  readonly canMiss?: boolean
}

export function botPatternVisible(state: RoomState, team: TeamId): boolean {
  const round = state.match?.round
  if (state.phase !== 'drawing' || round === null || round === undefined) {
    return false
  }
  const mode = effectiveWordLengthMode(state.settings)
  return mode === 'shown' || round.teams[team].hint.revealed
}

export function botPuzzleLayout(state: RoomState): PuzzleLayout {
  return effectiveWordLengthMode(state.settings) === 'shown'
    ? 'full'
    : 'below-tray'
}

function scheduleBotOutline(
  ctx: RoomContext,
  botId: string,
  canvasId: string,
  term: string,
): number {
  const puzzle = renderLetterPuzzle(term, botPuzzleLayout(ctx.state))
  const outlineCount = puzzle.marks.length + puzzle.slots.length
  let at = ctx.now
  for (let index = 0; index < outlineCount; index += 1) {
    at += ctx.rng.int(
      BOT_BLANK_STROKE_INTERVAL_MS.min,
      BOT_BLANK_STROKE_INTERVAL_MS.max,
    )
    scheduleBotItem(ctx, {
      atMs: at,
      botId,
      action: { type: 'draw.outline', canvasId, index },
    })
  }
  return at
}

export function planBotOutlineOnReveal(ctx: RoomContext, team: TeamId): void {
  const teamRound = ctx.state.match?.round?.teams[team]
  if (teamRound === undefined || teamRound.solution !== null) return
  if (findMember(ctx.state, teamRound.drawerId)?.kind !== 'bot') return
  const word = teamRound.options.find(
    (option) => option.wordId === teamRound.chosenWordId,
  )
  if (word === undefined) return
  scheduleBotOutline(ctx, teamRound.drawerId, teamRound.canvasId, word.term)
}

function planBotPuzzle(ctx: RoomContext, plan: CanvasPlan): void {
  const start = ctx.now
  const visible = botPatternVisible(ctx.state, plan.team)
  const outlineDone = visible
    ? scheduleBotOutline(ctx, plan.drawerId, plan.canvasId, plan.term)
    : start
  const letters = renderLetterPuzzle(plan.term).slots.length
  const reveals = Math.min(
    letters - 1,
    Math.floor(letters * BOT_MAX_REVEALED_LETTER_SHARE),
    visible ? letters : LETTER_TRAY_CELLS,
  )
  if (reveals <= 0) return
  const order = ctx.rng.shuffle(
    Array.from({ length: letters }, (_, slot) => slot),
  )
  for (let step = 0; step < reveals; step += 1) {
    const share =
      BOT_LETTER_REVEAL_WINDOW_OF_TIME_BUDGET.start +
      ((BOT_LETTER_REVEAL_WINDOW_OF_TIME_BUDGET.end -
        BOT_LETTER_REVEAL_WINDOW_OF_TIME_BUDGET.start) *
        step) /
        Math.max(1, reveals - 1)
    const atMs = Math.max(
      outlineDone + 1,
      start +
        Math.round(plan.budgetMs * share) +
        ctx.rng.int(-BOT_LETTER_REVEAL_JITTER_MS, BOT_LETTER_REVEAL_JITTER_MS),
    )
    scheduleBotItem(ctx, {
      atMs,
      botId: plan.drawerId,
      action: {
        type: 'draw.letter',
        canvasId: plan.canvasId,
        slot: order[step] as number,
        step,
      },
    })
  }
}

export function planBotsForCanvas(ctx: RoomContext, plan: CanvasPlan): void {
  const start = ctx.now
  const drawer = findMember(ctx.state, plan.drawerId)
  const guessers = teamRoster(ctx.state, plan.team).filter(
    (member) => member.kind === 'bot' && member.id !== plan.drawerId,
  )
  if (drawer?.kind === 'bot') planBotPuzzle(ctx, plan)

  const model = BOT_SOLVE_TIMING_BY_DIFFICULTY[plan.difficulty]
  for (const guesser of guessers) {
    const share = model.min + (model.max - model.min) * ctx.rng.next()
    const correctAt = start + Math.round(plan.budgetMs * share)
    const misses = plan.canMiss !== false && ctx.rng.next() < model.miss
    const wrongCount =
      ctx.rng.int(
        BOT_WRONG_GUESSES_BEFORE_ANSWER.min,
        BOT_WRONG_GUESSES_BEFORE_ANSWER.max,
      ) + (misses ? 1 : 0)
    const earliest = start + BOT_FIRST_GUESS_DELAY_MS
    const latest = Math.max(
      earliest,
      misses ? start + Math.round(plan.budgetMs * 0.95) : correctAt - 500,
    )
    for (let index = 0; index < wrongCount; index += 1) {
      const text = pickWrongGuess(ctx, plan)
      if (text === null) break
      scheduleBotItem(ctx, {
        atMs: ctx.rng.int(earliest, latest),
        botId: guesser.id,
        action: {
          type: 'guess',
          canvasId: plan.canvasId,
          text,
          correct: false,
        },
      })
    }
    if (misses) continue
    scheduleBotItem(ctx, {
      atMs: correctAt,
      botId: guesser.id,
      action: {
        type: 'guess',
        canvasId: plan.canvasId,
        text: plan.term,
        correct: true,
      },
    })
  }
}

function pickWrongGuess(ctx: RoomContext, plan: CanvasPlan): string | null {
  const pool = roomPool(ctx.state.settings)
  if (pool.length === 0) return null
  const reserved = new Set(plan.reservedTerms.map((term) => term.toLowerCase()))
  const target = { term: plan.term, aliases: plan.aliases, otherWords: pool }
  for (
    let attempt = 0;
    attempt < TRIES_TO_FIND_A_SAFELY_WRONG_GUESS;
    attempt += 1
  ) {
    const candidate = ctx.rng.pick(pool).term
    if (reserved.has(candidate.toLowerCase())) continue
    if (matchGuess(candidate, target) === 'wrong') return candidate
  }
  return null
}
