import {
  createDrawingState,
  drawingReducer,
  type DrawingAction,
  type DrawingDocument,
  type DrawingState,
} from '@drawing-games/drawing-model'
import type { CanvasPreviewPayload } from '@drawing-games/protocol'

import { browserTimers } from './browser-adapters'
import { isRoomCommandError } from './command-error'
import type { TimerApi } from './connection-types'
import { planDrawingBatches } from './drawing-batches'

export const DRAWING_FLUSH_INTERVAL_MS = 50

export interface CanvasStoreOptions {
  readonly sendBatch: (
    canvasId: string,
    ops: readonly DrawingAction[],
  ) => Promise<unknown>
  readonly canSend?: () => boolean
  readonly requestResync?: () => void
  readonly flushIntervalMs?: number
  readonly retryIntervalMs?: number
  readonly timers?: TimerApi
}

interface CanvasEntry {
  state: DrawingState
  queued: DrawingAction[]
  readonly inFlight: Map<number, readonly DrawingAction[]>
  readonly ownStrokeIds: Set<string>
  historyResetPending: boolean
  preview: CanvasPreviewPayload | null
  readonly listeners: Set<() => void>
}

const EMPTY_STATE = createDrawingState()

export class CanvasStore {
  private readonly entries = new Map<string, CanvasEntry>()
  private readonly options: CanvasStoreOptions
  private readonly timers: TimerApi
  private flushTimer: unknown = null
  private nextBatchId = 1

  constructor(options: CanvasStoreOptions) {
    this.options = options
    this.timers = options.timers ?? browserTimers
  }

  getSnapshot = (canvasId: string): DrawingState =>
    this.entries.get(canvasId)?.state ?? EMPTY_STATE

  getPreview = (canvasId: string): CanvasPreviewPayload | null =>
    this.entries.get(canvasId)?.preview ?? null

  subscribe = (canvasId: string, listener: () => void): (() => void) => {
    const entry = this.entry(canvasId)
    entry.listeners.add(listener)
    return () => entry.listeners.delete(listener)
  }

  hasUnsentOps(canvasId?: string): boolean {
    const entries =
      canvasId === undefined
        ? [...this.entries.values()]
        : [this.entries.get(canvasId)].filter(
            (entry): entry is CanvasEntry => entry !== undefined,
          )
    return entries.some(
      (entry) => entry.queued.length > 0 || entry.inFlight.size > 0,
    )
  }

  ownUnfinishedStrokeIds(canvasId: string): readonly string[] {
    return [...(this.entries.get(canvasId)?.ownStrokeIds ?? [])]
  }

  applySnapshot(canvasId: string, document: DrawingDocument): void {
    const entry = this.entry(canvasId)
    let next = createDrawingState({ document })
    for (const ops of entry.inFlight.values()) next = applyOps(next, ops)
    next = applyOps(next, entry.queued)
    next = carryOwnInProgress(next, entry.state, entry.ownStrokeIds)
    const resetHistory = entry.historyResetPending
    entry.historyResetPending = false

    if (!sameDocument(next.document, entry.state.document)) {
      this.setState(entry, next)
      return
    }
    if (resetHistory) {
      this.setState(entry, { ...next, document: entry.state.document })
      return
    }
    if (sameIds(next.inProgressOrder, entry.state.inProgressOrder)) return

    this.setState(entry, {
      ...next,
      document: entry.state.document,
      history: entry.state.history,
    })
  }

  resetHistoryAtNextSnapshot(canvasId: string): void {
    this.entry(canvasId).historyResetPending = true
  }

  applyRemoteOps(canvasId: string, ops: readonly DrawingAction[]): void {
    const entry = this.entry(canvasId)
    this.setState(entry, applyOps(entry.state, ops))
  }

  setPreview(preview: CanvasPreviewPayload): void {
    const entry = this.entry(preview.canvasId)
    entry.preview = preview
    this.notify(entry)
  }

  queueLocalOps(canvasId: string, ops: readonly DrawingAction[]): void {
    if (ops.length === 0) return
    const entry = this.entry(canvasId)
    for (const op of ops) {
      if (op.type === 'stroke.begin') entry.ownStrokeIds.add(op.strokeId)
    }
    entry.queued.push(...ops)
    this.setState(entry, applyOps(entry.state, ops))
    this.scheduleFlush(
      this.options.flushIntervalMs ?? DRAWING_FLUSH_INTERVAL_MS,
    )
  }

