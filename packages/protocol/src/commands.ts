import { z } from 'zod'

import {
  MAX_DRAWING_OPERATIONS_PER_BATCH,
  drawingOperationSchema,
} from './drawing'
import {
  MAX_UTF16_UNITS_PER_CODE_POINT,
  PROTOCOL_VERSION,
  canvasIdSchema,
  codePointCount,
  commandIdSchema,
  displayNameSchema,
  roomCodeSchema,
  sequenceSchema,
  sessionIdSchema,
  stringCappedBeforeAnyPatternRuns,
} from './shared'

const optionIdSchema = stringCappedBeforeAnyPatternRuns(160)
  .min(1)
  .regex(/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)?$/)

export const MAX_CUSTOM_WORD_LENGTH = 32

export const MAX_ROOM_PACK_IDS = 64

const DIFFICULTY_TAG_SEPARATOR = '|'
const DIFFICULTY_TAGS: ReadonlySet<string> = new Set(['easy', 'medium', 'hard'])
const LONGEST_DIFFICULTY_TAG_LENGTH = `${DIFFICULTY_TAG_SEPARATOR}medium`.length
const SPACES_TOLERATED_AROUND_A_CUSTOM_WORD_AND_ITS_TAG = 16

export const MAX_CUSTOM_DEFINITION_LENGTH = 140

export const MAX_CUSTOM_WORD_ENTRY_LENGTH =
  MAX_CUSTOM_WORD_LENGTH * MAX_UTF16_UNITS_PER_CODE_POINT +
  LONGEST_DIFFICULTY_TAG_LENGTH +
  DIFFICULTY_TAG_SEPARATOR.length +
  MAX_CUSTOM_DEFINITION_LENGTH * MAX_UTF16_UNITS_PER_CODE_POINT +
  SPACES_TOLERATED_AROUND_A_CUSTOM_WORD_AND_ITS_TAG

function customWordFitsLimits(entry: string): boolean {
  const parts = entry.split(DIFFICULTY_TAG_SEPARATOR)
  if (parts.length < 3) {
    const separatorAt = entry.lastIndexOf(DIFFICULTY_TAG_SEPARATOR)
    const tag =
      separatorAt === -1
        ? ''
        : entry
            .slice(separatorAt + 1)
            .trim()
            .toLowerCase()
    const term = DIFFICULTY_TAGS.has(tag)
      ? entry.slice(0, separatorAt).trimEnd()
      : entry
    return codePointCount(term) <= MAX_CUSTOM_WORD_LENGTH
  }
  const [term = '', tag = '', ...rest] = parts
  const cleanTag = tag.trim().toLowerCase()
  if (cleanTag !== '' && !DIFFICULTY_TAGS.has(cleanTag)) return false
  return (
    codePointCount(term.trim()) <= MAX_CUSTOM_WORD_LENGTH &&
    codePointCount(rest.join(DIFFICULTY_TAG_SEPARATOR).trim()) <=
      MAX_CUSTOM_DEFINITION_LENGTH
  )
}

const customWordSchema = stringCappedBeforeAnyPatternRuns(
  MAX_CUSTOM_WORD_ENTRY_LENGTH,
)
  .trim()
  .min(1)
  .refine(customWordFitsLimits, {
    message: `Custom words are at most ${MAX_CUSTOM_WORD_LENGTH} characters, with definitions up to ${MAX_CUSTOM_DEFINITION_LENGTH}.`,
  })

const opaqueTokenSchema = stringCappedBeforeAnyPatternRuns(256)
  .min(16)
  .regex(/^[A-Za-z0-9_.-]+$/)

const wordIdSchema = stringCappedBeforeAnyPatternRuns(160)
  .min(1)
  .regex(/^[a-z0-9-]+\/[a-z0-9-]+$/)

const memberIdSchema = stringCappedBeforeAnyPatternRuns(64)
  .min(1)
  .regex(/^[A-Za-z0-9_-]+$/)

export const teamIdSchema = z.enum(['A', 'B'])

export const recentWordIdsSchema = z.array(wordIdSchema).max(300)

export const resumeCommandSchema = z.strictObject({
  type: z.literal('room.resume'),
  resumeToken: opaqueTokenSchema.optional(),
  accountToken: opaqueTokenSchema.optional(),
})

export const joinCommandSchema = z.strictObject({
  type: z.literal('room.join'),
  displayName: displayNameSchema,
  accountToken: opaqueTokenSchema.optional(),
  recentWordIds: recentWordIdsSchema.optional(),
  recentAvoidIds: recentWordIdsSchema.optional(),
  team: teamIdSchema.optional(),
})

export const leaveCommandSchema = z.strictObject({
  type: z.literal('room.leave'),
})

