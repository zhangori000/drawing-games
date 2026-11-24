import { z } from 'zod'

import {
  PROTOCOL_VERSION,
  commandIdSchema,
  roomCodeSchema,
  sequenceSchema,
  stringCappedBeforeAnyPatternRuns,
} from './shared'

const domainEventNameSchema = stringCappedBeforeAnyPatternRuns(128)
  .min(1)
  .regex(/^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/)

export const ackServerEventSchema = z.strictObject({
  type: z.literal('command.ack'),
  commandId: commandIdSchema,
  clientSeq: sequenceSchema.refine((value) => value > 0),
  status: z.enum(['applied', 'duplicate']),
})

export const snapshotServerEventSchema = z.strictObject({
  type: z.literal('room.snapshot'),
  state: z.json(),
})

export const domainServerEventSchema = z.strictObject({
  type: z.literal('domain.event'),
  name: domainEventNameSchema,
  payload: z.json(),
})

export const protocolErrorCodeSchema = z.enum([
  'BAD_COMMAND',
  'UNAUTHORIZED',
  'ROOM_NOT_FOUND',
  'ROOM_FULL',
  'NOT_ALLOWED',
  'STALE_CLIENT',
  'RATE_LIMITED',
  'INTERNAL',
])

export const errorServerEventSchema = z.strictObject({
  type: z.literal('protocol.error'),
  code: protocolErrorCodeSchema,
  message: z.string().min(1).max(512),
  retryable: z.boolean(),
  commandId: commandIdSchema.optional(),
  details: z.json().optional(),
})

export const rateLimitDetailsSchema = z.object({
  retryAfterMs: z.number().int().positive().max(3_600_000),
})

export const MAX_COMMAND_MESSAGE_BYTES = 64 * 1024

export const messageTooLargeDetailsSchema = z.object({
  reason: z.literal('message-too-large'),
  maxBytes: z.number().int().positive(),
})

export const serverEventSchema = z.discriminatedUnion('type', [
  ackServerEventSchema,
  snapshotServerEventSchema,
  domainServerEventSchema,
  errorServerEventSchema,
])

export const serverEventEnvelopeV1Schema = z.strictObject({
  version: z.literal(PROTOCOL_VERSION),
  roomCode: roomCodeSchema,
  roomSeq: sequenceSchema,
  serverTimeMs: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  event: serverEventSchema,
})

export type AckServerEvent = z.infer<typeof ackServerEventSchema>
export type SnapshotServerEvent = z.infer<typeof snapshotServerEventSchema>
export type DomainServerEvent = z.infer<typeof domainServerEventSchema>
export type ProtocolErrorCode = z.infer<typeof protocolErrorCodeSchema>
export type ErrorServerEvent = z.infer<typeof errorServerEventSchema>
export type RateLimitDetails = z.infer<typeof rateLimitDetailsSchema>
export type MessageTooLargeDetails = z.infer<
  typeof messageTooLargeDetailsSchema
>
export type ServerEvent = z.infer<typeof serverEventSchema>
export type ServerEventEnvelopeV1 = z.infer<typeof serverEventEnvelopeV1Schema>

export function parseServerEventEnvelopeV1(
  input: unknown,
): ServerEventEnvelopeV1 {
  return serverEventEnvelopeV1Schema.parse(input)
}
