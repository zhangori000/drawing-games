import { describe, expect, it } from 'vitest'

import {
  MAX_STROKE_IDS_EVER_ACCEPTED_PER_CANVAS,
  createDrawingState,
  drawingReducer,
  droppedUnfinishedStroke,
  findTopStrokeAtPoint,
  forgetHistory,
  hasUsedEveryStrokeId,
  isStrokeAction,
  knowsStroke,
  refusesNewStrokeBecauseIdsRanOut,
  retiredStrokeIds,
  type DrawingAction,
  type DrawingState,
  type StrokeStyle,
} from './index'

const blackPen: StrokeStyle = {
  color: '#000000',
  width: 0.02,
  opacity: 1,
}

const begin = (strokeId: string, x = 0.1): DrawingAction => ({
  type: 'stroke.begin',
  strokeId,
  point: { x, y: 0.1, pressure: 0.5 },
  style: blackPen,
})

function finishStroke(
  state: DrawingState,
  strokeId: string,
  x = 0.1,
): DrawingState {
  const started = drawingReducer(state, begin(strokeId, x))
  const appended = drawingReducer(started, {
    type: 'stroke.append',
    strokeId,
    startPointIndex: 1,
    points: [{ x: x + 0.2, y: 0.3 }],
  })
  return drawingReducer(appended, {
    type: 'stroke.end',
    strokeId,
    pointCount: 2,
  })
}

