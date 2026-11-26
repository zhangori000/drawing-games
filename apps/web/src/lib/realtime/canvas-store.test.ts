import {
  createDrawingState,
  drawingReducer,
  type DrawingAction,
  type DrawingDocument,
  type NormalizedPoint,
} from '@drawing-games/drawing-model'
import { expect, test } from 'vitest'

import { drawingHistoryState } from '@/components/drawing/use-drawing-tools'

import { ManualTimers } from '../testing/manual-timers'
import { CanvasStore, DRAWING_FLUSH_INTERVAL_MS } from './canvas-store'
import { RoomCommandError } from './command-error'
import {
  MAX_DRAWING_BATCH_BYTES,
  encodedBatchBytes,
  planDrawingBatches,
} from './drawing-batches'

const STYLE = { color: '#181713', width: 0.012, opacity: 1 }

function points(count: number, offset = 0): NormalizedPoint[] {
  return Array.from({ length: count }, (_, index) => ({
    x: ((index + offset) % 100) / 100,
    y: 0.5,
  }))
}

function stroke(id: string, pointCount: number): DrawingAction[] {
  const [first, ...rest] = points(pointCount)
  return [
    {
      type: 'stroke.begin',
      strokeId: id,
      point: first ?? { x: 0, y: 0 },
      style: STYLE,
    },
    ...(rest.length > 0
      ? [
          {
            type: 'stroke.append',
            strokeId: id,
            startPointIndex: 1,
            points: rest,
          } as const,
        ]
      : []),
    { type: 'stroke.end', strokeId: id, pointCount },
  ]
}

function precisePoint(index: number): NormalizedPoint {
  return {
    x: (index + 0.123456789) / 1_000.987654321,
    y: 1 / (index + 3),
    pressure: 0.333333333333333,
  }
}

function setup(options: { canSend?: () => boolean } = {}) {
  const timers = new ManualTimers()
  const sent: { canvasId: string; ops: readonly DrawingAction[] }[] = []
  const settlers: {
    resolve: () => void
    reject: (error?: unknown) => void
  }[] = []
  let resyncs = 0
  const store = new CanvasStore({
    timers,
    canSend: options.canSend,
    requestResync: () => (resyncs += 1),
    sendBatch: (canvasId, ops) => {
      sent.push({ canvasId, ops })
      return new Promise<void>((resolve, reject) => {
        settlers.push({
          resolve,
          reject: (error = new Error('refused')) => reject(error),
        })
      })
    },
  })
  return { store, timers, sent, settlers, resyncs: () => resyncs }
}

test('batch planning merges appends, splits at 128 points, packs 32 ops', () => {
  const ops: DrawingAction[] = [
    {
      type: 'stroke.begin',
      strokeId: 's1',
      point: { x: 0, y: 0 },
      style: STYLE,
    },
    {
      type: 'stroke.append',
      strokeId: 's1',
      startPointIndex: 1,
      points: points(100),
    },
    {
      type: 'stroke.append',
      strokeId: 's1',
      startPointIndex: 101,
      points: points(100, 100),
    },
    { type: 'stroke.end', strokeId: 's1', pointCount: 201 },
  ]
  const [batch] = planDrawingBatches(ops)
  expect(batch?.map((op) => op.type)).toEqual([
    'stroke.begin',
    'stroke.append',
    'stroke.append',
    'stroke.end',
  ])
  const appends = batch?.filter((op) => op.type === 'stroke.append') ?? []
  expect(
    appends.map(
      (op) =>
        op.type === 'stroke.append' && [op.startPointIndex, op.points.length],
    ),
  ).toEqual([
    [1, 128],
    [129, 72],
  ])

  const many = Array.from({ length: 70 }, (_, index): DrawingAction => ({
    type: 'stroke.delete',
    strokeId: `s${index}`,
  }))
  expect(planDrawingBatches(many).map((entry) => entry.length)).toEqual([
    32, 32, 6,
  ])
})

