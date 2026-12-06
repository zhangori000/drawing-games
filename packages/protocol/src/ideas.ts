import { z } from 'zod'

import { communityTurnstileTokenSchema } from './community'
import { stringCappedBeforeAnyPatternRuns } from './shared'

/** The idea board contract: ideas, likes, comments and merges. */
export const IDEA_STATUSES = [
  'posted',
  'planned',
  'building',
  'shipped',
  'declined',
] as const

export type IdeaStatus = (typeof IDEA_STATUSES)[number]

export const IDEA_TOPICS = [
  'words',
  'drawing',
  'rooms',
  'modes',
  'accounts',
  'stats',
  'other',
] as const

export const IDEA_SORTS = ['liked', 'new'] as const

export const IDEA_MATCH_STRENGTHS = ['strong', 'likely', 'maybe'] as const

export const IDEA_ERROR_CODES = [
  'INVALID_INPUT',
  'UNKIND',
  'DEVICE_NEEDED',
  'SIGN_IN_NEEDED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'TOO_MANY',
  'RATE_LIMITED',
  'UNAVAILABLE',
  /** Finish Cloudflare's "are you a person" check and send its token. */
  'TURNSTILE_REQUIRED',
  /** The emergency switch is on: posting waits, reading still works. */
  'WRITES_PAUSED',
] as const

export const IDEA_LIMITS = Object.freeze({
  minTitleLength: 4,
  maxTitleLength: 80,
  maxDetailsLength: 600,
  minCommentLength: 2,
  maxCommentLength: 400,
  maxNoteLength: 200,
  pageSize: 10,
  commentPageSize: 10,
  suggestionPageSize: 10,
  maxSimilar: 3,
  maxMergedShown: 20,
  minDraftLengthForSimilar: 3,
  maxIdeasPerBrowserPerDay: 5,
  maxCommentsPerBrowserPerDay: 30,
  /** Browser ids are free to invent, so each internet connection has its own cap. */
  maxIdeasPerNetworkPerDay: 10,
  maxCommentsPerNetworkPerDay: 60,
})

const RAW_TEXT_ALLOWANCE = 4

export const ideaIdSchema = stringCappedBeforeAnyPatternRuns(32).regex(
  /^[A-Za-z0-9_-]{12,32}$/,
)
const count = z.number().int().nonnegative()

export const ideaStatusSchema = z.enum(IDEA_STATUSES)
export const ideaTopicSchema = z.enum(IDEA_TOPICS)
export const ideaSortSchema = z.enum(IDEA_SORTS)

/**
 * What a browser sends to post an idea. The browser picks the id, so sending
 * the same post twice (a retry) makes one idea, not two.
 */
export const ideaDraftSchema = z.strictObject({
  id: ideaIdSchema,
  title: z.string().max(IDEA_LIMITS.maxTitleLength * RAW_TEXT_ALLOWANCE),
  details: z.string().max(IDEA_LIMITS.maxDetailsLength * RAW_TEXT_ALLOWANCE),
  topic: ideaTopicSchema,
  showName: z.boolean(),
  /** Cloudflare Turnstile's token, sent once the site has Turnstile set up. */
  turnstileToken: communityTurnstileTokenSchema.optional(),
})

export const ideaSimilarRequestSchema = z.strictObject({
  title: z.string().max(IDEA_LIMITS.maxTitleLength * RAW_TEXT_ALLOWANCE),
  details: z
    .string()
    .max(IDEA_LIMITS.maxDetailsLength * RAW_TEXT_ALLOWANCE)
    .optional(),
})

export const ideaSchema = z.strictObject({
  id: ideaIdSchema,
  title: z.string(),
  details: z.string(),
  topic: ideaTopicSchema,
  status: ideaStatusSchema,
  /** The poster's username, or null for an anonymous player. */
  author: z.string().nullable(),
  /**
   * Likes on this idea, one per browser, counting the ideas merged into it.
   * "Most liked" sorts by how many internet connections liked it, so invented
   * browser ids cannot push an idea up.
   */
  likes: count,
  comments: count,
  createdAt: count,
  likedByMe: z.boolean(),
  mine: z.boolean(),
  hidden: z.boolean(),
})

export const ideaListSchema = z.strictObject({
  ideas: z.array(ideaSchema),
  total: count,
  nextOffset: count.nullable(),
})

export const ideaSimilarListSchema = z.strictObject({
  ideas: z.array(ideaSchema),
})

export const ideaCommentDraftSchema = z.strictObject({
  id: ideaIdSchema,
  text: z.string().max(IDEA_LIMITS.maxCommentLength * RAW_TEXT_ALLOWANCE),
  showName: z.boolean(),
  /** Only the developer may set this: the reply shows "Builds Dual Draw". */
  asDeveloper: z.boolean().optional(),
})

export const ideaCommentSchema = z.strictObject({
  id: ideaIdSchema,
  text: z.string(),
  author: z.string().nullable(),
  developer: z.boolean(),
  createdAt: count,
  mine: z.boolean(),
  hidden: z.boolean(),
})

