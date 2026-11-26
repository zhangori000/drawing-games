import { z } from 'zod'

import { stringCappedBeforeAnyPatternRuns } from './shared'

export const USAGE_LIMIT_NAMES = [
  'rowsWritten',
  'rowsRead',
  'doRequests',
  'workerRequests',
  'gbSeconds',
] as const

const amount = z.number().nonnegative()
const count = z.number().int().nonnegative()

export const usageAmountsSchema = z.strictObject({
  rowsWritten: amount,
  rowsRead: amount,
  doRequests: amount,
  workerRequests: amount,
  gbSeconds: amount,
})

export const usageTodaySchema = z.strictObject({
  day: stringCappedBeforeAnyPatternRuns(10).regex(/^\d{4}-\d{2}-\d{2}$/),
  resetsAtMs: count,
  matchesLeft: count,
  limitedBy: z.enum(USAGE_LIMIT_NAMES),
  matchesToday: count,
  matchesMeasured: count,
  socketMessages: count,
  socketMessagesPerRequest: z.number().int().positive(),
  used: usageAmountsSchema,
  limits: usageAmountsSchema,
  perMatch: usageAmountsSchema,
})

export const usageNoteSchema = z.object({
  matchesLeft: count,
  resetsAtMs: count,
})

export type UsageLimitName = (typeof USAGE_LIMIT_NAMES)[number]
export type UsageAmounts = z.infer<typeof usageAmountsSchema>
export type UsageToday = z.infer<typeof usageTodaySchema>
export type UsageNote = z.infer<typeof usageNoteSchema>
