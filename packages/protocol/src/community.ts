import { z } from 'zod'

import { stringCappedBeforeAnyPatternRuns } from './shared'

/** Shared word packs: the public library other players can search and play. */

export const COMMUNITY_TOPICS = [
  'school',
  'books',
  'languages',
  'game-night',
  'fun',
] as const

export const COMMUNITY_SORTS = ['played', 'new', 'liked', 'trending'] as const

export const COMMUNITY_REPORT_REASONS = [
  'unkind',
  'not-for-kids',
  'spam',
  'other',
] as const

export const COMMUNITY_LIMITS = Object.freeze({
  minWords: 5,
  maxWords: 300,
  minTermLength: 2,
  maxTermLength: 32,
  maxDefinitionLength: 140,
  minTitleLength: 3,
  maxTitleLength: 60,
  maxDescriptionLength: 240,
  maxTopics: 3,
  maxQueryLength: 60,
  pageSize: 12,
  maxPackBytes: 96 * 1024,
  maxNoteLength: 240,
})

/** Cloudflare's documented maximum Turnstile token length. */
export const MAX_COMMUNITY_TURNSTILE_TOKEN_LENGTH = 2048

/**
 * The Turnstile token ("are you a person" check) a share, report or idea post
 * sends as `turnstileToken`. Optional in the schema: the server asks for it
 * only once the owner has set Turnstile up (ADR 0016).
 */
export const communityTurnstileTokenSchema = z
  .string()
  .min(1)
  .max(MAX_COMMUNITY_TURNSTILE_TOKEN_LENGTH)

/** The header that carries a pack's owner key, so it never sits in a URL or a log. */
export const COMMUNITY_OWNER_KEY_HEADER = 'X-Owner-Key'

/**
 * The emergency switch (COMMUNITY_WRITES_PAUSED): shares, edits, likes,
 * plays, reports and idea posts answer 503 with this code and message while
 * reads keep working.
 */
export const WRITES_PAUSED_CODE = 'WRITES_PAUSED'
export const WRITES_PAUSED_MESSAGE =
  'Posting, likes and reports are paused for a few minutes. Playing still works.'

const packId = stringCappedBeforeAnyPatternRuns(32).regex(
  /^[A-Za-z0-9_-]{8,32}$/,
)
const count = z.number().int().nonnegative()

export const communityWordSchema = z.strictObject({
  term: z
    .string()
    .min(COMMUNITY_LIMITS.minTermLength)
    .max(COMMUNITY_LIMITS.maxTermLength * 4),
  definition: z
    .string()
    .max(COMMUNITY_LIMITS.maxDefinitionLength * 4)
    .nullable(),
})

export const communityTopicSchema = z.enum(COMMUNITY_TOPICS)

export const communityPackDraftSchema = z.strictObject({
  title: z.string().max(COMMUNITY_LIMITS.maxTitleLength * 4),
  description: z.string().max(COMMUNITY_LIMITS.maxDescriptionLength * 4),
  topics: z.array(communityTopicSchema).max(COMMUNITY_LIMITS.maxTopics),
  kidFriendly: z.boolean(),
  showName: z.boolean(),
  words: z.array(communityWordSchema).max(COMMUNITY_LIMITS.maxWords),
})

export const communityPackSummarySchema = z.strictObject({
  id: packId,
  title: z.string(),
  description: z.string(),
  topics: z.array(communityTopicSchema),
  kidFriendly: z.boolean(),
  hasDefinitions: z.boolean(),
  maker: z.string().nullable(),
  wordCount: count,
  /** One per browser per day. */
  plays: count,
  /** One per browser. */
  likes: count,
  /**
   * Plays in the last 7 days, counting one per internet connection per day,
   * so inventing browser ids cannot push a pack up Trending.
   */
  playsThisWeek: count,
  createdAt: count,
  updatedAt: count,
})

export const communityPackSchema = communityPackSummarySchema.extend({
  words: z.array(communityWordSchema),
  likedByMe: z.boolean(),
  mine: z.boolean(),
  hidden: z.boolean(),
})

export const communityPackListSchema = z.strictObject({
  packs: z.array(communityPackSummarySchema),
  total: count,
  nextOffset: count.nullable(),
})

export const communityPublishedSchema = z.strictObject({
  pack: communityPackSchema,
  ownerKey: z.string().min(16).max(64),
})

export const communityLikeSchema = z.strictObject({
  likes: count,
  likedByMe: z.boolean(),
})

export const communityReportSchema = z.strictObject({
  reason: z.enum(COMMUNITY_REPORT_REASONS),
  note: z
    .string()
    .max(COMMUNITY_LIMITS.maxNoteLength * 4)
    .optional(),
  turnstileToken: communityTurnstileTokenSchema.optional(),
})

/** What a browser sends to share a pack. */
export const communityShareRequestSchema = z.object({
  draft: communityPackDraftSchema,
  turnstileToken: communityTurnstileTokenSchema.optional(),
})

export const communityReportedPackSchema = z.strictObject({
  pack: communityPackSummarySchema,
  hidden: z.boolean(),
  /** The maker changed it after the developer said it was fine: worth another look. */
  editedAfterRestore: z.boolean(),
  /** The newest reports only (at most 20); reportCount is how many there are in all. */
  reports: z.array(
    z.strictObject({
      reason: z.enum(COMMUNITY_REPORT_REASONS),
      note: z.string(),
      at: count,
    }),
  ),
  reportCount: count,
})

export const communityReportedListSchema = z.strictObject({
  packs: z.array(communityReportedPackSchema),
})

export type CommunityTopic = (typeof COMMUNITY_TOPICS)[number]
export type CommunitySort = (typeof COMMUNITY_SORTS)[number]
export type CommunityReportReason = (typeof COMMUNITY_REPORT_REASONS)[number]
export type CommunityWord = z.infer<typeof communityWordSchema>
export type CommunityPackDraft = z.infer<typeof communityPackDraftSchema>
export type CommunityPackSummary = z.infer<typeof communityPackSummarySchema>
export type CommunityPack = z.infer<typeof communityPackSchema>
export type CommunityPackList = z.infer<typeof communityPackListSchema>
export type CommunityPublished = z.infer<typeof communityPublishedSchema>
export type CommunityLike = z.infer<typeof communityLikeSchema>
export type CommunityReport = z.infer<typeof communityReportSchema>
export type CommunityShareRequest = z.infer<typeof communityShareRequestSchema>
export type CommunityReportedPack = z.infer<typeof communityReportedPackSchema>
export type CommunityReportedList = z.infer<typeof communityReportedListSchema>

export const communityPackEnvelopeSchema = z.object({
  pack: communityPackSchema,
})

/** A reply that only says the request worked. */
export const communityDoneSchema = z.object({})
