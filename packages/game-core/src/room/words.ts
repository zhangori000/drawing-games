import {
  buildWordPool,
  countFreshWords,
  CUSTOM_PACK_ID,
  getPlayableWordById,
  getWordPackName,
  normalizeAnswer,
  sameWordIndex,
  selectDraftSlots,
  termForWordId,
  wordStems,
  type PlayableWord,
} from '@drawing-games/word-bank'

import type { WordDifficulty } from '../types'
import { RECENT_PACKS_CAP, USED_WORDS_CAP } from './constants'
import type { RoomContext } from './context'
import { sharedWordOn, type RoomSettings } from './settings'
import type { DraftOption, RoomMember, RoomWordMemory } from './types'

const POOL_CACHE = new WeakMap<RoomSettings, readonly PlayableWord[]>()

export function roomPool(settings: RoomSettings): readonly PlayableWord[] {
  const cached = POOL_CACHE.get(settings)
  if (cached !== undefined) return cached
  const pool = buildWordPool({
    packIds: settings.packIds,
    customWords: settings.customWords,
    customWordsMode: settings.customWordsMode,
  })
  POOL_CACHE.set(settings, pool)
  return pool
}

const CUSTOM_COUNT_CACHE = new WeakMap<readonly string[], number>()

export function countCustomWords(customWords: readonly string[]): number {
  const cached = CUSTOM_COUNT_CACHE.get(customWords)
  if (cached !== undefined) return cached
  const count = buildWordPool({
    packIds: [],
    customWords,
    customWordsMode: 'only',
  }).filter((word) => word.packId === CUSTOM_PACK_ID).length
  CUSTOM_COUNT_CACHE.set(customWords, count)
  return count
}

export function toDraftOption(word: PlayableWord): DraftOption {
  return {
    wordId: word.id,
    term: word.term,
    difficulty: word.difficulty,
    packId: word.packId,
    packName: getWordPackName(word.packId),
    definition: word.definition,
    aliases: [...word.aliases],
    ...(word.unrated === true ? { unrated: true } : {}),
  }
}

export interface WordFacts {
  readonly wordId: string
  readonly term: string
  readonly packId: string
  readonly difficulty: WordDifficulty
}

export function lookupWord(
  pool: readonly PlayableWord[],
  wordId: string,
): WordFacts {
  const word =
    pool.find((entry) => entry.id === wordId) ?? getPlayableWordById(wordId)
  if (word !== undefined) {
    return {
      wordId,
      term: word.term,
      packId: word.packId,
      difficulty: word.difficulty,
    }
  }
  const slash = wordId.indexOf('/')
  const packId = slash > 0 ? wordId.slice(0, slash) : CUSTOM_PACK_ID
  return {
    wordId,
    term: wordId.slice(slash + 1).replace(/-/g, ' '),
    packId,
    difficulty: 'medium',
  }
}

const RECENT_OFFER_WINDOW_IN_DRAFTS = 6
const RECENT_OFFER_PENALTY = 0.05
const EARLIER_OFFER_PENALTY = 0.35
const DRAWER_SOFT_PENALTY = 0.2
const TEAMMATE_MEMORY_PENALTY = 0.3
const RECENT_PACK_PENALTY = 0.6
const LOWEST_COMBINED_PENALTY = 0.01

function handsDealtPerRound(settings: RoomSettings): number {
  return sharedWordOn(settings) ? 1 : 2
}

function wordsDrawnPerRound(settings: RoomSettings): number {
  return handsDealtPerRound(settings)
}

export function roundWordDemand(settings: RoomSettings): number {
  return (
    handsDealtPerRound(settings) *
    (settings.wordChoiceCount + settings.replacementsPerDrawer)
  )
}

const POOL_BY_ID_CACHE = new WeakMap<
  readonly PlayableWord[],
  ReadonlyMap<string, PlayableWord>
>()