test('batch planning caps each batch at ~48 KiB of JSON, in order', () => {
  const ops: DrawingAction[] = []
  for (let stroke = 0; stroke < 32; stroke += 1) {
    ops.push({
      type: 'stroke.append',
      strokeId: `s${stroke}`,
      startPointIndex: 1,
      points: Array.from({ length: 128 }, (_, index) => precisePoint(index)),
    })
  }
  expect(encodedBatchBytes(ops)).toBeGreaterThan(64 * 1024)

  const batches = planDrawingBatches(ops)
  expect(batches.length).toBeGreaterThan(1)
  for (const batch of batches) {
    expect(batch.length).toBeLessThanOrEqual(32)
    expect(encodedBatchBytes(batch)).toBeLessThanOrEqual(
      MAX_DRAWING_BATCH_BYTES,
    )
  }
  expect(batches.flat()).toEqual(ops)
})

test('an append too large for one batch is split into contiguous appends', () => {
  const points = Array.from({ length: 128 }, (_, index) => precisePoint(index))
  const ops: DrawingAction[] = [
    { type: 'stroke.append', strokeId: 'big', startPointIndex: 5, points },
  ]
  const maxBytes = 2_000
  const batches = planDrawingBatches(ops, { maxBytes })
  expect(batches.length).toBeGreaterThan(1)
  for (const batch of batches) {
    expect(encodedBatchBytes(batch)).toBeLessThanOrEqual(maxBytes)
  }
  const appends = batches.flat()
  let next = 5
  for (const op of appends) {
    if (op.type !== 'stroke.append') throw new Error(`unexpected ${op.type}`)
    expect(op.strokeId).toBe('big')
    expect(op.startPointIndex).toBe(next)
    next += op.points.length
  }
  expect(
    appends.flatMap((op) => (op.type === 'stroke.append' ? op.points : [])),
  ).toEqual(points)
})

test('local ops apply immediately and flush as one batch after the flush interval', () => {
  const { store, timers, sent } = setup()
  let notified = 0
  store.subscribe('m1-r1-A', () => (notified += 1))

  store.queueLocalOps('m1-r1-A', stroke('a', 3).slice(0, 1))
  store.queueLocalOps('m1-r1-A', stroke('a', 3).slice(1))
  expect(store.getSnapshot('m1-r1-A').document.strokeOrder).toEqual(['a'])
  expect(notified).toBe(2)
  expect(sent).toHaveLength(0)

  timers.advance(DRAWING_FLUSH_INTERVAL_MS - 1)
  expect(sent).toHaveLength(0)
  timers.advance(1)
  expect(sent).toHaveLength(1)
  expect(sent[0]?.ops.map((op) => op.type)).toEqual([
    'stroke.begin',
    'stroke.append',
    'stroke.end',
  ])
})

test('ops are held and coalesced while the connection cannot send', () => {
  let online = false
  const { store, timers, sent } = setup({ canSend: () => online })
  store.queueLocalOps('c', [
    {
      type: 'stroke.begin',
      strokeId: 'a',
      point: { x: 0, y: 0 },
      style: STYLE,
    },
  ])
  for (let index = 0; index < 10; index += 1) {
    store.queueLocalOps('c', [
      {
        type: 'stroke.append',
        strokeId: 'a',
        startPointIndex: 1 + index,
        points: points(1, index),
      },
    ])
  }
  timers.advance(500)
  expect(sent).toHaveLength(0)
  expect(store.hasUnsentOps('c')).toBe(true)

  online = true
  timers.advance(100)
  expect(sent).toHaveLength(1)
  expect(sent[0]?.ops).toHaveLength(2)
})

test('a snapshot keeps unacknowledged local ink on top', () => {
  const { store, timers, settlers } = setup()
  store.queueLocalOps('c', stroke('mine', 2))
  timers.advance(DRAWING_FLUSH_INTERVAL_MS)

  const server: DrawingDocument = {
    strokesById: { old: { id: 'old', style: STYLE, points: points(1) } },
    strokeOrder: ['old'],
  }
  store.applySnapshot('c', server)
  expect(store.getSnapshot('c').document.strokeOrder).toEqual(['old', 'mine'])

  settlers[0]?.resolve()
  return Promise.resolve().then(() => {
    expect(store.hasUnsentOps('c')).toBe(false)
  })
})

test('an identical snapshot keeps local undo history', () => {
  const { store, timers, settlers } = setup()
  store.queueLocalOps('c', stroke('a', 2))
  timers.advance(DRAWING_FLUSH_INTERVAL_MS)
  settlers[0]?.resolve()
  const before = store.getSnapshot('c')
  expect(before.history.past).toHaveLength(1)

  store.applySnapshot('c', before.document)
  expect(store.getSnapshot('c')).toBe(before)
})

