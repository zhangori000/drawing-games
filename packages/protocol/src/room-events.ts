import { z } from 'zod'

import {
  drawingOperationSchema,
  normalizedPointSchema,
  strokeStyleSchema,
} from './drawing'
import { canvasIdSchema, strokeIdSchema } from './shared'

export const ROOM_DOMAIN_EVENT_NAMES = Object.freeze({
  sessionIssued: 'session.issued',
  canvasSnapshot: 'canvas.snapshot',
  canvasOps: 'canvas.ops',
  canvasPreview: 'canvas.preview',
  guessFeedback: 'guess.feedback',
} as const)

const teamSchema = z.enum(['A', 'B'])

export const sessionIssuedPayloadSchema = z.strictObject({
  memberId: z.string().min(1).max(64),
  resumeToken: z.string().min(16).max(256),
})

export const drawingDocumentSchema = z.strictObject({
  strokesById: z.record(
    strokeIdSchema,
    z.strictObject({
      id: strokeIdSchema,
      style: strokeStyleSchema,
      points: z.array(normalizedPointSchema).min(1),
    }),
  ),
  strokeOrder: z.array(strokeIdSchema),
})

export const canvasSnapshotPayloadSchema = z.strictObject({
  canvasId: canvasIdSchema,
  team: teamSchema,
  document: drawingDocumentSchema,
})

export const canvasOpsPayloadSchema = z.strictObject({
  canvasId: canvasIdSchema,
  team: teamSchema,
  ops: z.array(drawingOperationSchema).min(1).max(256),
})

export const canvasPreviewPayloadSchema = z.strictObject({
  canvasId: canvasIdSchema,
  team: teamSchema,
  cols: z.number().int().min(1).max(64),
  rows: z.number().int().min(1).max(64),
  cells: z
    .array(
      z
        .string()
        .regex(/^#[0-9a-fA-F]{6}$/)
        .nullable(),
    )
    .max(4096),
})

export const guessFeedbackPayloadSchema = z.strictObject({
  text: z.string().max(120),
  verdict: z.enum(['correct', 'close', 'partial', 'wrong']),
})

export type SessionIssuedPayload = z.infer<typeof sessionIssuedPayloadSchema>
export type DrawingDocumentPayload = z.infer<typeof drawingDocumentSchema>
export type CanvasSnapshotPayload = z.infer<typeof canvasSnapshotPayloadSchema>
export type CanvasOpsPayload = z.infer<typeof canvasOpsPayloadSchema>
export type CanvasPreviewPayload = z.infer<typeof canvasPreviewPayloadSchema>
export type GuessFeedbackPayload = z.infer<typeof guessFeedbackPayloadSchema>