export function poolWordFor(
  pool: readonly PlayableWord[],
  wordId: string,
): PlayableWord | undefined {
  let byId = POOL_BY_ID_CACHE.get(pool)
  if (byId === undefined) {
    byId = new Map(pool.map((word) => [word.id, word]))
    POOL_BY_ID_CACHE.set(pool, byId)
  }
  const own = byId.get(wordId)
  if (own !== undefined) return own
  const term = termForWordId(wordId)
  return term === null ? undefined : sameWordIndex(pool).find(term)
}

type MemoryCache<T> = WeakMap<
  readonly string[],
  WeakMap<readonly PlayableWord[], T>
>

const USED_KEYS_CACHE: MemoryCache<ReadonlySet<string>> = new WeakMap()
const UNUSED_COUNT_CACHE: MemoryCache<number> = new WeakMap()

function memoByMemory<T>(
  cache: MemoryCache<T>,
  pool: readonly PlayableWord[],
  usedWordIds: readonly string[],
  compute: () => T,
): T {
  let byPool = cache.get(usedWordIds)
  if (byPool === undefined) {
    byPool = new WeakMap()
    cache.set(usedWordIds, byPool)
  }
  if (byPool.has(pool)) return byPool.get(pool) as T
  const value = compute()
  byPool.set(pool, value)
  return value
}

function usedInPoolOldestFirst(
  pool: readonly PlayableWord[],
  usedWordIds: readonly string[],
): string[] {
  const newestFirst: string[] = []
  const seenIds = new Set<string>()
  const seenPoolIds = new Set<string>()
  for (let index = usedWordIds.length - 1; index >= 0; index -= 1) {
    const id = usedWordIds[index] as string
    if (seenIds.has(id)) continue
    seenIds.add(id)
    const word = poolWordFor(pool, id)
    if (word === undefined || seenPoolIds.has(word.id)) continue
    seenPoolIds.add(word.id)
    newestFirst.push(id)
  }
  return newestFirst.reverse()
}

function neverDrawnIds(
  pool: readonly PlayableWord[],
  usedWordIds: readonly string[],
): string[] {
  const drawn = new Set<string>()
  for (const id of usedWordIds) {
    const word = poolWordFor(pool, id)
    if (word !== undefined) drawn.add(word.id)
  }
  return pool.flatMap((word) => (drawn.has(word.id) ? [] : [word.id]))
}

export function roomUsedKeys(
  pool: readonly PlayableWord[],
  usedWordIds: readonly string[],
): ReadonlySet<string> {
  return memoByMemory(USED_KEYS_CACHE, pool, usedWordIds, () => {
    const keys = new Set<string>()
    for (const id of usedInPoolOldestFirst(pool, usedWordIds)) {
      const word = poolWordFor(pool, id)
      if (word !== undefined) keys.add(normalizeAnswer(word.term))
    }
    return keys
  })
}

export function drawnInRoom(
  usedKeys: ReadonlySet<string>,
  card: { readonly term: string },
): boolean {
  return usedKeys.has(normalizeAnswer(card.term))
}

export function unusedWordCount(
  pool: readonly PlayableWord[],
  usedWordIds: readonly string[],
): number {
  return memoByMemory(UNUSED_COUNT_CACHE, pool, usedWordIds, () =>
    countFreshWords(pool, new Set(usedWordIds)),
  )
}

export function firstRepeatRound(
  settings: RoomSettings,
  unused: number,
): number | null {
  const demand = roundWordDemand(settings)
  const drawnPerRound = wordsDrawnPerRound(settings)
  for (let round = 1; round <= settings.rounds; round += 1) {
    if (unused - drawnPerRound * (round - 1) < demand) return round
  }
  return null
}

export interface DifficultyShortfall {
  readonly difficulty: WordDifficulty
  readonly fromRound: number
}

const FRESH_BY_DIFFICULTY_CACHE: MemoryCache<
  Readonly<Record<WordDifficulty, number>>
> = new WeakMap()

function freshByDifficulty(
  pool: readonly PlayableWord[],
  usedWordIds: readonly string[],
): Readonly<Record<WordDifficulty, number>> {
  return memoByMemory(FRESH_BY_DIFFICULTY_CACHE, pool, usedWordIds, () => {
    const fresh = new Set(neverDrawnIds(pool, usedWordIds))
    const counts: Record<WordDifficulty, number> = {
      easy: 0,
      medium: 0,
      hard: 0,
    }
    for (const word of pool) {
      if (fresh.has(word.id)) counts[word.difficulty] += 1
    }
    return counts
  })
}