test('a snapshot mid-stroke keeps the stroke the drawer is still dragging', async () => {
  const { store, timers, settlers } = setup()
  const [begin] = stroke('drag', 3)
  if (!begin) throw new Error('missing begin')
  store.queueLocalOps('c', [begin])
  timers.advance(DRAWING_FLUSH_INTERVAL_MS)
  settlers[0]?.resolve()
  await Promise.resolve()

  store.applySnapshot('c', { strokesById: {}, strokeOrder: [] })
  store.queueLocalOps('c', [
    {
      type: 'stroke.append',
      strokeId: 'drag',
      startPointIndex: 1,
      points: points(2, 1),
    },
    { type: 'stroke.end', strokeId: 'drag', pointCount: 3 },
  ])
  expect(store.getSnapshot('c').document.strokeOrder).toEqual(['drag'])
})

function watcherWithAGhostStroke() {
  const context = setup()
  context.store.applyRemoteOps('c', stroke('a', 2))
  context.store.applyRemoteOps('c', stroke('ghost', 3).slice(0, 2))
  const before = context.store.getSnapshot('c')
  expect(before.inProgressOrder).toEqual(['ghost'])
  return { ...context, before }
}

test('a same-document snapshot drops another tab’s unfinished stroke and keeps the document and undo history', () => {
  const { store, before } = watcherWithAGhostStroke()

  store.applySnapshot('c', before.document)

  const after = store.getSnapshot('c')
  expect(after.inProgressOrder).toEqual([])
  expect(after.inProgressById).toEqual({})
  expect(after.document).toBe(before.document)
  expect(after.history).toBe(before.history)
  expect(after.history.past).toHaveLength(1)
})

test('a differing-document snapshot also drops another tab’s unfinished stroke', () => {
  const { store } = watcherWithAGhostStroke()
  const server: DrawingDocument = {
    strokesById: { old: { id: 'old', style: STYLE, points: points(1) } },
    strokeOrder: ['old'],
  }

  store.applySnapshot('c', server)

  const after = store.getSnapshot('c')
  expect(after.inProgressOrder).toEqual([])
  expect(after.document).toBe(server)
  expect(after.history.past).toHaveLength(0)
})

test('the room’s in-progress catch-up after a same-document snapshot rebuilds the stroke it still holds', () => {
  const { store } = setup()
  store.applyRemoteOps('c', stroke('a', 2))
  const [begin] = stroke('live', 1)
  if (!begin) throw new Error('missing begin')
  store.applyRemoteOps('c', [begin])

  store.applySnapshot('c', store.getSnapshot('c').document)
  expect(store.getSnapshot('c').inProgressOrder).toEqual([])

  store.applyRemoteOps('c', [
    begin,
    {
      type: 'stroke.append',
      strokeId: 'live',
      startPointIndex: 1,
      points: points(2, 1),
    },
  ])
  expect(store.getSnapshot('c').inProgressById.live?.points).toHaveLength(3)

  store.applyRemoteOps('c', [
    {
      type: 'stroke.append',
      strokeId: 'live',
      startPointIndex: 3,
      points: points(1, 3),
    },
  ])
  expect(store.getSnapshot('c').inProgressById.live?.points).toHaveLength(4)
})

test('a snapshot keeps the unfinished stroke this tab began and drops the ghost beside it', async () => {
  const { store, timers, settlers } = setup()
  const [begin] = stroke('mine', 3)
  if (!begin) throw new Error('missing begin')
  store.queueLocalOps('c', [begin])
  timers.advance(DRAWING_FLUSH_INTERVAL_MS)
  settlers[0]?.resolve()
  await Promise.resolve()
  store.applyRemoteOps('c', stroke('ghost', 3).slice(0, 1))
  expect(store.getSnapshot('c').inProgressOrder).toEqual(['mine', 'ghost'])

  store.applySnapshot('c', { strokesById: {}, strokeOrder: [] })

  expect(store.getSnapshot('c').inProgressOrder).toEqual(['mine'])
})

test('a watcher who becomes the drawer can undo once the snapshot drops the ghost', () => {
  const { store, before } = watcherWithAGhostStroke()
  expect(drawingHistoryState(before).canUndo).toBe(false)

  store.applySnapshot('c', before.document)

  const after = store.getSnapshot('c')
  expect(after.inProgressOrder).toEqual([])
  expect(after.history.past.length).toBeGreaterThanOrEqual(1)
  expect(drawingHistoryState(after).canUndo).toBe(true)
  store.queueLocalOps('c', [{ type: 'drawing.undo' }])
  expect(store.getSnapshot('c').document.strokeOrder).toEqual([])
})

