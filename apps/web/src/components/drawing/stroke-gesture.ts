import type {
  DrawingAction,
  NormalizedPoint,
  Stroke,
  StrokeStyle,
} from '@drawing-games/drawing-model'

import { randomId } from '@/lib/random-id'

export const TAP_MOVEMENT_THRESHOLD_PX = 3

export interface PaperSize {
  readonly width: number
  readonly height: number
}

interface ActiveStroke {
  readonly pointerId: number
  readonly strokeId: string
  readonly style: StrokeStyle
  readonly startPoint: NormalizedPoint
  samplesAwaitingDragThreshold: NormalizedPoint[]
  points: NormalizedPoint[]
  dragStarted: boolean
}

export function createStrokeId(): string {
  return `s${randomId(14)}`
}

export class StrokeGesture {
  private active: ActiveStroke | null = null

  get activePointerId(): number | null {
    return this.active?.pointerId ?? null
  }

  get liveStroke(): Stroke | null {
    const active = this.active
    return active
      ? { id: active.strokeId, style: active.style, points: active.points }
      : null
  }

  begin(
    pointerId: number,
    point: NormalizedPoint,
    style: StrokeStyle,
    strokeId: string = createStrokeId(),
  ): DrawingAction[] {
    if (this.active) return []
    this.active = {
      pointerId,
      strokeId,
      style,
      startPoint: point,
      samplesAwaitingDragThreshold: [],
      points: [point],
      dragStarted: false,
    }
    return [{ type: 'stroke.begin', strokeId, point, style }]
  }

  move(
    pointerId: number,
    samples: readonly NormalizedPoint[],
    paper: PaperSize,
  ): DrawingAction[] {
    const active = this.active
    if (!active || active.pointerId !== pointerId) return []

    const previous = active.dragStarted
      ? (active.points.at(-1) ?? active.startPoint)
      : (active.samplesAwaitingDragThreshold.at(-1) ?? active.startPoint)
    const fresh = distinctPoints(previous, samples)
    if (fresh.length === 0) return []

    if (!active.dragStarted) {
      active.samplesAwaitingDragThreshold.push(...fresh)
      const movedBeyondTap = active.samplesAwaitingDragThreshold.some(
        (point) =>
          distanceInPixels(active.startPoint, point, paper) >
          TAP_MOVEMENT_THRESHOLD_PX,
      )
      if (!movedBeyondTap) return []
      active.dragStarted = true
    }

    const points =
      active.samplesAwaitingDragThreshold.length > 0
        ? active.samplesAwaitingDragThreshold.splice(0)
        : fresh
    const startPointIndex = active.points.length
    active.points = [...active.points, ...points]
    return [
      {
        type: 'stroke.append',
        strokeId: active.strokeId,
        startPointIndex,
        points,
      },
    ]
  }

  end(
    pointerId: number,
    samples: readonly NormalizedPoint[],
    paper: PaperSize,
  ): DrawingAction[] {
    const active = this.active
    if (!active || active.pointerId !== pointerId) return []
    const ops = this.move(pointerId, samples, paper)
    this.active = null
    return [
      ...ops,
      {
        type: 'stroke.end',
        strokeId: active.strokeId,
        pointCount: active.points.length,
      },
    ]
  }

  cancel(pointerId?: number): DrawingAction[] {
    const active = this.active
    if (
      !active ||
      (pointerId !== undefined && active.pointerId !== pointerId)
    ) {
      return []
    }
    this.active = null
    return [{ type: 'stroke.delete', strokeId: active.strokeId }]
  }
}

function distinctPoints(
  previous: NormalizedPoint,
  points: readonly NormalizedPoint[],
): NormalizedPoint[] {
  const distinct: NormalizedPoint[] = []
  let last = previous
  for (const point of points) {
    if (point.x === last.x && point.y === last.y) continue
    distinct.push(point)
    last = point
  }
  return distinct
}

function distanceInPixels(
  start: NormalizedPoint,
  end: NormalizedPoint,
  paper: PaperSize,
): number {
  return Math.hypot(
    (end.x - start.x) * paper.width,
    (end.y - start.y) * paper.height,
  )
}

export function normalizePointer(
  sample: {
    readonly clientX: number
    readonly clientY: number
    readonly pressure: number
  },
  rect: {
    readonly left: number
    readonly top: number
    readonly width: number
    readonly height: number
  },
): NormalizedPoint {
  const x = clampUnit((sample.clientX - rect.left) / Math.max(1, rect.width))
  const y = clampUnit((sample.clientY - rect.top) / Math.max(1, rect.height))
  const pressure = sample.pressure > 0 ? clampUnit(sample.pressure) : undefined
  return pressure === undefined ? { x, y } : { x, y, pressure }
}

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value))
}
