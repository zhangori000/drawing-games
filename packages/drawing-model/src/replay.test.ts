import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import {
  createDrawingState,
  drawingReducer,
  droppedUnfinishedStroke,
  isStrokeAction,
  retiredStrokeIds,
  type DrawingAction,
  type DrawingDocument,
  type DrawingState,
  type NormalizedPoint,
  type StrokeId,
  type StrokeStyle,
} from './index'

type Batch = readonly DrawingAction[]
type ReplayRule = (batch: Batch) => boolean
type StoredRowRule = (before: DrawingState, after: DrawingState) => boolean

interface StoredCanvas {
  readonly document: DrawingDocument
  readonly retiredStrokeIds: readonly StrokeId[]
}

interface CanvasAtRestart {
  readonly live: DrawingState
  readonly stored: StoredCanvas
}

const pen: StrokeStyle = { color: '#000000', width: 0.02, opacity: 1 }

const replaysStrokeBatchesOnly: ReplayRule = (batch) =>
  batch.every(isStrokeAction)

const replaysEveryBatch: ReplayRule = () => true

const keepsTheStoredLogOnlyFor =
  (...types: readonly DrawingAction['type'][]): ReplayRule =>
  (batch) =>
    batch.every((action) => !types.includes(action.type))

const rewritesOnDocumentChangeOrDroppedStroke: StoredRowRule = (
  before,
  after,
) =>
  after.document !== before.document || droppedUnfinishedStroke(before, after)

const rewritesOnDocumentChangeOnly: StoredRowRule = (before, after) =>
  after.document !== before.document

function store(state: DrawingState): StoredCanvas {
  return JSON.parse(
    JSON.stringify({
      document: state.document,
      retiredStrokeIds: retiredStrokeIds(state),
    }),
  ) as StoredCanvas
}

function applyBatch(
  state: DrawingState,
  batch: Batch,
  rewritesStoredRow: StoredRowRule = rewritesOnDocumentChangeOrDroppedStroke,
): { readonly state: DrawingState; readonly storedRowChanged: boolean } {
  let current = state
  let storedRowChanged = false
  for (const action of batch) {
    const next = drawingReducer(current, action)
    if (rewritesStoredRow(current, next)) storedRowChanged = true
    current = next
  }
  return { state: current, storedRowChanged }
}

function drawUntilRestart(
  batches: readonly Batch[],
  rewritesStoredRow: StoredRowRule = rewritesOnDocumentChangeOrDroppedStroke,
): CanvasAtRestart {
  let live = createDrawingState()
  let stored = store(live)
  for (const batch of batches) {
    const result = applyBatch(live, batch, rewritesStoredRow)
    live = result.state
    if (result.storedRowChanged) stored = store(live)
  }
  return { live, stored }
}

function reload(stored: StoredCanvas): DrawingState {
  return createDrawingState({
    document: stored.document,
    retiredStrokeIds: stored.retiredStrokeIds,
  })
}

function resend(
  state: DrawingState,
  batches: readonly Batch[],
  replays: ReplayRule = replaysStrokeBatchesOnly,
): DrawingState {
  return batches.reduce(
    (current, batch) =>
      replays(batch) ? applyBatch(current, batch).state : current,
    state,
  )
}

function withoutStrokes(
  document: DrawingDocument,
  strokeIds: readonly StrokeId[],
): DrawingDocument {
  const strokeOrder = document.strokeOrder.filter(
    (strokeId) => !strokeIds.includes(strokeId),
  )
  return {
    strokesById: Object.fromEntries(
      strokeOrder.map((strokeId) => [strokeId, document.strokesById[strokeId]]),
    ),
    strokeOrder,
  }
}

function endedStrokeIds(batches: readonly Batch[]): Set<StrokeId> {
  return new Set(
    batches.flatMap((batch) =>
      batch.flatMap((action) =>
        action.type === 'stroke.end' ? [action.strokeId] : [],
      ),
    ),
  )
}