export const accountLinkCommandSchema = z.strictObject({
  type: z.literal('account.link'),
  accountToken: opaqueTokenSchema.nullable(),
})

export const renameCommandSchema = z.strictObject({
  type: z.literal('member.rename'),
  displayName: displayNameSchema,
})

export const lobbyTeamCommandSchema = z.strictObject({
  type: z.literal('lobby.team'),
  team: teamIdSchema,
  memberId: memberIdSchema.optional(),
})

export const lobbyShuffleCommandSchema = z.strictObject({
  type: z.literal('lobby.shuffle'),
})

export const lobbyReadyCommandSchema = z.strictObject({
  type: z.literal('lobby.ready'),
  ready: z.boolean(),
})

export const ROUND_MODE_IDS = ['normal', 'frenzy'] as const

export const roundModeSchema = z.enum(ROUND_MODE_IDS)

export const roomSettingsPatchSchema = z.strictObject({
  rounds: z.number().int().min(1).max(32).optional(),
  drawingSeconds: z.number().int().min(10).max(600).optional(),
  wordDraftSeconds: z.number().int().min(5).max(120).optional(),
  roundResultsSeconds: z.number().int().min(1).max(120).optional(),
  wordChoiceCount: z.number().int().min(1).max(10).optional(),
  replacementsPerDrawer: z.number().int().min(0).max(10).optional(),
  sharedWord: z.boolean().optional(),
  sharedWordPicker: z.enum(['trailing', 'alternate', 'leading']).optional(),
  opponentDraftVisibility: z
    .enum(['options-and-actions', 'actions-only', 'hidden'])
    .optional(),
  wordLengthMode: z.enum(['hidden-vote', 'shown', 'hidden']).optional(),
  hintUnlockSeconds: z.number().int().min(0).max(600).optional(),
  hintCost: z.number().int().min(0).max(1000).optional(),
  difficultyMix: z.enum(['balanced', 'easy', 'mixed', 'hard']).optional(),
  packIds: z
    .array(
      stringCappedBeforeAnyPatternRuns(64)
        .min(1)
        .regex(/^[a-z0-9-]+$/),
    )
    .max(MAX_ROOM_PACK_IDS)
    .optional(),
  customWords: z.array(customWordSchema).max(300).optional(),
  customWordsMode: z.enum(['mix', 'only']).optional(),
  categoryHint: z.boolean().optional(),
  showdown: z.boolean().optional(),
  showdownSeconds: z.number().int().min(10).max(600).optional(),
  roundModes: z
    .array(roundModeSchema)
    .min(1)
    .max(ROUND_MODE_IDS.length)
    .refine((modes) => new Set(modes).size === modes.length, {
      message: 'Each mode can be listed once.',
    })
    .optional(),
  frenzySeconds: z.number().int().min(10).max(600).optional(),
})

export const lobbySettingsCommandSchema = z.strictObject({
  type: z.literal('lobby.settings'),
  patch: roomSettingsPatchSchema,
})

export const lobbyAddBotCommandSchema = z.strictObject({
  type: z.literal('lobby.bot.add'),
  team: teamIdSchema,
})

export const lobbyRemoveMemberCommandSchema = z.strictObject({
  type: z.literal('lobby.member.remove'),
  memberId: memberIdSchema,
})

/** Blank resets the team to its default name; the room cleans and caps it. */
export const lobbyTeamNameCommandSchema = z.strictObject({
  type: z.literal('lobby.team-name'),
  team: teamIdSchema,
  name: stringCappedBeforeAnyPatternRuns(80),
})

export const lobbySetHostCommandSchema = z.strictObject({
  type: z.literal('lobby.host'),
  memberId: memberIdSchema,
})

export const matchStartCommandSchema = z.strictObject({
  type: z.literal('match.start'),
})

export const roundContinueCommandSchema = z.strictObject({
  type: z.literal('round.continue'),
})

export const devSkipPhaseCommandSchema = z.strictObject({
  type: z.literal('dev.skip-phase'),
  outcome: z.enum(['win', 'lose']).optional(),
})

export const draftSelectCommandSchema = z.strictObject({
  type: z.literal('draft.select'),
  optionId: optionIdSchema,
})

export const draftSeenCommandSchema = z.strictObject({
  type: z.literal('draft.seen'),
  optionId: optionIdSchema,
})

export const draftHighlightCommandSchema = z.strictObject({
  type: z.literal('draft.highlight'),
  optionId: optionIdSchema.nullable(),
})

export const draftReplacementReasonSchema = z.enum([
  'seen-before',
  'unknown-definition',
])

export const draftReplaceCommandSchema = z.strictObject({
  type: z.literal('draft.replace'),
  optionId: optionIdSchema,
  reason: draftReplacementReasonSchema,
})