describe('drawingReducer', () => {
  it('commits a tap as one single-point stroke that can be hit, undone, and redone', () => {
    const started = drawingReducer(createDrawingState(), begin('dot', 0.4))
    const tapped = drawingReducer(started, {
      type: 'stroke.end',
      strokeId: 'dot',
      pointCount: 1,
    })

    expect(tapped.document.strokeOrder).toEqual(['dot'])
    expect(tapped.document.strokesById.dot).toMatchObject({
      style: { width: blackPen.width },
      points: [{ x: 0.4, y: 0.1, pressure: 0.5 }],
    })
    expect(findTopStrokeAtPoint(tapped, { x: 0.4, y: 0.1 }, 0)?.id).toBe('dot')

    const undone = drawingReducer(tapped, { type: 'drawing.undo' })
    expect(undone.document.strokeOrder).toEqual([])
    expect(drawingReducer(undone, { type: 'drawing.redo' }).document).toEqual(
      tapped.document,
    )
  })

  it('builds a normalized stroke without mutating earlier states', () => {
    const empty = createDrawingState()
    const started = drawingReducer(empty, begin('stroke-1'))
    const appended = drawingReducer(started, {
      type: 'stroke.append',
      strokeId: 'stroke-1',
      startPointIndex: 1,
      points: [{ x: 0.2, y: 0.25, pressure: 0.7 }],
    })
    const ended = drawingReducer(appended, {
      type: 'stroke.end',
      strokeId: 'stroke-1',
      pointCount: 2,
    })

    expect(empty.inProgressOrder).toEqual([])
    expect(started.inProgressById['stroke-1']?.points).toHaveLength(1)
    expect(appended.inProgressById['stroke-1']?.points).toHaveLength(2)
    expect(ended.inProgressOrder).toEqual([])
    expect(ended.document.strokeOrder).toEqual(['stroke-1'])
    expect(ended.document.strokesById['stroke-1']).toMatchObject({
      id: 'stroke-1',
      style: blackPen,
      points: [
        { x: 0.1, y: 0.1, pressure: 0.5 },
        { x: 0.2, y: 0.25, pressure: 0.7 },
      ],
    })
  })

  it('treats one completed stroke as one undo/redo step', () => {
    const drawn = finishStroke(createDrawingState(), 'stroke-1')
    const undone = drawingReducer(drawn, { type: 'drawing.undo' })
    const redone = drawingReducer(undone, { type: 'drawing.redo' })

    expect(undone.document.strokeOrder).toEqual([])
    expect(redone.document).toEqual(drawn.document)
  })

  it('deletes a whole stroke by ID and restores it at the same layer on undo', () => {
    const withBottom = finishStroke(createDrawingState(), 'bottom', 0.1)
    const withBoth = finishStroke(withBottom, 'top', 0.2)
    const deleted = drawingReducer(withBoth, {
      type: 'stroke.delete',
      strokeId: 'bottom',
    })
    const restored = drawingReducer(deleted, { type: 'drawing.undo' })

    expect(deleted.document.strokeOrder).toEqual(['top'])
    expect(restored.document.strokeOrder).toEqual(['bottom', 'top'])
  })

  it('clears completed and in-progress strokes and can undo completed content', () => {
    const completed = finishStroke(createDrawingState(), 'complete')
    const drawing = drawingReducer(completed, begin('in-progress'))
    const cleared = drawingReducer(drawing, { type: 'drawing.clear' })
    const restored = drawingReducer(cleared, { type: 'drawing.undo' })

    expect(cleared.document.strokeOrder).toEqual([])
    expect(cleared.inProgressOrder).toEqual([])
    expect(restored.document.strokeOrder).toEqual(['complete'])
    expect(restored.inProgressOrder).toEqual([])
  })

  it('ignores duplicate and out-of-order chunks and ends', () => {
    const empty = createDrawingState()
    const appendBeforeBegin = drawingReducer(empty, {
      type: 'stroke.append',
      strokeId: 'stroke-1',
      startPointIndex: 1,
      points: [{ x: 0.2, y: 0.2 }],
    })
    const endBeforeBegin = drawingReducer(empty, {
      type: 'stroke.end',
      strokeId: 'stroke-1',
      pointCount: 1,
    })
    const started = drawingReducer(empty, begin('stroke-1'))
    const duplicateBegin = drawingReducer(started, begin('stroke-1'))
    const earlyChunk = drawingReducer(started, {
      type: 'stroke.append',
      strokeId: 'stroke-1',
      startPointIndex: 3,
      points: [{ x: 0.4, y: 0.4 }],
    })
    const appended = drawingReducer(started, {
      type: 'stroke.append',
      strokeId: 'stroke-1',
      startPointIndex: 1,
      points: [{ x: 0.2, y: 0.2 }],
    })
    const duplicateChunk = drawingReducer(appended, {
      type: 'stroke.append',
      strokeId: 'stroke-1',
      startPointIndex: 1,
      points: [{ x: 0.2, y: 0.2 }],
    })
    const earlyEnd = drawingReducer(appended, {
      type: 'stroke.end',
      strokeId: 'stroke-1',
      pointCount: 3,
    })
    const ended = drawingReducer(appended, {
      type: 'stroke.end',
      strokeId: 'stroke-1',
      pointCount: 2,
    })
    const duplicateEnd = drawingReducer(ended, {
      type: 'stroke.end',
      strokeId: 'stroke-1',
      pointCount: 2,
    })

    expect(appendBeforeBegin).toBe(empty)
    expect(endBeforeBegin).toBe(empty)
    expect(duplicateBegin).toBe(started)
    expect(earlyChunk).toBe(started)
    expect(duplicateChunk).toBe(appended)
    expect(earlyEnd).toBe(appended)
    expect(duplicateEnd).toBe(ended)
    expect(ended.document.strokesById['stroke-1']?.points).toHaveLength(2)
    expect(drawingReducer(ended, begin('stroke-1'))).toBe(ended)
  })

  it.each([
    begin('bad-point') as DrawingAction,
    {
      ...begin('outside'),
      point: { x: 1.01, y: 0.5 },
    } as DrawingAction,
    {
      ...begin('bad-color'),
      style: { ...blackPen, color: 'red' },
    } as DrawingAction,
    {
      ...begin('bad-width'),
      style: { ...blackPen, width: 0 },
    } as DrawingAction,
  ])('rejects malformed input without throwing', (action) => {
    const malformed =
      action.type === 'stroke.begin' && action.strokeId === 'bad-point'
        ? ({ ...action, point: { x: Number.NaN, y: 0.5 } } as DrawingAction)
        : action
    const state = createDrawingState()

    expect(drawingReducer(state, malformed)).toBe(state)
  })

  it('refuses new strokes once a canvas has used every stroke id, deleted ones included', () => {
    let state = createDrawingState()
    let acceptedStrokes = 0
    for (
      let index = 0;
      index < MAX_STROKE_IDS_EVER_ACCEPTED_PER_CANVAS;
      index += 1
    ) {
      state = drawingReducer(state, begin(`s${index}`))
      acceptedStrokes += state.inProgressOrder.length
      state = drawingReducer(state, {
        type: 'stroke.delete',
        strokeId: `s${index}`,
      })
    }

    expect(acceptedStrokes).toBe(MAX_STROKE_IDS_EVER_ACCEPTED_PER_CANVAS)
    expect(state.inProgressOrder).toEqual([])
    expect(refusesNewStrokeBecauseIdsRanOut(state, 'one-too-many')).toBe(true)
    expect(refusesNewStrokeBecauseIdsRanOut(state, 's0')).toBe(false)
    expect(drawingReducer(state, begin('one-too-many'))).toBe(state)
  })

  it('refuses a stroke id that a parsed document could not keep as a key', () => {
    const state = createDrawingState()
    expect(drawingReducer(state, begin('__proto__'))).toBe(state)
    expect(drawingReducer(state, begin('constructor')).inProgressOrder).toEqual(
      ['constructor'],
    )
  })

  it('drops redo history when a new committed edit creates a branch', () => {
    const first = finishStroke(createDrawingState(), 'first')
    const undone = drawingReducer(first, { type: 'drawing.undo' })
    const branched = finishStroke(undone, 'second')

    expect(branched.history.future).toEqual([])
    expect(drawingReducer(branched, { type: 'drawing.redo' })).toBe(branched)
  })
})

