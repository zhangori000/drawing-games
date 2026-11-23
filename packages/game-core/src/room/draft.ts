import type { TeamId } from '../types'
import { otherTeam, TEAM_IDS, WORD_REPLACEMENT_REASONS } from '../types'
import type { RoomContext } from './context'
import { reject, requireRound, updateMember, updateTeamRound } from './context'
import { startDrawing } from './drawing'
import { findActiveMember, rememberWords } from './members'
import { TEAM_NAMES } from './settings'
import { picksOwnWord, wordAudience } from './shared-word'
import type {
  DraftOption,
  RoomCommand,
  RoomMember,
  TeamRoundState,
} from './types'
import {
  drawnInRoom,
  recordOffers,
  roomPool,
  roomUsedKeys,
  selectDraftWords,
  toDraftOption,
} from './words'

type Command<T extends RoomCommand['type']> = Extract<RoomCommand, { type: T }>

/**
 * Locks a team's word; drawing starts once both teams have one. In a
 * shared-word round the picker's card is also the other team's word: it
 * becomes that team's only card, chosen by `shared`.
 */
function lockWord(
  ctx: RoomContext,
  team: TeamId,
  wordId: string,
  chosenBy: 'drawer' | 'auto',
): void {
  updateTeamRound(ctx, team, (teamRound) => ({
    ...teamRound,
    chosenWordId: wordId,
    chosenBy,
  }))
  const locked = requireRound(ctx.state)
  if (locked.wordPicker === team) {
    const card = locked.teams[team].options.find(
      (option) => option.wordId === wordId,
    )
    if (card === undefined) throw new Error(`Picked card ${wordId} is missing`)
    updateTeamRound(ctx, otherTeam(team), (teamRound) => ({
      ...teamRound,
      options: [card],
      chosenWordId: wordId,
      chosenBy: 'shared',
    }))
  }
  const round = requireRound(ctx.state)
  if (TEAM_IDS.every((id) => round.teams[id].chosenWordId !== null)) {
    startDrawing(ctx)
  }
}

/** The actor's team round, if they are its drawer during an open draft. */
function requireOpenDraft(
  ctx: RoomContext,
  actorId: string,
): { readonly drawer: RoomMember; readonly teamRound: TeamRoundState } {
  if (ctx.state.phase !== 'word-draft') {
    reject('NOT_ALLOWED', 'Words are picked during the word draft.')
  }
  const drawer = findActiveMember(ctx.state, actorId)
  const teamRound =
    drawer === undefined
      ? undefined
      : requireRound(ctx.state).teams[drawer.team]
  if (drawer === undefined || teamRound?.drawerId !== drawer.id) {
    reject('NOT_ALLOWED', 'Only the drawer picks the word.')
  }
  const round = requireRound(ctx.state)
  if (!picksOwnWord(round, drawer.team)) {
    const picker = TEAM_NAMES[otherTeam(drawer.team)]
    reject(
      'NOT_ALLOWED',
      `${picker}'s drawer picks the word for both teams this round.`,
    )
  }
  if (teamRound.chosenWordId !== null) {
    reject('NOT_ALLOWED', 'Your word is already locked in.')
  }
  return { drawer, teamRound }
}

export function handleDraftSelect(
  ctx: RoomContext,
  command: Command<'draft.select'>,
): void {
  const { drawer, teamRound } = requireOpenDraft(ctx, command.actorId)
  if (!teamRound.options.some((option) => option.wordId === command.wordId)) {
    reject('BAD_COMMAND', 'That word is not one of your cards.')
  }
  lockWord(ctx, drawer.team, command.wordId, 'drawer')
}

/**
 * The shared-word picker's drawer marks the card they are considering (or
 * clears it with null), so the other team's drawer can watch the choice
 * before it is locked in. Only in a shared-word round: with each team
 * picking its own word nobody else could see it.
 */
export function handleDraftHighlight(
  ctx: RoomContext,
  command: Command<'draft.highlight'>,
): void {
  const { drawer, teamRound } = requireOpenDraft(ctx, command.actorId)
  if (requireRound(ctx.state).wordPicker !== drawer.team) {
    reject('NOT_ALLOWED', 'Cards are only highlighted for a shared word.')
  }
  const wordId = command.wordId
  if (
    wordId !== null &&
    !teamRound.options.some((option) => option.wordId === wordId)
  ) {
    reject('BAD_COMMAND', 'That word is not one of your cards.')
  }
  if ((teamRound.highlightedWordId ?? null) === wordId) return
  updateTeamRound(ctx, drawer.team, (current) => ({
    ...current,
    highlightedWordId: wordId,
  }))
}

/**
 * Swaps one card for another of the same difficulty, excluding every live
 * card (both teams') and every word replaced earlier this round; refused
 * when no such word is left (tiny custom-only lists). "Seen it" goes to the
 * drawer's in-room avoid memory, "don't know it" to soft memory.
 */
