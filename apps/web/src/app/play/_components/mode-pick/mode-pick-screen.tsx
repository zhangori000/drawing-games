'use client'

import type { ModePickView, RoundMode } from '@drawing-games/game-core'
import { useId, useState, type CSSProperties } from 'react'

import { useRoomSession } from '../room-session'

// The server draws the mode, the hole and the two detour holes (game-core
// mode-pick.ts), so every phone plays the same run. This screen only draws it.

const SIZE = 320
const CENTER = SIZE / 2
const RING = 104
// More than six holes (three modes) get a wider ring on a wider floor, so
// holes, flags and labels keep their size without touching.
const WIDE_PAD = 40
const WIDE_RING = 136
const CELL = 4
const HOLE_RX = 22
const HOLE_RY = 16
const SPRITE_PX = 3
const FLAG_PX = 3
// A pennant pointing away from the pole, widest in the middle.
const PENNANT_ROWS = [3, 5, 7, 5, 3]
const POLE_HEIGHT = 36

const MODE_INFO: Readonly<
  Record<RoundMode, { readonly name: string; readonly line: string }>
> = {
  normal: {
    name: 'Normal',
    line: 'One word per team. Guess fast for more points.',
  },
  frenzy: {
    name: 'Frenzy',
    line: 'Your drawer gets three words at once. Guess any board, 100 each.',
  },
}

function modeInfo(mode: RoundMode) {
  return MODE_INFO[mode] ?? { name: 'New mode', line: '' }
}

const MODE_VARS: Readonly<
  Record<
    RoundMode,
    { readonly mat: string; readonly edge: string; readonly ink: string }
  >
> = {
  normal: {
    mat: 'var(--mode-normal-soft)',
    edge: 'var(--mode-normal)',
    ink: 'var(--mode-normal-ink)',
  },
  frenzy: {
    mat: 'var(--mode-frenzy-soft)',
    edge: 'var(--mode-frenzy)',
    ink: 'var(--mode-frenzy-ink)',
  },
}

// Top-down pixel mouse, nose up. b outline, a eye, c fur, d back stripe, e pink.
const MOUSE_BODY = [
  '....b....',
  '...beb...',
  '..bcccb..',
  '.bacccab.',
  'bebcccbeb',
  'beeccceeb',
  'bbcccccbb',
  '.bccdccb.',
  '.bccdccb.',
  '.bcccccb.',
  '.bcccccb.',
  '..bcccb..',
  '...bcb...',
]
const MOUSE_TAIL = [
  '....e....',
  '...e.....',
  '..e......',
  '..e......',
  '...e.....',
]
const MOUSE_COLORS: Readonly<Record<string, string>> = {
  a: '#151312',
  b: '#3a3330',
  c: '#a59e97',
  d: '#c4bdb5',
  e: '#e79aa4',
}
// The pivot sits mid-body, so the nose is 21px ahead of it.
const PIVOT_X = (9 * SPRITE_PX) / 2
const PIVOT_Y = 7 * SPRITE_PX
const TAIL_TOP = MOUSE_BODY.length * SPRITE_PX

interface Point {
  readonly x: number
  readonly y: number
}

function pointAt(angle: number, radius: number): Point {
  const radians = ((angle - 90) * Math.PI) / 180
  return {
    x: CENTER + radius * Math.cos(radians),
    y: CENTER + radius * Math.sin(radians),
  }
}

function snap(value: number): number {
  return Math.round(value / CELL) * CELL
}