  flush(): void {
    this.clearFlushTimer()
    const canSend = this.options.canSend?.() ?? true
    for (const [canvasId, entry] of this.entries) {
      if (entry.queued.length === 0) continue
      if (!canSend) continue
      const ops = entry.queued
      entry.queued = []
      for (const batch of planDrawingBatches(ops))
        this.sendBatch(canvasId, entry, batch)
    }
    if (!canSend && this.hasQueuedOps()) {
      this.scheduleFlush(this.options.retryIntervalMs ?? 100)
    }
  }

  dispose(): void {
    this.clearFlushTimer()
  }

  private sendBatch(
    canvasId: string,
    entry: CanvasEntry,
    batch: readonly DrawingAction[],
  ): void {
    const batchId = this.nextBatchId
    this.nextBatchId += 1
    entry.inFlight.set(batchId, batch)
    const settle = () => {
      entry.inFlight.delete(batchId)
    }
    this.options.sendBatch(canvasId, batch).then(settle, (error: unknown) => {
      settle()
      if (isRoomCommandError(error) && error.code === 'TOO_LARGE') {
        this.options.requestResync?.()
      }
    })
  }

  private hasQueuedOps(): boolean {
    for (const entry of this.entries.values()) {
      if (entry.queued.length > 0) return true
    }
    return false
  }

  private scheduleFlush(delayMs: number): void {
    if (this.flushTimer !== null) return
    this.flushTimer = this.timers.setTimeout(() => {
      this.flushTimer = null
      this.flush()
    }, delayMs)
  }

  private clearFlushTimer(): void {
    if (this.flushTimer === null) return
    this.timers.clearTimeout(this.flushTimer)
    this.flushTimer = null
  }

  private entry(canvasId: string): CanvasEntry {
    let entry = this.entries.get(canvasId)
    if (!entry) {
      entry = {
        state: EMPTY_STATE,
        queued: [],
        inFlight: new Map(),
        ownStrokeIds: new Set(),
        historyResetPending: false,
        preview: null,
        listeners: new Set(),
      }
      this.entries.set(canvasId, entry)
    }
    return entry
  }

  private setState(entry: CanvasEntry, state: DrawingState): void {
    forgetStrokesNoLongerInProgress(entry.ownStrokeIds, state)
    if (state === entry.state) return
    entry.state = state
    this.notify(entry)
  }

  private notify(entry: CanvasEntry): void {
    for (const listener of [...entry.listeners]) listener()
  }
}

function applyOps(
  state: DrawingState,
  ops: readonly DrawingAction[],
): DrawingState {
  let next = state
  for (const op of ops) next = drawingReducer(next, op)
  return next
}

function sameDocument(a: DrawingDocument, b: DrawingDocument): boolean {
  if (a === b) return true
  if (a.strokeOrder.length !== b.strokeOrder.length) return false
  return a.strokeOrder.every((strokeId, index) => {
    if (b.strokeOrder[index] !== strokeId) return false
    const left = a.strokesById[strokeId]
    const right = b.strokesById[strokeId]
    return (
      left !== undefined &&
      right !== undefined &&
      left.points.length === right.points.length &&
      left.style.color === right.style.color &&
      left.style.width === right.style.width
    )
  })
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => b[index] === id)
}

function forgetStrokesNoLongerInProgress(
  strokeIds: Set<string>,
  state: DrawingState,
): void {
  for (const strokeId of strokeIds) {
    if (!Object.prototype.hasOwnProperty.call(state.inProgressById, strokeId)) {
      strokeIds.delete(strokeId)
    }
  }
}

function carryOwnInProgress(
  next: DrawingState,
  local: DrawingState,
  own: ReadonlySet<string>,
): DrawingState {
  let result = next
  for (const strokeId of local.inProgressOrder) {
    if (!own.has(strokeId)) continue
    const stroke = local.inProgressById[strokeId]
    const [first, ...rest] = stroke?.points ?? []
    if (!stroke || !first || result.knownStrokeIds[strokeId]) continue
    result = drawingReducer(result, {
      type: 'stroke.begin',
      strokeId,
      point: first,
      style: stroke.style,
    })
    if (rest.length > 0) {
      result = drawingReducer(result, {
        type: 'stroke.append',
        strokeId,
        startPointIndex: 1,
        points: rest,
      })
    }
  }
  return result
}