describe('findTopStrokeAtPoint', () => {
  it('returns the topmost whole stroke intersecting a line segment', () => {
    const bottom = finishStroke(createDrawingState(), 'bottom', 0.1)
    const top = finishStroke(bottom, 'top', 0.1)

    expect(findTopStrokeAtPoint(top, { x: 0.2, y: 0.2 }, 0.01)?.id).toBe('top')
    expect(findTopStrokeAtPoint(top, { x: 0.9, y: 0.9 }, 0.01)).toBeUndefined()
  })
})

describe('retired stroke ids', () => {
  it('refuses a retired id after a reload, accepts new ids, and ignores ids no stroke could have', () => {
    const state = createDrawingState({
      retiredStrokeIds: [
        'erased',
        '__proto__',
        'not an id',
        '',
        'x'.repeat(129),
      ],
    })

    expect(Object.keys(state.knownStrokeIds)).toEqual(['erased'])
    expect(drawingReducer(state, begin('erased'))).toBe(state)
    expect(drawingReducer(state, begin('__proto__'))).toBe(state)
    expect(drawingReducer(state, begin('fresh')).inProgressOrder).toEqual([
      'fresh',
    ])
  })

  it('knows the document ids and the retired ids together', () => {
    const drawn = finishStroke(createDrawingState(), 'kept')
    const reloaded = createDrawingState({
      document: drawn.document,
      retiredStrokeIds: ['gone'],
    })

    expect(Object.keys(reloaded.knownStrokeIds)).toEqual(['kept', 'gone'])
    expect(retiredStrokeIds(reloaded)).toEqual(['gone'])
    expect(drawingReducer(reloaded, begin('kept'))).toBe(reloaded)
    expect(drawingReducer(reloaded, begin('gone'))).toBe(reloaded)
  })

  it('knows a finished, an unfinished, a reloaded retired and an erased stroke, and never an id no stroke began', () => {
    const reloaded = finishStroke(
      createDrawingState({ retiredStrokeIds: ['retired'] }),
      'finished',
    )
    const open = drawingReducer(reloaded, begin('open', 0.3))
    const erased = drawingReducer(finishStroke(open, 'erased', 0.5), {
      type: 'stroke.delete',
      strokeId: 'erased',
    })

    expect(
      ['finished', 'open', 'retired', 'erased', 'never'].map((strokeId) =>
        knowsStroke(erased, strokeId),
      ),
    ).toEqual([true, true, true, true, false])
    expect(knowsStroke(createDrawingState(), '__proto__')).toBe(false)
  })

  it('lists erased, undone, cancelled and cleared ids but never finished or unfinished ones', () => {
    let state = finishStroke(createDrawingState(), 'erased')
    state = finishStroke(state, 'kept', 0.3)
    state = drawingReducer(state, { type: 'stroke.delete', strokeId: 'erased' })
    expect(retiredStrokeIds(state)).toEqual(['erased'])

    state = finishStroke(state, 'undone', 0.5)
    state = drawingReducer(state, { type: 'drawing.undo' })
    expect(retiredStrokeIds(state)).toEqual(['erased', 'undone'])

    state = drawingReducer(state, begin('cancelled'))
    state = drawingReducer(state, {
      type: 'stroke.delete',
      strokeId: 'cancelled',
    })
    state = drawingReducer(state, begin('open'))
    expect(state.document.strokeOrder).toEqual(['kept'])
    expect(state.inProgressOrder).toEqual(['open'])
    expect(retiredStrokeIds(state)).toEqual(['erased', 'undone', 'cancelled'])

    const cleared = drawingReducer(state, { type: 'drawing.clear' })
    expect(retiredStrokeIds(cleared)).toEqual([
      'erased',
      'kept',
      'undone',
      'cancelled',
      'open',
    ])
  })

  it('lets a reload rebuild a stroke that was unfinished but no stroke that was settled', () => {
    let state = finishStroke(createDrawingState(), 'kept')
    state = finishStroke(state, 'erased', 0.3)
    state = drawingReducer(state, { type: 'stroke.delete', strokeId: 'erased' })
    state = drawingReducer(state, begin('open', 0.5))

    const reloaded = createDrawingState({
      document: state.document,
      retiredStrokeIds: retiredStrokeIds(state),
    })

    expect(reloaded.document).toEqual(state.document)
    expect(reloaded.inProgressOrder).toEqual([])
    expect(drawingReducer(reloaded, begin('kept'))).toBe(reloaded)
    expect(drawingReducer(reloaded, begin('erased'))).toBe(reloaded)
    expect(drawingReducer(reloaded, begin('open')).inProgressOrder).toEqual([
      'open',
    ])
  })

  it('keeps the stroke id cap across a reload', () => {
    const earlierIds = Array.from(
      { length: MAX_STROKE_IDS_EVER_ACCEPTED_PER_CANVAS - 2 },
      (_, index) => `s${index}`,
    )
    let state = finishStroke(
      createDrawingState({ retiredStrokeIds: earlierIds }),
      'kept',
    )
    state = drawingReducer(state, begin('cancelled'))
    state = drawingReducer(state, {
      type: 'stroke.delete',
      strokeId: 'cancelled',
    })
    expect(hasUsedEveryStrokeId(state)).toBe(true)

    const reloaded = createDrawingState({
      document: state.document,
      retiredStrokeIds: retiredStrokeIds(state),
    })
    const reloadedFromTheDocumentAlone = createDrawingState({
      document: state.document,
    })

    expect(hasUsedEveryStrokeId(reloaded)).toBe(true)
    expect(refusesNewStrokeBecauseIdsRanOut(reloaded, 'one-too-many')).toBe(
      true,
    )
    expect(drawingReducer(reloaded, begin('one-too-many'))).toBe(reloaded)
    expect(hasUsedEveryStrokeId(reloadedFromTheDocumentAlone)).toBe(false)
  })
})