export function firstShortDifficulty(
  settings: RoomSettings,
  pool: readonly PlayableWord[],
  usedWordIds: readonly string[],
): DifficultyShortfall | null {
  const perHand = Math.floor(settings.wordChoiceCount / 3)
  if (settings.difficultyMix !== 'balanced' || perHand === 0) return null
  const supply = freshByDifficulty(pool, usedWordIds)
  const neededPerRound = handsDealtPerRound(settings) * perHand
  const drawnPerRound = wordsDrawnPerRound(settings)
  let best: DifficultyShortfall | null = null
  for (const difficulty of ['easy', 'medium', 'hard'] as const) {
    for (let round = 1; round <= settings.rounds; round += 1) {
      if (supply[difficulty] - drawnPerRound * (round - 1) < neededPerRound) {
        if (best === null || round < best.fromRound) {
          best = { difficulty, fromRound: round }
        }
        break
      }
    }
  }
  return best
}

export interface DraftRequest {
  readonly pool: readonly PlayableWord[]
  readonly slots: readonly WordDifficulty[]
  readonly drawer: RoomMember
  readonly teammates: readonly RoomMember[]
  readonly ownCards: readonly DraftOption[]
  readonly opponentCards: readonly DraftOption[]
  readonly replacedWordIds: readonly string[]
  readonly wordMemory: RoomWordMemory
  readonly allowOpponentCards?: boolean
  readonly maxFreshCards?: number
}

export function freshShareFor(
  pool: readonly PlayableWord[],
  usedWordIds: readonly string[],
  cardsPerHand: number,
  roundNumber: number,
): number | undefined {
  const fresh = unusedWordCount(pool, usedWordIds)
  if (fresh >= 2 * cardsPerHand) return undefined
  return roundNumber % 2 === 1 ? Math.ceil(fresh / 2) : Math.floor(fresh / 2)
}

function draftPenalties(request: DraftRequest): Map<string, number> {
  const penalties = new Map<string, number>()
  const multiply = (wordId: string, factor: number) => {
    const id = poolWordFor(request.pool, wordId)?.id ?? wordId
    penalties.set(id, (penalties.get(id) ?? 1) * factor)
  }
  const { draftCounter, offeredAt } = request.wordMemory
  for (const [wordId, offeredDraft] of Object.entries(offeredAt)) {
    multiply(
      wordId,
      draftCounter - offeredDraft < RECENT_OFFER_WINDOW_IN_DRAFTS
        ? RECENT_OFFER_PENALTY
        : EARLIER_OFFER_PENALTY,
    )
  }
  for (const wordId of new Set(request.drawer.memory.soft)) {
    multiply(wordId, DRAWER_SOFT_PENALTY)
  }
  for (const teammate of request.teammates) {
    const remembered = new Set([
      ...teammate.memory.avoid,
      ...teammate.memory.soft,
    ])
    for (const wordId of remembered) multiply(wordId, TEAMMATE_MEMORY_PENALTY)
  }
  for (const [wordId, factor] of penalties) {
    penalties.set(wordId, Math.max(LOWEST_COMBINED_PENALTY, factor))
  }
  return penalties
}

function recentPackPenalties(wordMemory: RoomWordMemory): Map<string, number> {
  return new Map(
    wordMemory.recentPackIds
      .slice(0, 2)
      .map((packId) => [packId, RECENT_PACK_PENALTY] as const),
  )
}

function lastDrawnStems(
  pool: readonly PlayableWord[],
  wordMemory: RoomWordMemory,
): string[] {
  return wordMemory.usedWordIds
    .slice(-2)
    .flatMap((wordId) => wordStems(lookupWord(pool, wordId).term))
}