function drawerAfterARestart() {
  const context = setup()
  const { store, timers, settlers } = context
  const send = (ops: readonly DrawingAction[]) => {
    store.queueLocalOps('c', ops)
    timers.advance(DRAWING_FLUSH_INTERVAL_MS)
  }
  const ack = async (count = settlers.length) => {
    for (const settler of settlers.splice(0, count)) settler.resolve()
    await Promise.resolve()
  }
  const roomDocument = (...ops: DrawingAction[][]) =>
    ops.flat().reduce(drawingReducer, createDrawingState()).document
  const cancelLost = () =>
    store.applyRemoteOps('c', [{ type: 'stroke.delete', strokeId: 'lost' }])
  const correctWith = (document: DrawingDocument) => {
    store.resetHistoryAtNextSnapshot('c')
    store.applySnapshot('c', document)
  }
  const [beginLost, appendLost, endLost] = stroke('lost', 3)
  if (!beginLost || appendLost?.type !== 'stroke.append' || !endLost)
    throw new Error('missing lost stroke ops')
  const drawUntilTheRestart = async (finished: DrawingAction[]) => {
    send(finished)
    send([beginLost])
    send([{ ...appendLost, points: appendLost.points.slice(0, 1) }])
    await ack()
  }
  const restOfLost = {
    ...appendLost,
    startPointIndex: 2,
    points: appendLost.points.slice(1),
  }
  return {
    ...context,
    send,
    ack,
    roomDocument,
    cancelLost,
    correctWith,
    drawUntilTheRestart,
    restOfLost,
    endLost,
  }
}

test('a history reset makes the next snapshot drop undo history even when the document matches', async () => {
  const { store, send, ack, roomDocument, correctWith } = drawerAfterARestart()
  send(stroke('a', 2))
  await ack()
  send(stroke('b', 2))
  const local = store.getSnapshot('c')
  expect(local.history.past).toHaveLength(2)

  correctWith(roomDocument(stroke('a', 2)))

  const reset = store.getSnapshot('c')
  expect(reset.document).toBe(local.document)
  expect(reset.history.past.map((step) => step.strokeOrder)).toEqual([['a']])
  store.applySnapshot('c', reset.document)
  expect(store.getSnapshot('c')).toBe(reset)
})

test('a drawer who finishes a stroke the room lost at a restart, next to a new one, is left with nothing stale to undo', async () => {
  const {
    store,
    send,
    ack,
    roomDocument,
    cancelLost,
    correctWith,
    drawUntilTheRestart,
    restOfLost,
    endLost,
  } = drawerAfterARestart()
  await drawUntilTheRestart(stroke('s0', 2))

  send([restOfLost])
  send([endLost, ...stroke('s6', 1)])
  await ack(1)
  cancelLost()
  await ack()
  correctWith(roomDocument(stroke('s0', 2), stroke('s6', 1)))
  cancelLost()

  const after = store.getSnapshot('c')
  expect(after.document.strokeOrder).toEqual(['s0', 's6'])
  expect(drawingHistoryState(after)).toMatchObject({
    canUndo: false,
    canRedo: false,
  })
})

test('a drawer who clears right after lifting a lost stroke undoes the clear, as the room does', async () => {
  const {
    store,
    send,
    ack,
    roomDocument,
    cancelLost,
    correctWith,
    drawUntilTheRestart,
    restOfLost,
    endLost,
  } = drawerAfterARestart()
  await drawUntilTheRestart(stroke('r', 2))

  send([restOfLost])
  send([endLost])
  send([{ type: 'drawing.clear' }])
  await ack(2)
  correctWith(roomDocument(stroke('r', 2)))
  cancelLost()
  await ack()
  expect(store.getSnapshot('c').document.strokeOrder).toEqual([])

  store.queueLocalOps('c', [{ type: 'drawing.undo' }])
  expect(store.getSnapshot('c').document.strokeOrder).toEqual(['r'])
  expect(drawingHistoryState(store.getSnapshot('c')).canUndo).toBe(false)
})

