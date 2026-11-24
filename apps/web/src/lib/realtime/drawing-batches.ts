import type {
  AppendStrokeAction,
  DrawingAction,
} from '@drawing-games/drawing-model'
import {
  MAX_DRAWING_OPERATIONS_PER_BATCH,
  MAX_POINTS_PER_APPEND,
} from '@drawing-games/protocol'

import { MAX_CLIENT_MESSAGE_BYTES, utf8ByteLength } from './message-size'

export const MAX_DRAWING_BATCH_BYTES = 48 * 1024

export const DRAWING_ENVELOPE_HEADROOM_BYTES =
  MAX_CLIENT_MESSAGE_BYTES - MAX_DRAWING_BATCH_BYTES

export interface BatchLimits {
  readonly maxOps?: number
  readonly maxBytes?: number
}

export function planDrawingBatches(
  ops: readonly DrawingAction[],
  limits: BatchLimits = {},
): DrawingAction[][] {
  return packBatches(splitAppends(coalesceAppends(ops)), limits)
}

export function coalesceAppends(
  ops: readonly DrawingAction[],
): DrawingAction[] {
  const merged: DrawingAction[] = []
  for (const op of ops) {
    const previous = merged.at(-1)
    if (
      op.type === 'stroke.append' &&
      previous?.type === 'stroke.append' &&
      previous.strokeId === op.strokeId &&
      previous.startPointIndex + previous.points.length === op.startPointIndex
    ) {
      merged[merged.length - 1] = {
        ...previous,
        points: [...previous.points, ...op.points],
      }
      continue
    }
    merged.push(op)
  }
  return merged
}

export function splitAppends(
  ops: readonly DrawingAction[],
  maxPoints: number = MAX_POINTS_PER_APPEND,
): DrawingAction[] {
  const result: DrawingAction[] = []
  for (const op of ops) {
    if (op.type !== 'stroke.append' || op.points.length <= maxPoints) {
      result.push(op)
      continue
    }
    for (let offset = 0; offset < op.points.length; offset += maxPoints) {
      result.push(appendSlice(op, offset, offset + maxPoints))
    }
  }
  return result
}

export function packBatches(
  ops: readonly DrawingAction[],
  limits: BatchLimits = {},
): DrawingAction[][] {
  const maxOps = Math.max(1, limits.maxOps ?? MAX_DRAWING_OPERATIONS_PER_BATCH)
  const maxBytes = limits.maxBytes ?? MAX_DRAWING_BATCH_BYTES
  const batches: DrawingAction[][] = []
  let current: DrawingAction[] = []
  let currentBytes = 2

  for (const op of ops) {
    for (const piece of fitOpToBudget(op, maxBytes)) {
      const size = encodedOpBytes(piece)
      const full =
        current.length >= maxOps ||
        (current.length > 0 && currentBytes + 1 + size > maxBytes)
      if (full) {
        batches.push(current)
        current = []
        currentBytes = 2
      }
      currentBytes += size + (current.length > 0 ? 1 : 0)
      current.push(piece)
    }
  }
  if (current.length > 0) batches.push(current)
  return batches
}

export function encodedOpBytes(op: DrawingAction): number {
  return utf8ByteLength(JSON.stringify(op))
}

export function encodedBatchBytes(ops: readonly DrawingAction[]): number {
  return utf8ByteLength(JSON.stringify(ops))
}

function fitOpToBudget(op: DrawingAction, maxBytes: number): DrawingAction[] {
  if (encodedOpBytes(op) + 2 <= maxBytes) return [op]
  if (op.type !== 'stroke.append' || op.points.length < 2) return [op]
  const middle = Math.ceil(op.points.length / 2)
  return [
    ...fitOpToBudget(appendSlice(op, 0, middle), maxBytes),
    ...fitOpToBudget(appendSlice(op, middle, op.points.length), maxBytes),
  ]
}

function appendSlice(
  op: AppendStrokeAction,
  start: number,
  end: number,
): AppendStrokeAction {
  return {
    type: 'stroke.append',
    strokeId: op.strokeId,
    startPointIndex: op.startPointIndex + start,
    points: op.points.slice(start, end),
  }
}