export const guessCommandSchema = z.strictObject({
  type: z.literal('guess.submit'),
  text: z.string().trim().min(1).max(120),
})

export const hintCommandSchema = z.strictObject({
  type: z.literal('hint.vote'),
  hint: z.literal('word-length'),
  approve: z.boolean(),
})

export const drawingBatchCommandSchema = z.strictObject({
  type: z.literal('drawing.batch'),
  canvasId: canvasIdSchema.optional(),
  operations: z
    .array(drawingOperationSchema)
    .min(1)
    .max(MAX_DRAWING_OPERATIONS_PER_BATCH),
})

export const frenzySkipCommandSchema = z.strictObject({
  type: z.literal('frenzy.skip'),
  canvasId: canvasIdSchema,
})

export const canvasSyncCommandSchema = z.strictObject({
  type: z.literal('canvas.sync'),
})

export const surrenderCommandSchema = z.strictObject({
  type: z.literal('surrender.vote'),
  approve: z.boolean(),
})

export const rematchCommandSchema = z.strictObject({
  type: z.literal('rematch.vote'),
  mode: z.enum(['same-settings', 'change-settings', 'decline']),
})

export const clientCommandSchema = z.discriminatedUnion('type', [
  resumeCommandSchema,
  joinCommandSchema,
  leaveCommandSchema,
  accountLinkCommandSchema,
  renameCommandSchema,
  lobbyTeamCommandSchema,
  lobbyShuffleCommandSchema,
  lobbyReadyCommandSchema,
  lobbySettingsCommandSchema,
  lobbyAddBotCommandSchema,
  lobbyRemoveMemberCommandSchema,
  lobbySetHostCommandSchema,
  lobbyTeamNameCommandSchema,
  matchStartCommandSchema,
  roundContinueCommandSchema,
  devSkipPhaseCommandSchema,
  draftSelectCommandSchema,
  draftSeenCommandSchema,
  draftReplaceCommandSchema,
  draftHighlightCommandSchema,
  guessCommandSchema,
  hintCommandSchema,
  drawingBatchCommandSchema,
  frenzySkipCommandSchema,
  canvasSyncCommandSchema,
  surrenderCommandSchema,
  rematchCommandSchema,
])

export const commandEnvelopeV1Schema = z.strictObject({
  version: z.literal(PROTOCOL_VERSION),
  commandId: commandIdSchema,
  sessionId: sessionIdSchema,
  roomCode: roomCodeSchema,
  clientSeq: sequenceSchema.refine((value) => value > 0, {
    message: 'clientSeq must start at 1',
  }),
  lastRoomSeq: sequenceSchema,
  command: clientCommandSchema,
})

export type ResumeCommand = z.infer<typeof resumeCommandSchema>
export type JoinCommand = z.infer<typeof joinCommandSchema>
export type AccountLinkCommand = z.infer<typeof accountLinkCommandSchema>
export type LobbyTeamCommand = z.infer<typeof lobbyTeamCommandSchema>
export type RoomSettingsPatch = z.infer<typeof roomSettingsPatchSchema>
export type LobbyAddBotCommand = z.infer<typeof lobbyAddBotCommandSchema>
export type LobbyRemoveMemberCommand = z.infer<
  typeof lobbyRemoveMemberCommandSchema
>
export type RoundContinueCommand = z.infer<typeof roundContinueCommandSchema>
export type DevSkipPhaseCommand = z.infer<typeof devSkipPhaseCommandSchema>
export type DraftSelectCommand = z.infer<typeof draftSelectCommandSchema>
export type DraftSeenCommand = z.infer<typeof draftSeenCommandSchema>
export type DraftReplacementReason = z.infer<
  typeof draftReplacementReasonSchema
>
export type DraftReplaceCommand = z.infer<typeof draftReplaceCommandSchema>
export type DraftHighlightCommand = z.infer<typeof draftHighlightCommandSchema>
export type GuessCommand = z.infer<typeof guessCommandSchema>
export type HintCommand = z.infer<typeof hintCommandSchema>
export type DrawingBatchCommand = z.infer<typeof drawingBatchCommandSchema>
export type FrenzySkipCommand = z.infer<typeof frenzySkipCommandSchema>
export type RoundModeId = z.infer<typeof roundModeSchema>
export type RematchCommand = z.infer<typeof rematchCommandSchema>
export type ClientCommand = z.infer<typeof clientCommandSchema>
export type CommandEnvelopeV1 = z.infer<typeof commandEnvelopeV1Schema>

export function parseCommandEnvelopeV1(input: unknown): CommandEnvelopeV1 {
  return commandEnvelopeV1Schema.parse(input)
}