export function handleDraftReplace(
  ctx: RoomContext,
  command: Command<'draft.replace'>,
): void {
  const { drawer, teamRound } = requireOpenDraft(ctx, command.actorId)
  if (!WORD_REPLACEMENT_REASONS.includes(command.reason)) {
    reject('BAD_COMMAND', 'Pick a reason for swapping the word.')
  }
  const allowance = ctx.state.settings.replacementsPerDrawer
  if (teamRound.replacements.length >= allowance) {
    reject(
      'NOT_ALLOWED',
      allowance === 0
        ? 'Word swaps are off in this room.'
        : 'You have used all your word swaps.',
    )
  }
  const index = teamRound.options.findIndex(
    (option) => option.wordId === command.wordId,
  )
  const replaced = teamRound.options[index]
  if (replaced === undefined) {
    reject('BAD_COMMAND', 'That word is not one of your cards.')
  }

  const round = requireRound(ctx.state)
  const opponent = round.teams[otherTeam(drawer.team)]
  const random = () => ctx.rng.next()
  const [replacement] = selectDraftWords(
    {
      pool: roomPool(ctx.state.settings),
      slots: [replaced.difficulty],
      drawer,
      teammates: wordAudience(
        ctx.state,
        drawer,
        round.wordPicker !== undefined,
      ),
      ownCards: teamRound.options,
      opponentCards: opponent.options,
      replacedWordIds: TEAM_IDS.flatMap((team) =>
        round.teams[team].replacements.map((entry) => entry.replacedWordId),
      ),
      wordMemory: ctx.state.wordMemory,
      // Never the other team's cards: one could be their locked answer.
      allowOpponentCards: false,
    },
    random,
  )
  if (replacement === undefined) {
    reject('NOT_ALLOWED', 'There are no other words left to swap in.')
  }

  recordOffers(ctx, [replacement.id])
  updateTeamRound(ctx, drawer.team, (current) => ({
    ...current,
    options: current.options.map((option, optionIndex) =>
      optionIndex === index ? toDraftOption(replacement) : option,
    ),
    // A swapped-out card is no longer the one being considered.
    ...(current.highlightedWordId === replaced.wordId
      ? { highlightedWordId: null }
      : {}),
    replacements: [
      ...current.replacements,
      {
        reason: command.reason,
        actorId: drawer.id,
        replacedWordId: replaced.wordId,
        replacementWordId: replacement.id,
        atMs: ctx.now,
      },
    ],
  }))
  updateMember(ctx, drawer.id, (member) => ({
    ...member,
    memory: rememberWords(
      member.memory,
      command.reason === 'seen-before' ? 'avoid' : 'soft',
      [replaced.wordId],
    ),
  }))
}

/**
 * A random card for a drawer who is not choosing (the deadline, or a bot):
 * one never drawn in this room when there is one, so the room only repeats
 * a word when every card left is a repeat.
 */
function automaticPick(
  ctx: RoomContext,
  teamRound: TeamRoundState,
): DraftOption {
  return ctx.rng.pick(automaticCandidates(ctx, teamRound))
}

/** The cards an automatic pick chooses among (see `automaticPick`). */
function automaticCandidates(
  ctx: RoomContext,
  teamRound: TeamRoundState,
): readonly DraftOption[] {
  const usedKeys = roomUsedKeys(
    roomPool(ctx.state.settings),
    ctx.state.wordMemory.usedWordIds,
  )
  const fresh = teamRound.options.filter(
    (option) => !drawnInRoom(usedKeys, option),
  )
  return fresh.length > 0 ? fresh : teamRound.options
}

/**
 * Draft deadline: every unchosen team with cards of its own gets a card (in
 * a shared-word round, only the picker; its card then goes to the other
 * team too). A shared-word picker who highlighted a card gets that one,
 * the card the other drawer watched them settle on; otherwise a random one.
 */
export function autoPickAndStartDrawing(ctx: RoomContext): void {
  for (const team of TEAM_IDS) {
    const round = requireRound(ctx.state)
    const teamRound = round.teams[team]
    if (teamRound.chosenWordId !== null || !picksOwnWord(round, team)) continue
    const highlighted = teamRound.options.find(
      (option) => option.wordId === teamRound.highlightedWordId,
    )
    const card = highlighted ?? automaticPick(ctx, teamRound)
    lockWord(ctx, team, card.wordId, 'auto')
  }
}

/** The bot's cards, while it is the drawer of a draft it still has to pick. */
function botOpenDraft(
  ctx: RoomContext,
  botId: string,
): { readonly bot: RoomMember; readonly teamRound: TeamRoundState } | null {
  if (ctx.state.phase !== 'word-draft') return null
  const bot = findActiveMember(ctx.state, botId)
  if (bot === undefined) return null
  const round = requireRound(ctx.state)
  const teamRound = round.teams[bot.team]
  if (teamRound.drawerId !== bot.id || teamRound.chosenWordId !== null) {
    return null
  }
  return picksOwnWord(round, bot.team) ? { bot, teamRound } : null
}

/**
 * A practice bot drawer picks one of its cards: the one it marked as the
 * shared word, otherwise one at random. A bot waiting for the other team's
 * shared pick has no cards and does nothing.
 */
export function botPickWord(ctx: RoomContext, botId: string): void {
  const draft = botOpenDraft(ctx, botId)
  if (draft === null) return
  const { bot, teamRound } = draft
  const considered = teamRound.options.find(
    (option) => option.wordId === teamRound.highlightedWordId,
  )
  const card = considered ?? automaticPick(ctx, teamRound)
  lockWord(ctx, bot.team, card.wordId, 'drawer')
}

/**
 * A practice bot picking the shared word marks a card it is considering (a
 * different one each time), so the other team's drawer watches a bot's
 * choice as they would a person's. The last card it marks is the one it
 * locks in.
 */
export function botHighlightWord(ctx: RoomContext, botId: string): void {
  const draft = botOpenDraft(ctx, botId)
  if (draft === null) return
  const { bot, teamRound } = draft
  if (requireRound(ctx.state).wordPicker !== bot.team) return
  // Each look moves to another card it could pick, so the watcher sees it.
  const candidates = automaticCandidates(ctx, teamRound)
  const others = candidates.filter(
    (option) => option.wordId !== teamRound.highlightedWordId,
  )
  const wordId = ctx.rng.pick(others.length > 0 ? others : candidates).wordId
  updateTeamRound(ctx, bot.team, (current) => ({
    ...current,
    highlightedWordId: wordId,
  }))
}