function expectSafeReplays(
  batches: readonly Batch[],
  replays: ReplayRule = replaysStrokeBatchesOnly,
): void {
  const { live, stored } = drawUntilRestart(batches)
  const openAtRestart = live.inProgressOrder
  const endedInScript = endedStrokeIds(batches)

  for (let split = 0; split <= batches.length; split += 1) {
    const replayed = resend(reload(stored), batches.slice(split), replays)
    const finishedByReplay = replayed.document.strokeOrder.filter(
      (strokeId) => !stored.document.strokeOrder.includes(strokeId),
    )

    expect(withoutStrokes(replayed.document, finishedByReplay)).toEqual(
      stored.document,
    )
    expect(
      finishedByReplay.filter(
        (strokeId) =>
          !openAtRestart.includes(strokeId) || !endedInScript.has(strokeId),
      ),
    ).toEqual([])
    expect(
      replayed.inProgressOrder.filter(
        (strokeId) => !openAtRestart.includes(strokeId),
      ),
    ).toEqual([])
  }
}

const strokeIdArbitrary = fc.constantFrom('a', 'b', 'c')
const pointIndexArbitrary = fc.oneof(
  { weight: 4, arbitrary: fc.integer({ min: 1, max: 3 }) },
  { weight: 1, arbitrary: fc.constantFrom(-1, 0, 1.5, 9) },
)
const pointArbitrary: fc.Arbitrary<NormalizedPoint> = fc.record({
  x: fc.constantFrom(0.1, 0.5, 0.9),
  y: fc.constantFrom(0.2, 0.8),
})

const strokeActionArbitrary: fc.Arbitrary<DrawingAction> = fc.oneof(
  fc.record({
    type: fc.constant('stroke.begin' as const),
    strokeId: strokeIdArbitrary,
    point: pointArbitrary,
    style: fc.constant(pen),
  }),
  fc.record({
    type: fc.constant('stroke.append' as const),
    strokeId: strokeIdArbitrary,
    startPointIndex: pointIndexArbitrary,
    points: fc.array(pointArbitrary, { minLength: 1, maxLength: 2 }),
  }),
  fc.record({
    type: fc.constant('stroke.end' as const),
    strokeId: strokeIdArbitrary,
    pointCount: pointIndexArbitrary,
  }),
)

const wholeStrokeArbitrary: fc.Arbitrary<Batch> = fc
  .tuple(
    strokeIdArbitrary,
    pointArbitrary,
    fc.array(pointArbitrary, { maxLength: 2 }),
  )
  .map(([strokeId, point, morePoints]): Batch => [
    { type: 'stroke.begin', strokeId, point, style: pen },
    ...(morePoints.length === 0
      ? []
      : [
          {
            type: 'stroke.append' as const,
            strokeId,
            startPointIndex: 1,
            points: morePoints,
          },
        ]),
    { type: 'stroke.end', strokeId, pointCount: 1 + morePoints.length },
  ])

const strokeChunkArbitrary: fc.Arbitrary<Batch> = fc.oneof(
  { weight: 3, arbitrary: strokeActionArbitrary.map((action) => [action]) },
  { weight: 1, arbitrary: wholeStrokeArbitrary },
)

const toolChunkArbitrary: fc.Arbitrary<Batch> = fc
  .oneof(
    fc.record({
      type: fc.constant('stroke.delete' as const),
      strokeId: strokeIdArbitrary,
    }),
    fc.constant({ type: 'drawing.clear' as const }),
    fc.constant({ type: 'drawing.undo' as const }),
    fc.constant({ type: 'drawing.redo' as const }),
  )
  .map((action): Batch => [action])

const batchOf = (chunk: fc.Arbitrary<Batch>): fc.Arbitrary<Batch> =>
  fc.array(chunk, { minLength: 1, maxLength: 3 }).map((chunks) => chunks.flat())

const batchArbitrary: fc.Arbitrary<Batch> = fc.oneof(
  { weight: 2, arbitrary: batchOf(strokeChunkArbitrary) },
  {
    weight: 1,
    arbitrary: batchOf(
      fc.oneof(
        { weight: 1, arbitrary: strokeChunkArbitrary },
        { weight: 1, arbitrary: toolChunkArbitrary },
      ),
    ),
  },
)

