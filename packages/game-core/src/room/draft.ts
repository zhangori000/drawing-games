import type { TeamId } from '../types'
import { otherTeam, TEAM_IDS, WORD_REPLACEMENT_REASONS } from '../types'
import type { RoomContext } from './context'
import { reject, requireRound, updateMember, updateTeamRound } from './context'
import { startDrawing } from './drawing'
import { findActiveMember, rememberWords } from './members'
import { teamName } from './team-names'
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
    const picker = teamName(ctx.state, otherTeam(drawer.team))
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

function automaticPick(
  ctx: RoomContext,
  teamRound: TeamRoundState,
): DraftOption {
  return ctx.rng.pick(automaticCandidates(ctx, teamRound))
}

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

export function botHighlightWord(ctx: RoomContext, botId: string): void {
  const draft = botOpenDraft(ctx, botId)
  if (draft === null) return
  const { bot, teamRound } = draft
  if (requireRound(ctx.state).wordPicker !== bot.team) return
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