function facing(from: Point, to: Point): number {
  return (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI + 90
}

/** Turns by the short way round, so the mouse never spins a full circle. */
function turnTo(previous: number, next: number): number {
  let delta = (next - previous) % 360
  if (delta > 180) delta -= 360
  if (delta < -180) delta += 360
  return previous + delta
}

interface Cell {
  readonly x: number
  readonly y: number
  readonly fill: string
}

function holeCells(center: Point): Cell[] {
  const cells: Cell[] = []
  for (let gy = -6; gy < 6; gy += 1) {
    for (let gx = -7; gx < 7; gx += 1) {
      const x = gx * CELL + CELL / 2
      const y = gy * CELL + CELL / 2
      const inner = (x / HOLE_RX) ** 2 + (y / HOLE_RY) ** 2
      const outer = (x / (HOLE_RX + 4)) ** 2 + (y / (HOLE_RY + 4)) ** 2
      if (inner <= 1) {
        cells.push({
          x: center.x + gx * CELL,
          y: center.y + gy * CELL,
          fill: gy < -2 ? 'var(--mp-hole-lip)' : 'var(--mp-hole)',
        })
      } else if (outer <= 1) {
        cells.push({
          x: center.x + gx * CELL,
          y: center.y + gy * CELL,
          fill: 'var(--mp-hole-rim)',
        })
      }
    }
  }
  return cells
}

function floorSeams(pad: number): Cell[] {
  const seams: Cell[] = []
  const span = SIZE + pad * 2
  for (let row = 0; row < span / 24; row += 1) {
    const y = row * 24 + 20 - pad
    seams.push({ x: -pad, y, fill: 'var(--mp-floor-line)' })
    const offset = (row % 2 === 0 ? 40 : 96) - pad
    for (let x = offset; x < SIZE + pad; x += 112) {
      seams.push({ x, y: y - 20, fill: 'var(--mp-floor-line)' })
    }
  }
  return seams
}

const SEAMS = floorSeams(0)
const WIDE_SEAMS = floorSeams(WIDE_PAD)

const DUST = [
  { dx: -14, dy: -6 },
  { dx: -9, dy: 10 },
  { dx: 0, dy: -14 },
  { dx: 10, dy: 11 },
  { dx: 15, dy: -5 },
  { dx: 4, dy: 15 },
]

// Squares thrown out of the picked hole: up and out, then they fall.
const CONFETTI = [
  { dx: -44, dy: -34, tint: 0 },
  { dx: -30, dy: -56, tint: 1 },
  { dx: -12, dy: -66, tint: 2 },
  { dx: 6, dy: -72, tint: 0 },
  { dx: 22, dy: -60, tint: 1 },
  { dx: 38, dy: -44, tint: 2 },
  { dx: 52, dy: -22, tint: 0 },
  { dx: -54, dy: -14, tint: 1 },
  { dx: -22, dy: -40, tint: 2 },
  { dx: 14, dy: -42, tint: 0 },
]

// The mouse's three runs, as fractions of the whole pick (see mp-walk).
const RUNS = [
  { from: 0.12, to: 0.26 },
  { from: 0.37, to: 0.5 },
  { from: 0.58, to: 0.67 },
] as const
const PRINTS_PER_RUN = [0.3, 0.55, 0.8]
const PRINT_LIFE = 0.3
// mp-walk eases each run with cubic-bezier(0.45, 0, 0.35, 1).
const WALK_EASE = { x1: 0.45, y1: 0, x2: 0.35, y2: 1 }

function bezier(a: number, b: number, t: number): number {
  const u = 1 - t
  return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t
}

/** How far through a run (in time) the mouse is when it has covered `distance` of it. */
function timeAtDistance(distance: number): number {
  let low = 0
  let high = 1
  for (let step = 0; step < 20; step += 1) {
    const middle = (low + high) / 2
    if (bezier(WALK_EASE.y1, WALK_EASE.y2, middle) < distance) low = middle
    else high = middle
  }
  return bezier(WALK_EASE.x1, WALK_EASE.x2, (low + high) / 2)
}

interface PawPrint {
  readonly at: Point
  readonly angle: number
  /** When the mouse has just passed, as a fraction of the whole pick. */
  readonly appears: number
}

function pawPrints(path: readonly Point[]): PawPrint[] {
  return RUNS.flatMap((run, index) => {
    const from = path[index]
    const to = path[index + 1]
    if (!from || !to) return []
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    if (length < 24) return []
    return PRINTS_PER_RUN.map((distance, step) => {
      // Left and right feet land either side of the line the mouse runs.
      const side = step % 2 === 0 ? 5 : -5
      const nx = -(to.y - from.y) / length
      const ny = (to.x - from.x) / length
      return {
        at: {
          x: from.x + (to.x - from.x) * distance + nx * side,
          y: from.y + (to.y - from.y) * distance + ny * side,
        },
        angle: facing(from, to),
        // The body is about 30px long behind its pivot.
        appears:
          run.from +
          (run.to - run.from) *
            timeAtDistance(Math.min(1, distance + 30 / length)),
      }
    })
  })
}

const KEYFRAMES = `
.mp-anim { animation-fill-mode: both; animation-iteration-count: 1; }
@keyframes mp-glass {
  0%, 6% { transform: translateY(0); opacity: 1; }
  15%, 100% { transform: translateY(-46px); opacity: 0; }
}
@keyframes mp-walk {
  0%, 12% { transform: translate(var(--sx), var(--sy)) rotate(var(--r1)) scale(1); opacity: 1; }
  26% { transform: translate(var(--ax), var(--ay)) rotate(var(--r1)) scale(1); }
  28% { transform: translate(var(--ax), var(--ay)) rotate(calc(var(--r1) - 16deg)) scale(1); }
  30% { transform: translate(var(--ax), var(--ay)) rotate(calc(var(--r1) + 16deg)) scale(1); }
  32% { transform: translate(var(--ax), var(--ay)) rotate(calc(var(--r1) - 8deg)) scale(1); }
  33% { transform: translate(var(--ax), var(--ay)) rotate(var(--r1)) scale(1); }
  37% { transform: translate(var(--ax), var(--ay)) rotate(var(--r2)) scale(1); }
  50% { transform: translate(var(--bx), var(--by)) rotate(var(--r2)) scale(1); }
  52% { transform: translate(var(--bx), var(--by)) rotate(calc(var(--r2) + 16deg)) scale(1); }
  54% { transform: translate(var(--bx), var(--by)) rotate(calc(var(--r2) - 16deg)) scale(1); }
  55% { transform: translate(var(--bx), var(--by)) rotate(var(--r2)) scale(1); }
  58% { transform: translate(var(--bx), var(--by)) rotate(var(--r3)) scale(1); }
  67% { transform: translate(var(--rx), var(--ry)) rotate(var(--r3)) scale(1); }
  70% { transform: translate(var(--rx), var(--ry)) rotate(var(--r4)) scale(1); }
  73% { transform: translate(var(--cx), var(--cy)) rotate(var(--r4)) scale(1);
        animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.45); }
  81% { transform: translate(var(--dx), var(--dy)) rotate(var(--r4)) scale(0.62); opacity: 1; }
  93% { transform: translate(var(--dx), var(--dy)) rotate(var(--r4)) scale(0.62); opacity: 1; }
  95%, 100% { transform: translate(var(--dx), var(--dy)) rotate(var(--r4)) scale(0.62); opacity: 0; }
}
@keyframes mp-scurry {
  0%, 100% { transform: rotate(-4deg); }
  50% { transform: rotate(4deg); }
}
@keyframes mp-tail {
  0%, 80% { transform: rotate(0deg) translateY(0); }
  83% { transform: rotate(28deg) translateY(0); }
  86% { transform: rotate(-28deg) translateY(0); }
  89% { transform: rotate(22deg) translateY(0); }
  91% { transform: rotate(0deg) translateY(0); }
  94%, 100% { transform: rotate(0deg) translateY(-16px); }
}
@keyframes mp-dust {
  0%, 74% { transform: translate(0, 0); opacity: 0; }
  76% { transform: translate(0, 0); opacity: 1; }
  86%, 100% { transform: translate(var(--px), var(--py)); opacity: 0; }
}
@keyframes mp-gulp {
  0%, 80% { transform: scale(1, 1); }
  83% { transform: scale(1.14, 0.88); }
  86% { transform: scale(0.94, 1.08); }
  89%, 100% { transform: scale(1, 1); }
}
@keyframes mp-eyes {
  0%, 88% { opacity: 0; transform: scaleY(1); }
  90% { opacity: 1; transform: scaleY(1); }
  94% { opacity: 1; transform: scaleY(0.1); }
  96%, 100% { opacity: 1; transform: scaleY(1); }
}
@keyframes mp-wave {
  0%, 100% { transform: scaleX(1) skewY(0deg); }
  50% { transform: scaleX(0.8) skewY(4deg); }
}
@keyframes mp-flag-pop {
  0%, 83% { transform: translateY(0); }
  87% { transform: translateY(-10px); }
  91%, 100% { transform: translateY(-5px); }
}
@keyframes mp-sniff-a {
  0%, 25%, 34%, 100% { transform: rotate(0deg); }
  27%, 31% { transform: rotate(-9deg); }
  29%, 33% { transform: rotate(9deg); }
}
@keyframes mp-sniff-b {
  0%, 49%, 56%, 100% { transform: rotate(0deg); }
  51%, 55% { transform: rotate(9deg); }
  53% { transform: rotate(-9deg); }
}
@keyframes mp-print {
  0% { opacity: 0; }
  6% { opacity: 0.95; }
  55% { opacity: 0.75; }
  100% { opacity: 0; }
}
@keyframes mp-ring {
  0%, 82% { transform: scale(0.5); opacity: 0; }
  84% { transform: scale(0.6); opacity: 0.9; }
  95%, 100% { transform: scale(2.4); opacity: 0; }
}
@keyframes mp-confetti {
  0%, 83% { transform: translate(0, 0) rotate(0deg); opacity: 0; }
  85% { transform: translate(0, 0) rotate(0deg); opacity: 1; }
  93% { transform: translate(var(--px), var(--py)) rotate(140deg); opacity: 1; }
  100% { transform: translate(var(--px), calc(var(--py) + 14px)) rotate(220deg); opacity: 0; }
}
@keyframes mp-dim {
  0%, 82% { opacity: 1; }
  88%, 100% { opacity: 0.38; }
}
@keyframes mp-text {
  0%, 85% { opacity: 0; transform: scale(1.3); }
  89% { opacity: 1; transform: scale(0.96); }
  92%, 100% { opacity: 1; transform: scale(1); }
}
@media (prefers-reduced-motion: reduce) {
  .mp-mouse { display: none; }
  .mp-anim { animation: none !important; }
  .mp-final { opacity: 1 !important; transform: none !important; }
  .mp-faded { opacity: 0.38 !important; }
}
`

function px(value: number): string {
  return `${Math.round(value)}px`
}

function deg(value: number): string {
  return `${Math.round(value)}deg`
}

export function ModePickScreen({ pick }: { readonly pick: ModePickView }) {
  const { serverNow } = useRoomSession()
  // Read once: a phone that joins late starts the run part way through.
  const [elapsedMs] = useState(() =>
    Math.max(0, Math.min(pick.durationMs, serverNow() - pick.startedAtMs)),
  )
  return <MousePick pick={pick} elapsedMs={elapsedMs} />
}

/** Draws one run of the mouse. Pure: the pick and the start offset decide it. */
export function MousePick({
  pick,
  elapsedMs,
}: {
  readonly pick: ModePickView
  readonly elapsedMs: number
}) {
  const clipId = `mp-dive-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`
  const count = Math.max(1, pick.holes.length)
  const wide = count > 6
  const ring = wide ? WIDE_RING : RING
  const pad = wide ? WIDE_PAD : 0
  const seams = wide ? WIDE_SEAMS : SEAMS
  const holes = pick.holes.map((mode, index) => {
    const angle = (index * 360) / count
    const raw = pointAt(angle, ring)
    return { mode, angle, at: { x: snap(raw.x), y: snap(raw.y) } }
  })
  const target = holes[pick.hole] ?? holes[0]
  const first = holes[pick.detours[0] ?? -1] ?? target
  const second = holes[pick.detours[1] ?? -1] ?? target
  const info = modeInfo(pick.picked)

  const start = { x: CENTER, y: CENTER }
  const pointA = target && first ? pointAt(first.angle, ring * 0.5) : start
  const pointB = target && second ? pointAt(second.angle, ring * 0.46) : start
  const targetAngle = target?.angle ?? 0
  const rim = pointAt(targetAngle, ring - 38)
  const crouch = pointAt(targetAngle, ring - 34)
  const dive = pointAt(targetAngle, ring + 3)
  const r1 = facing(start, pointA)
  const r2 = turnTo(r1, facing(pointA, pointB))
  const r3 = turnTo(r2, facing(pointB, rim))
  const r4 = turnTo(r3, targetAngle)
  const walkVars = {
    '--sx': px(start.x),
    '--sy': px(start.y),
    '--ax': px(pointA.x),
    '--ay': px(pointA.y),
    '--bx': px(pointB.x),
    '--by': px(pointB.y),
    '--rx': px(rim.x),
    '--ry': px(rim.y),
    '--cx': px(crouch.x),
    '--cy': px(crouch.y),
    '--dx': px(dive.x),
    '--dy': px(dive.y),
    '--r1': deg(r1),
    '--r2': deg(r2),
    '--r3': deg(r3),
    '--r4': deg(r4),
  } as CSSProperties

  const duration = `${pick.durationMs}ms`
  const delay = `${-elapsedMs}ms`
  const timing = (name: string, easing = 'linear'): CSSProperties => ({
    animationName: name,
    animationDuration: duration,
    animationTimingFunction: easing,
    animationDelay: delay,
  })
  const targetAt = target?.at ?? start
  const prints = pawPrints([start, pointA, pointB, rim])
  const sniffOf = (index: number): string | null =>
    index === pick.hole
      ? null
      : index === pick.detours[0]
        ? 'mp-sniff-a'
        : index === pick.detours[1]
          ? 'mp-sniff-b'
          : null
  const entry = pointAt(targetAngle, ring - HOLE_RY - 2)

  return (
    <div
      className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 overflow-x-clip px-4 py-4"
      data-testid="mode-pick"
    >
      <style>{KEYFRAMES}</style>
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-ink/45">
        Round {pick.roundNumber}
      </p>
      <ul className="flex flex-wrap justify-center gap-x-3 gap-y-1 font-mono text-[10px] font-bold uppercase tracking-[0.06em]">
        {pick.modes.map((mode) => (
          <li
            key={mode}
            className="flex items-center gap-1.5"
            style={{ color: MODE_VARS[mode]?.ink }}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 12 14"
              className="h-3 w-2.5"
              shapeRendering="crispEdges"
            >
              <rect x={0} y={0} width={2} height={14} fill="#6b4f36" />
              <path
                d="M2 1h4v1h3v1h3v2h-3v1h-3v1h-4Z"
                style={{ fill: MODE_VARS[mode]?.edge }}
              />
            </svg>
            {modeInfo(mode).name}
          </li>
        ))}
      </ul>
      <svg
        viewBox={`${-pad} ${-pad} ${SIZE + pad * 2} ${SIZE + pad * 2}`}
        className="w-full max-w-[min(20rem,52dvh)]"
        shapeRendering="crispEdges"
        role="img"
        aria-label={`A mouse runs to one of ${count} holes and picks ${info.name}.`}
      >
        <defs>
          <clipPath id={clipId}>
            <path
              clipRule="evenodd"
              d={`M${-pad} ${-pad}H${SIZE + pad}V${SIZE + pad}H${-pad}Z M${targetAt.x - HOLE_RX + 1} ${targetAt.y} a${HOLE_RX - 1} ${HOLE_RY - 1} 0 1 0 ${2 * (HOLE_RX - 1)} 0 a${HOLE_RX - 1} ${HOLE_RY - 1} 0 1 0 ${-2 * (HOLE_RX - 1)} 0Z`}
            />
          </clipPath>
        </defs>
        <rect
          x={-pad}
          y={-pad}
          width={SIZE + pad * 2}
          height={SIZE + pad * 2}
          style={{ fill: 'var(--mp-floor)' }}
        />
        {seams.map((seam, index) => (
          <rect
            key={index}
            x={seam.x}
            y={seam.y}
            width={seam.x === -pad ? SIZE + pad * 2 : CELL}
            height={seam.x === -pad ? CELL : 20}
            style={{ fill: seam.fill }}
          />
        ))}
        {holes.map((hole, index) => {
          const picked = index === pick.hole
          const colors = MODE_VARS[hole.mode] ?? MODE_VARS.normal
          return (
            <g
              key={index}
              className={picked ? undefined : 'mp-anim mp-faded'}
              style={picked ? undefined : timing('mp-dim')}
            >
              <g
                className={picked ? 'mp-anim' : undefined}
                style={
                  picked
                    ? {
                        transformOrigin: `${hole.at.x}px ${hole.at.y}px`,
                        ...timing('mp-gulp', 'ease-out'),
                      }
                    : undefined
                }
              >
                {holeCells(hole.at).map((cell) => (
                  <rect
                    key={`${cell.x}-${cell.y}`}
                    x={cell.x}
                    y={cell.y}
                    width={CELL}
                    height={CELL}
                    style={{ fill: cell.fill }}
                  />
                ))}
              </g>
              {picked ? (
                <g
                  className="mp-anim mp-final"
                  style={{
                    transformOrigin: `${hole.at.x}px ${hole.at.y + 2}px`,
                    ...timing('mp-eyes'),
                  }}
                >
                  <rect
                    x={hole.at.x - 8}
                    y={hole.at.y}
                    width={4}
                    height={4}
                    fill="#f6efe2"
                  />
                  <rect
                    x={hole.at.x + 4}
                    y={hole.at.y}
                    width={4}
                    height={4}
                    fill="#f6efe2"
                  />
                </g>
              ) : null}
              <Flag
                at={hole.at}
                color={colors.edge}
                shade={colors.ink}
                waveDelay={`${-index * 170}ms`}
                popStyle={
                  picked
                    ? {
                        className: 'mp-anim mp-final',
                        style: timing('mp-flag-pop', 'ease-out'),
                      }
                    : sniffOf(index)
                      ? {
                          className: 'mp-anim',
                          style: {
                            transformOrigin: `${hole.at.x + HOLE_RX + 6}px ${hole.at.y + 6}px`,
                            ...timing(sniffOf(index) ?? '', 'ease-in-out'),
                          },
                        }
                      : null
                }
              />
              <text
                x={hole.at.x}
                y={hole.at.y + HOLE_RY + 18}
                textAnchor="middle"
                fontSize={10}
                fontWeight={800}
                letterSpacing="0.06em"
                style={{
                  fill: colors.ink,
                  fontFamily: 'var(--font-mono)',
                  textTransform: 'uppercase',
                }}
              >
                {modeInfo(hole.mode).name}
              </text>
            </g>
          )
        })}
        <g className="mp-mouse">
          {prints.map((print, index) => (
            <g
              key={`print-${index}`}
              className="mp-anim"
              style={{
                animationName: 'mp-print',
                animationDuration: `${pick.durationMs * PRINT_LIFE}ms`,
                animationTimingFunction: 'linear',
                animationDelay: `${pick.durationMs * print.appears - elapsedMs}ms`,
              }}
            >
              <g
                transform={`translate(${Math.round(print.at.x)} ${Math.round(print.at.y)}) rotate(${Math.round(print.angle)})`}
                style={{ fill: 'var(--mp-dust)' }}
              >
                <rect x={-2} y={0} width={4} height={4} />
                <rect x={-4} y={-4} width={2} height={2} />
                <rect x={-1} y={-5} width={2} height={2} />
                <rect x={2} y={-4} width={2} height={2} />
              </g>
            </g>
          ))}
          <ellipse
            className="mp-anim"
            cx={targetAt.x}
            cy={targetAt.y}
            rx={HOLE_RX + 6}
            ry={HOLE_RY + 6}
            fill="none"
            strokeWidth={4}
            shapeRendering="geometricPrecision"
            style={{
              stroke: (MODE_VARS[pick.picked] ?? MODE_VARS.normal).edge,
              transformOrigin: `${targetAt.x}px ${targetAt.y}px`,
              ...timing('mp-ring', 'ease-out'),
            }}
          />
          {CONFETTI.map((piece, index) => {
            const colors = MODE_VARS[pick.picked] ?? MODE_VARS.normal
            const fill =
              piece.tint === 0
                ? colors.edge
                : piece.tint === 1
                  ? colors.ink
                  : '#e9c46a'
            return (
              <rect
                key={`confetti-${index}`}
                className="mp-anim"
                x={targetAt.x - 3}
                y={targetAt.y - 3}
                width={6}
                height={6}
                style={
                  {
                    fill,
                    transformBox: 'fill-box',
                    transformOrigin: 'center',
                    '--px': px(piece.dx),
                    '--py': px(piece.dy),
                    ...timing('mp-confetti', 'ease-out'),
                  } as CSSProperties
                }
              />
            )
          })}
          {DUST.map((speck, index) => (
            <rect
              key={index}
              className="mp-anim"
              x={entry.x - 2}
              y={entry.y - 2}
              width={4}
              height={4}
              style={
                {
                  fill: 'var(--mp-dust)',
                  '--px': px(speck.dx),
                  '--py': px(speck.dy),
                  ...timing('mp-dust', 'ease-out'),
                } as CSSProperties
              }
            />
          ))}
          <g clipPath={`url(#${clipId})`}>
            <g
              className="mp-anim"
              style={{
                ...walkVars,
                ...timing('mp-walk', 'cubic-bezier(0.45, 0, 0.35, 1)'),
              }}
            >
              <g style={{ animation: 'mp-scurry 150ms linear infinite' }}>
                <g transform={`translate(${-PIVOT_X} ${-PIVOT_Y})`}>
                  <Sprite rows={MOUSE_BODY} />
                  <g
                    className="mp-anim"
                    style={{
                      transformOrigin: `${PIVOT_X}px ${TAIL_TOP}px`,
                      ...timing('mp-tail', 'ease-in-out'),
                    }}
                  >
                    <Sprite rows={MOUSE_TAIL} top={TAIL_TOP} />
                  </g>
                </g>
              </g>
            </g>
          </g>
          <g
            className="mp-anim"
            style={timing('mp-glass', 'cubic-bezier(0.4, 0, 0.7, 1)')}
          >
            <circle
              cx={CENTER}
              cy={CENTER}
              r={32}
              fill="#dceef5"
              fillOpacity={0.35}
              stroke="#ffffff"
              strokeOpacity={0.9}
              strokeWidth={3}
              shapeRendering="geometricPrecision"
            />
            <rect
              x={CENTER - 20}
              y={CENTER - 20}
              width={4}
              height={8}
              fill="#ffffff"
              fillOpacity={0.9}
            />
            <rect
              x={CENTER - 16}
              y={CENTER - 24}
              width={8}
              height={4}
              fill="#ffffff"
              fillOpacity={0.9}
            />
          </g>
        </g>
      </svg>
      <div
        className="mp-anim mp-final text-center"
        style={timing('mp-text', 'ease-out')}
        aria-live="polite"
      >
        <p className="text-2xl font-bold tracking-[-0.02em]">
          Next round:{' '}
          <span
            style={{ color: (MODE_VARS[pick.picked] ?? MODE_VARS.normal).ink }}
          >
            {info.name}
          </span>
        </p>
        <p className="text-sm font-semibold text-ink/60">{info.line}</p>
      </div>
    </div>
  )
}

function Flag({
  at,
  color,
  shade,
  waveDelay,
  popStyle,
}: {
  readonly at: Point
  readonly color: string
  readonly shade: string
  readonly waveDelay: string
  readonly popStyle: {
    readonly className: string
    readonly style: CSSProperties
  } | null
}) {
  const poleX = at.x + HOLE_RX + 6
  const poleTop = at.y - POLE_HEIGHT + 6
  return (
    <g>
      <rect
        x={poleX - FLAG_PX}
        y={at.y + 4}
        width={FLAG_PX * 3}
        height={FLAG_PX}
        style={{ fill: 'var(--mp-floor-line)' }}
      />
      <g className={popStyle?.className} style={popStyle?.style}>
        <rect
          x={poleX}
          y={poleTop}
          width={FLAG_PX}
          height={POLE_HEIGHT}
          fill="#6b4f36"
        />
        <rect
          x={poleX - 1}
          y={poleTop - FLAG_PX}
          width={FLAG_PX + 2}
          height={FLAG_PX}
          fill="#e9c46a"
        />
        <g
          style={{
            transformOrigin: `${poleX + FLAG_PX}px ${poleTop + 8}px`,
            animation: `mp-wave 1100ms ease-in-out ${waveDelay} infinite`,
          }}
        >
          {PENNANT_ROWS.map((width, row) => (
            <rect
              key={row}
              x={poleX + FLAG_PX}
              y={poleTop + row * FLAG_PX}
              width={width * FLAG_PX}
              height={FLAG_PX}
              style={{
                fill: row === PENNANT_ROWS.length - 1 ? shade : color,
              }}
            />
          ))}
        </g>
      </g>
    </g>
  )
}

function Sprite({
  rows,
  top = 0,
}: {
  readonly rows: readonly string[]
  readonly top?: number
}) {
  return (
    <>
      {rows.flatMap((row, y) =>
        [...row].flatMap((key, x) =>
          key === '.'
            ? []
            : [
                <rect
                  key={`${x}-${y}`}
                  x={x * SPRITE_PX}
                  y={top + y * SPRITE_PX}
                  width={SPRITE_PX}
                  height={SPRITE_PX}
                  fill={MOUSE_COLORS[key]}
                />,
              ],
        ),
      )}
    </>
  )
}