describe('droppedUnfinishedStroke', () => {
  it('is true when an unfinished stroke is cancelled or cleared away', () => {
    const open = drawingReducer(createDrawingState(), begin('open'))
    const cancelled = drawingReducer(open, {
      type: 'stroke.delete',
      strokeId: 'open',
    })
    const cleared = drawingReducer(open, { type: 'drawing.clear' })
    const withFinished = drawingReducer(
      finishStroke(createDrawingState(), 'done'),
      begin('open', 0.5),
    )
    const clearedWithFinished = drawingReducer(withFinished, {
      type: 'drawing.clear',
    })

    expect(cancelled.document).toBe(open.document)
    expect(cleared.document).toBe(open.document)
    expect(droppedUnfinishedStroke(open, cancelled)).toBe(true)
    expect(droppedUnfinishedStroke(open, cleared)).toBe(true)
    expect(droppedUnfinishedStroke(withFinished, clearedWithFinished)).toBe(
      true,
    )
  })

  it('is false when a stroke begins, grows or ends, or a finished stroke is erased', () => {
    const empty = createDrawingState()
    const open = drawingReducer(empty, begin('open'))
    const grown = drawingReducer(open, {
      type: 'stroke.append',
      strokeId: 'open',
      startPointIndex: 1,
      points: [{ x: 0.3, y: 0.3 }],
    })
    const ended = drawingReducer(grown, {
      type: 'stroke.end',
      strokeId: 'open',
      pointCount: 2,
    })
    const drawingAnother = drawingReducer(ended, begin('another', 0.5))
    const erased = drawingReducer(drawingAnother, {
      type: 'stroke.delete',
      strokeId: 'open',
    })

    expect(droppedUnfinishedStroke(empty, open)).toBe(false)
    expect(droppedUnfinishedStroke(open, grown)).toBe(false)
    expect(droppedUnfinishedStroke(grown, ended)).toBe(false)
    expect(erased.document.strokeOrder).toEqual([])
    expect(droppedUnfinishedStroke(drawingAnother, erased)).toBe(false)
    expect(droppedUnfinishedStroke(open, open)).toBe(false)
  })

  it('sees a stroke ended and undone in one batch only when given the states around the whole batch', () => {
    const open = drawingReducer(createDrawingState(), begin('x'))
    const ended = drawingReducer(open, {
      type: 'stroke.end',
      strokeId: 'x',
      pointCount: 1,
    })
    const undone = drawingReducer(ended, { type: 'drawing.undo' })

    expect(undone.document).toBe(open.document)
    expect(retiredStrokeIds(undone)).toEqual(['x'])
    expect(droppedUnfinishedStroke(open, ended)).toBe(false)
    expect(droppedUnfinishedStroke(ended, undone)).toBe(false)
    expect(droppedUnfinishedStroke(open, undone)).toBe(true)
  })
})