export const ideaCommentListSchema = z.strictObject({
  comments: z.array(ideaCommentSchema),
  total: count,
  nextOffset: count.nullable(),
})

export const ideaStatusChangeSchema = z.strictObject({
  status: ideaStatusSchema,
  at: count,
  note: z.string(),
})

export const ideaMergedSchema = z.strictObject({
  id: ideaIdSchema,
  title: z.string(),
  author: z.string().nullable(),
  createdAt: count,
  likes: count,
})

export const ideaPageSchema = z.strictObject({
  idea: ideaSchema,
  /** Likes given to this idea itself, without the merged ones. */
  ownLikes: count,
  history: z.array(ideaStatusChangeSchema),
  merged: z.array(ideaMergedSchema),
  comments: ideaCommentListSchema,
})

/** The idea was merged into another one: show that one instead. */
export const ideaMovedSchema = z.strictObject({ movedTo: ideaIdSchema })

export const ideaLookupSchema = z.union([ideaPageSchema, ideaMovedSchema])

export const ideaLikeRequestSchema = z.strictObject({ liked: z.boolean() })

export const ideaLikeSchema = z.strictObject({
  id: ideaIdSchema,
  likes: count,
  likedByMe: z.boolean(),
})

export const ideaStatusRequestSchema = z.strictObject({
  status: ideaStatusSchema,
  note: z.string().max(IDEA_LIMITS.maxNoteLength * RAW_TEXT_ALLOWANCE),
})

export const ideaHiddenRequestSchema = z.strictObject({ hidden: z.boolean() })

export const ideaPairRequestSchema = z.strictObject({
  a: ideaIdSchema,
  b: ideaIdSchema,
})

export const ideaApartRequestSchema = ideaPairRequestSchema.extend({
  apart: z.boolean(),
})

export const ideaUnmergeRequestSchema = z.strictObject({ id: ideaIdSchema })

export const ideaMergeResultSchema = z.strictObject({
  keptId: ideaIdSchema,
  mergedId: ideaIdSchema,
})

export const ideaSuggestionSchema = z.strictObject({
  /** The idea with more likes: a merge keeps this one. */
  keep: ideaSchema,
  merge: ideaSchema,
  score: z.number().min(0).max(1),
  strength: z.enum(IDEA_MATCH_STRENGTHS),
})

export const ideaSuggestionListSchema = z.strictObject({
  pairs: z.array(ideaSuggestionSchema),
  total: count,
  nextOffset: count.nullable(),
})

export const ideaErrorSchema = z.object({
  error: z.string(),
  code: z.enum(IDEA_ERROR_CODES),
  retryAfterMs: count.optional(),
})

/** A title as it is stored: one line, single spaces, no spaces at the ends. */
export function cleanIdeaTitle(text: string): string {
  return text.normalize('NFC').replace(/\s+/g, ' ').trim()
}

/**
 * Details and comments as they are stored: spaces tidied on each line and at
 * most one empty line in a row.
 */
export function cleanIdeaText(text: string): string {
  return text
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[^\S\n]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export type IdeaTopic = (typeof IDEA_TOPICS)[number]
export type IdeaSort = (typeof IDEA_SORTS)[number]
export type IdeaMatchStrength = (typeof IDEA_MATCH_STRENGTHS)[number]
export type IdeaErrorCode = (typeof IDEA_ERROR_CODES)[number]
export type IdeaDraft = z.infer<typeof ideaDraftSchema>
export type IdeaSimilarRequest = z.infer<typeof ideaSimilarRequestSchema>
export type Idea = z.infer<typeof ideaSchema>
export type IdeaList = z.infer<typeof ideaListSchema>
export type IdeaSimilarList = z.infer<typeof ideaSimilarListSchema>
export type IdeaCommentDraft = z.infer<typeof ideaCommentDraftSchema>
export type IdeaComment = z.infer<typeof ideaCommentSchema>
export type IdeaCommentList = z.infer<typeof ideaCommentListSchema>
export type IdeaStatusChange = z.infer<typeof ideaStatusChangeSchema>
export type IdeaMerged = z.infer<typeof ideaMergedSchema>
export type IdeaPage = z.infer<typeof ideaPageSchema>
export type IdeaMoved = z.infer<typeof ideaMovedSchema>
export type IdeaLookup = z.infer<typeof ideaLookupSchema>
export type IdeaLike = z.infer<typeof ideaLikeSchema>
export type IdeaStatusRequest = z.infer<typeof ideaStatusRequestSchema>
export type IdeaMergeResult = z.infer<typeof ideaMergeResultSchema>
export type IdeaSuggestion = z.infer<typeof ideaSuggestionSchema>
export type IdeaSuggestionList = z.infer<typeof ideaSuggestionListSchema>
export type IdeaError = z.infer<typeof ideaErrorSchema>