test('a drawer who erases a lost stroke before the correction arrives undoes the newer stroke, as the room does', async () => {
  const {
    store,
    send,
    ack,
    roomDocument,
    cancelLost,
    correctWith,
    drawUntilTheRestart,
    restOfLost,
    endLost,
  } = drawerAfterARestart()
  await drawUntilTheRestart(stroke('s0', 2))

  send([restOfLost, endLost])
  send(stroke('s6', 1))
  send([{ type: 'stroke.delete', strokeId: 'lost' }])
  await ack(1)
  correctWith(roomDocument(stroke('s0', 2)))
  cancelLost()
  await ack()
  expect(store.getSnapshot('c').document.strokeOrder).toEqual(['s0', 's6'])

  store.queueLocalOps('c', [{ type: 'drawing.undo' }])
  expect(store.getSnapshot('c').document.strokeOrder).toEqual(['s0'])
  expect(drawingHistoryState(store.getSnapshot('c')).canUndo).toBe(false)
})

test('own stroke ids are forgotten once their strokes finish, are erased, cleared or cancelled', () => {
  const { store } = setup()
  for (let index = 0; index < 500; index += 1) {
    store.queueLocalOps('c', stroke(`done${index}`, 2))
  }
  expect(store.getSnapshot('c').document.strokeOrder).toHaveLength(500)
  expect(store.ownUnfinishedStrokeIds('c')).toEqual([])

  const beginOf = (id: string) => stroke(id, 2).slice(0, 1)
  store.queueLocalOps('c', beginOf('erased'))
  expect(store.ownUnfinishedStrokeIds('c')).toEqual(['erased'])
  store.queueLocalOps('c', [{ type: 'stroke.delete', strokeId: 'erased' }])
  expect(store.ownUnfinishedStrokeIds('c')).toEqual([])

  store.queueLocalOps('c', beginOf('cleared'))
  store.queueLocalOps('c', [{ type: 'drawing.clear' }])
  expect(store.ownUnfinishedStrokeIds('c')).toEqual([])

  store.queueLocalOps('c', beginOf('cancelled'))
  store.applySnapshot('c', { strokesById: {}, strokeOrder: [] })
  expect(store.ownUnfinishedStrokeIds('c')).toEqual(['cancelled'])
  store.applyRemoteOps('c', [{ type: 'stroke.delete', strokeId: 'cancelled' }])
  expect(store.ownUnfinishedStrokeIds('c')).toEqual([])
  expect(store.getSnapshot('c').inProgressOrder).toEqual([])
})

test('remote ops and previews notify only their canvas', () => {
  const { store } = setup()
  let a = 0
  let b = 0
  store.subscribe('A', () => (a += 1))
  store.subscribe('B', () => (b += 1))
  store.applyRemoteOps('A', stroke('r', 1))
  store.setPreview({
    canvasId: 'B',
    team: 'B',
    cols: 1,
    rows: 1,
    cells: ['#ff6b4a'],
  })
  expect(store.getSnapshot('A').document.strokeOrder).toEqual(['r'])
  expect(store.getPreview('B')?.cells).toEqual(['#ff6b4a'])
  expect([a, b]).toEqual([1, 1])
})

test('a batch refused as TOO_LARGE is dropped and asks for fresh snapshots', async () => {
  const { store, timers, sent, settlers, resyncs } = setup()
  store.queueLocalOps('c', stroke('lost', 3))
  timers.advance(DRAWING_FLUSH_INTERVAL_MS)
  expect(sent).toHaveLength(1)

  settlers[0]?.reject(new RoomCommandError('TOO_LARGE', 'too big'))
  await Promise.resolve()
  expect(store.hasUnsentOps('c')).toBe(false)
  expect(resyncs()).toBe(1)
  timers.advance(1_000)
  expect(sent).toHaveLength(1)

  store.applySnapshot('c', { strokesById: {}, strokeOrder: [] })
  expect(store.getSnapshot('c').document.strokeOrder).toEqual([])
})

test('other refusals drop the batch without a resync', async () => {
  const { store, timers, settlers, resyncs } = setup()
  store.queueLocalOps('c', stroke('late', 2))
  timers.advance(DRAWING_FLUSH_INTERVAL_MS)
  settlers[0]?.reject(new RoomCommandError('NOT_ALLOWED', 'round over'))
  await Promise.resolve()
  expect(store.hasUnsentOps('c')).toBe(false)
  expect(resyncs()).toBe(0)
})