describe('forgetHistory', () => {
  it('keeps the document and what is being drawn but leaves nothing to undo or redo', () => {
    const two = finishStroke(finishStroke(createDrawingState(), 'a'), 'b', 0.4)
    const undone = drawingReducer(two, { type: 'drawing.undo' })
    const drawing = drawingReducer(undone, begin('c'))

    const forgotten = forgetHistory(drawing)

    expect(forgotten.document).toBe(drawing.document)
    expect(forgotten.inProgressOrder).toEqual(['c'])
    expect(forgotten.knownStrokeIds).toBe(drawing.knownStrokeIds)
    expect(forgotten.history).toEqual({
      ...drawing.history,
      past: [],
      future: [],
    })
    const ended = drawingReducer(forgotten, {
      type: 'stroke.end',
      strokeId: 'c',
      pointCount: 1,
    })
    expect(drawingReducer(ended, { type: 'drawing.redo' })).toBe(ended)
    const undoneOnce = drawingReducer(ended, { type: 'drawing.undo' })
    expect(undoneOnce.document).toBe(forgotten.document)
    expect(drawingReducer(undoneOnce, { type: 'drawing.undo' })).toBe(
      undoneOnce,
    )
  })

  it('returns the same state when there is no history to forget', () => {
    const fresh = createDrawingState()
    expect(forgetHistory(fresh)).toBe(fresh)
  })
})

describe('isStrokeAction', () => {
  it.each<{ action: DrawingAction; stroke: boolean }>([
    { action: begin('a'), stroke: true },
    {
      action: {
        type: 'stroke.append',
        strokeId: 'a',
        startPointIndex: 1,
        points: [{ x: 0.2, y: 0.2 }],
      },
      stroke: true,
    },
    {
      action: { type: 'stroke.end', strokeId: 'a', pointCount: 1 },
      stroke: true,
    },
    { action: { type: 'stroke.delete', strokeId: 'a' }, stroke: false },
    { action: { type: 'drawing.clear' }, stroke: false },
    { action: { type: 'drawing.undo' }, stroke: false },
    { action: { type: 'drawing.redo' }, stroke: false },
  ])('says $action.type is a stroke action: $stroke', ({ action, stroke }) => {
    expect(isStrokeAction(action)).toBe(stroke)
  })
})