export function selectDraftWords(
  request: DraftRequest,
  random: () => number,
): PlayableWord[] {
  const { pool, slots, drawer } = request
  const penalties = draftPenalties(request)
  const packPenalties = recentPackPenalties(request.wordMemory)
  const baseStems = [
    ...request.ownCards.flatMap((card) => wordStems(card.term)),
    ...request.opponentCards.flatMap((card) => wordStems(card.term)),
    ...lastDrawnStems(pool, request.wordMemory),
  ]
  const base = [
    ...request.ownCards.map((card) => card.wordId),
    ...request.replacedWordIds,
  ]
  const opponent = request.opponentCards.map((card) => card.wordId)
  const avoid = drawer.memory.avoid
  const used = usedInPoolOldestFirst(pool, request.wordMemory.usedWordIds)

  const chosen: (PlayableWord | null)[] = slots.map(() => null)
  let freshLeft = request.maxFreshCards ?? Number.POSITIVE_INFINITY
  const picked = () => chosen.filter((word) => word !== null)
  const fill = (
    excluded: readonly (readonly string[])[],
    options: { readonly strict?: boolean; readonly fresh?: boolean } = {},
  ): boolean => {
    const open = slots.flatMap((_, index) =>
      chosen[index] === null ? [index] : [],
    )
    if (open.length === 0) return true
    if (options.fresh === true && freshLeft <= 0) return false
    const taken = picked()
    const words = selectDraftSlots({
      pool,
      slots: open.map((index) => slots[index] as WordDifficulty),
      hardExclude: new Set([
        ...excluded.flat(),
        ...taken.map((word) => word.id),
      ]),
      penalties,
      packPenalties,
      avoidStems: new Set([
        ...baseStems,
        ...taken.flatMap((word) => wordStems(word.term)),
      ]),
      random,
      strictDifficulty: options.strict === true,
      ...(options.fresh === true && Number.isFinite(freshLeft)
        ? { maxPicks: freshLeft }
        : {}),
    })
    words.forEach((word, at) => {
      if (word === null) return
      chosen[open[at] as number] = word
      if (options.fresh === true) freshLeft -= 1
    })
    return chosen.every((word) => word !== null)
  }
  const fillBoth = (
    excluded: readonly (readonly string[])[],
    fresh = false,
  ): boolean =>
    fill(excluded, { strict: true, fresh }) || fill(excluded, { fresh })

  const done = () => picked()
  if (fillBoth([base, opponent, avoid, used], true)) return done()
  if (fillBoth([base, opponent, used], true)) return done()
  const reserved =
    request.maxFreshCards === undefined
      ? []
      : neverDrawnIds(pool, request.wordMemory.usedWordIds)
  const step = slots.length - picked().length
  for (const strict of [true, false]) {
    for (let allowed = step; allowed < used.length; allowed += step) {
      const stage = [base, opponent, avoid, used.slice(allowed), reserved]
      if (fill(stage, { strict })) return done()
    }
    const anyDrawn = [base, opponent, avoid, reserved]
    if (reserved.length > 0 && fill(anyDrawn, { strict })) return done()
  }
  if (fill([base, opponent, avoid])) return done()
  if (fill([base, opponent])) return done()
  if (request.allowOpponentCards !== false) fill([base])
  return done()
}

export function recordOffers(
  ctx: RoomContext,
  wordIds: readonly string[],
): void {
  const memory = ctx.state.wordMemory
  const draftCounter = memory.draftCounter + 1
  const offeredAt = { ...memory.offeredAt }
  for (const wordId of wordIds) offeredAt[wordId] = draftCounter
  ctx.state = {
    ...ctx.state,
    wordMemory: { ...memory, draftCounter, offeredAt },
  }
}

export function recordChosenWords(
  ctx: RoomContext,
  chosen: readonly DraftOption[],
): void {
  const memory = ctx.state.wordMemory
  const usedWordIds = [
    ...memory.usedWordIds,
    ...chosen.map((card) => card.wordId),
  ].slice(-USED_WORDS_CAP)
  const recentPackIds = [
    ...[...chosen].reverse().map((card) => card.packId),
    ...memory.recentPackIds,
  ].slice(0, RECENT_PACKS_CAP)
  ctx.state = {
    ...ctx.state,
    wordMemory: { ...memory, usedWordIds, recentPackIds },
  }
}