const scriptArbitrary = fc.array(batchArbitrary, {
  minLength: 1,
  maxLength: 10,
})

const strokeBatch = (strokeId: StrokeId, x = 0.5): Batch => [
  { type: 'stroke.begin', strokeId, point: { x, y: 0.2 }, style: pen },
  {
    type: 'stroke.append',
    strokeId,
    startPointIndex: 1,
    points: [{ x, y: 0.8 }],
  },
  { type: 'stroke.end', strokeId, pointCount: 2 },
]
const begin = (strokeId: StrokeId): DrawingAction => ({
  type: 'stroke.begin',
  strokeId,
  point: { x: 0.5, y: 0.5 },
  style: pen,
})
const erase = (strokeId: StrokeId): DrawingAction => ({
  type: 'stroke.delete',
  strokeId,
})
const clear: DrawingAction = { type: 'drawing.clear' }
const undo: DrawingAction = { type: 'drawing.undo' }

describe('replaying resent batches after a restart', () => {
  it('P1: a resent suffix never changes a settled stroke and leaves open only strokes that were open at the restart', () => {
    fc.assert(
      fc.property(scriptArbitrary, (batches) => {
        const { live, stored } = drawUntilRestart(batches)
        expect(stored).toEqual(store(live))
        expectSafeReplays(batches)
      }),
      { numRuns: 10_000 },
    )
  })

  it('[erase y][undo] diverges when the erase is replayed but the undo batch keeps the stored log', () => {
    const batches = [strokeBatch('y'), [erase('y')], [undo]]
    const { stored } = drawUntilRestart(batches)
    const suffix = batches.slice(1)

    expect(stored.document.strokeOrder).toEqual(['y'])
    expect(resend(reload(stored), suffix).document).toEqual(stored.document)
    expect(
      resend(
        reload(stored),
        suffix,
        keepsTheStoredLogOnlyFor(
          'drawing.clear',
          'drawing.undo',
          'drawing.redo',
        ),
      ).document.strokeOrder,
    ).toEqual([])
  })

  it('[erase y][undo, clear, undo] diverges when only clear batches keep the stored log', () => {
    const batches = [strokeBatch('y'), [erase('y')], [undo, clear, undo]]
    const { stored } = drawUntilRestart(batches)
    const suffix = batches.slice(1)

    expect(stored.document.strokeOrder).toEqual(['y'])
    expect(resend(reload(stored), suffix).document).toEqual(stored.document)
    expect(
      resend(reload(stored), suffix, keepsTheStoredLogOnlyFor('drawing.clear'))
        .document.strokeOrder,
    ).toEqual([])
  })

  it('[s1][clear][s2] loses s2 when the clear is replayed', () => {
    const batches = [strokeBatch('s1', 0.2), [clear], strokeBatch('s2', 0.8)]
    const { stored } = drawUntilRestart(batches)
    const suffix = batches.slice(1)

    expect(stored.document.strokeOrder).toEqual(['s2'])
    expect(resend(reload(stored), suffix).document).toEqual(stored.document)
    expect(
      resend(reload(stored), suffix, replaysEveryBatch).document.strokeOrder,
    ).toEqual([])
  })

  it('[s2][clear] stays empty only because the reload remembers retired ids', () => {
    const batches = [strokeBatch('s2'), [clear]]
    const { stored } = drawUntilRestart(batches)

    expect(stored.retiredStrokeIds).toEqual(['s2'])
    expect(resend(reload(stored), batches).document.strokeOrder).toEqual([])
    expect(
      resend(createDrawingState({ document: stored.document }), batches)
        .document.strokeOrder,
    ).toEqual(['s2'])
  })

  it('[begin x][cancel x] leaves nothing open only because dropping an unfinished stroke rewrites the stored row', () => {
    const batches = [[begin('x')], [erase('x')]]
    const rewritten = drawUntilRestart(batches).stored
    const stale = drawUntilRestart(batches, rewritesOnDocumentChangeOnly).stored

    expect(rewritten.retiredStrokeIds).toEqual(['x'])
    expect(resend(reload(rewritten), batches).inProgressOrder).toEqual([])

    expect(stale.retiredStrokeIds).toEqual([])
    const dangling = resend(reload(stale), batches)
    expect(dangling.inProgressOrder).toEqual(['x'])
    const drawnAfter = applyBatch(dangling, strokeBatch('z')).state
    expect(drawingReducer(drawnAfter, undo)).toBe(drawnAfter)
  })

  it('[begin x][end x, undo] needs the row rewritten when any op changes the document, not only when the batch ends on a new document', () => {
    const opened: Batch = [
      begin('x'),
      {
        type: 'stroke.append',
        strokeId: 'x',
        startPointIndex: 1,
        points: [{ x: 0.6, y: 0.6 }],
      },
    ]
    const endedThenUndone: Batch = [
      { type: 'stroke.end', strokeId: 'x', pointCount: 2 },
      undo,
    ]
    const beforeSecondBatch = applyBatch(createDrawingState(), opened).state
    const afterSecondBatch = applyBatch(
      beforeSecondBatch,
      endedThenUndone,
    ).state

    expect(afterSecondBatch.document).toBe(beforeSecondBatch.document)
    expect(droppedUnfinishedStroke(beforeSecondBatch, afterSecondBatch)).toBe(
      true,
    )

    const { stored } = drawUntilRestart([opened, endedThenUndone])
    expect(stored.retiredStrokeIds).toEqual(['x'])
    expect(resend(reload(stored), [opened]).inProgressOrder).toEqual([])

    const rowKeptByALastDocumentCompare = store(createDrawingState())
    expect(
      resend(reload(rowKeptByALastDocumentCompare), [opened]).inProgressOrder,
    ).toEqual(['x'])
  })

  it('[begin x, cancel x][begin x] keeps x refused only because the drop is seen op by op', () => {
    const cancelledInItsOwnBatch: Batch = [begin('x'), erase('x')]
    const reusedId: Batch = [begin('x')]
    const afterFirstBatch = applyBatch(
      createDrawingState(),
      cancelledInItsOwnBatch,
    )

    expect(afterFirstBatch.storedRowChanged).toBe(true)
    expect(
      droppedUnfinishedStroke(createDrawingState(), afterFirstBatch.state),
    ).toBe(false)

    const { stored } = drawUntilRestart([cancelledInItsOwnBatch, reusedId])
    expect(resend(reload(stored), [reusedId]).inProgressOrder).toEqual([])

    const rowKeptByABatchLevelCheck = store(createDrawingState())
    expect(
      resend(reload(rowKeptByABatchLevelCheck), [reusedId]).inProgressOrder,
    ).toEqual(['x'])
  })

  it('residue: a replay may finish a stroke that was open at the restart when the drawer had sent an end the server refused', () => {
    const batches: Batch[] = [
      [begin('x')],
      [
        {
          type: 'stroke.append',
          strokeId: 'x',
          startPointIndex: 1,
          points: [{ x: 0.6, y: 0.6 }],
        },
        erase('missing'),
      ],
      [{ type: 'stroke.end', strokeId: 'x', pointCount: 1 }],
    ]
    const { live, stored } = drawUntilRestart(batches)

    expect(live.inProgressOrder).toEqual(['x'])
    expect(stored.document.strokeOrder).toEqual([])
    expect(resend(reload(stored), batches).document.strokeOrder).toEqual(['x'])
    expectSafeReplays(batches)
  })

  it.each([
    [
      'delete batches',
      keepsTheStoredLogOnlyFor('drawing.clear', 'drawing.undo', 'drawing.redo'),
    ],
    [
      'clear batches',
      keepsTheStoredLogOnlyFor('stroke.delete', 'drawing.undo', 'drawing.redo'),
    ],
    ['all batches', replaysEveryBatch],
  ] as const)(
    'P1 finds a counterexample when %s are replayed',
    (_, replays) => {
      const outcome = fc.check(
        fc.property(scriptArbitrary, (batches) => {
          expectSafeReplays(batches, replays)
        }),
        { numRuns: 4000, seed: 1 },
      )
      expect(outcome.failed).toBe(true)
    },
  )
})
