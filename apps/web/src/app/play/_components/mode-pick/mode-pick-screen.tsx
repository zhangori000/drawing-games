'use client'

import type { ModePickView, RoundMode } from '@drawing-games/game-core'
import { useState } from 'react'

import { useRoomSession } from '../room-session'

const CENTER = 160
const HOLE_RADIUS = 108
const LANE_RADIUS = 72
const HOLES_PER_MODE = 3

const MODE_INFO: Readonly<
  Record<RoundMode, { readonly name: string; readonly line: string }>
> = {
  normal: {
    name: 'Normal',
    line: 'One word per team. Guess fast for more points.',
  },
  frenzy: {
    name: 'Frenzy',
    line: 'Three boards each, easy words, 100 per word.',
  },
}

function modeInfo(mode: RoundMode) {
  return MODE_INFO[mode] ?? { name: 'New mode', line: 'Something new!' }
}

interface Hole {
  readonly mode: RoundMode
  readonly angle: number
}

function holesFor(modes: readonly RoundMode[]): Hole[] {
  const count = modes.length * HOLES_PER_MODE
  return Array.from({ length: count }, (_, index) => ({
    mode: modes[index % modes.length] as RoundMode,
    angle: (index * 360) / count,
  }))
}

function pointAt(angle: number, radius: number) {
  const radians = ((angle - 90) * Math.PI) / 180
  return {
    x: CENTER + radius * Math.cos(radians),
    y: CENTER + radius * Math.sin(radians),
  }
}

const KEYFRAMES = `
@keyframes hm-glass {
  0%, 7.5% { transform: translateY(0) rotate(0); opacity: 1; }
  17.5%, 100% { transform: translateY(-110px) rotate(8deg); opacity: 0; }
}
@keyframes hm-reach {
  0%, 17.5% { transform: translateY(0) scale(1); opacity: 1; }
  21%, 60% { transform: translateY(-${LANE_RADIUS}px) scale(1); opacity: 1; }
  70%, 100% { transform: translateY(-${HOLE_RADIUS}px) scale(0.3); opacity: 0; }
}
@keyframes hm-orbit {
  0%, 21% { transform: rotate(0deg); }
  60%, 100% { transform: rotate(var(--hm-final)); }
}
@keyframes hm-bob {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-2px); }
}
@keyframes hm-nose {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.35); }
}
@keyframes hm-hole {
  0%, 68% { transform: scale(1); }
  74% { transform: scale(1.18); }
  80%, 100% { transform: scale(1.08); }
}
@keyframes hm-glow {
  0%, 68% { opacity: 0; }
  76%, 100% { opacity: 1; }
}
@keyframes hm-text {
  0%, 70% { opacity: 0; transform: translateY(6px); }
  77.5%, 100% { opacity: 1; transform: translateY(0); }
}
@media (prefers-reduced-motion: reduce) {
  .hm-moving { display: none; }
  .hm-still { display: inline; }
  .hm-anim { animation: none !important; opacity: 1 !important; transform: none !important; }
}
`

export function ModePickScreen({ pick }: { readonly pick: ModePickView }) {
  const { serverNow } = useRoomSession()
  const [elapsedMs] = useState(() =>
    Math.max(0, Math.min(pick.durationMs, serverNow() - pick.startedAtMs)),
  )
  const holes = holesFor(pick.modes)
  const candidates = holes.filter((hole) => hole.mode === pick.picked)
  const target = candidates[
    pick.roundNumber % Math.max(1, candidates.length)
  ] ??
    holes[0] ?? { mode: pick.picked, angle: 0 }
  const finalAngle = 360 + target.angle
  const duration = `${pick.durationMs}ms`
  const delay = `${-elapsedMs}ms`
  const timing = (name: string, easing = 'linear') => ({
    animation: `${name} ${duration} ${easing} ${delay} 1 both`,
  })
  const info = modeInfo(pick.picked)
  const peek = pointAt(target.angle, HOLE_RADIUS)

  return (
    <div
      className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-4 py-4"
      data-testid="mode-pick"
    >
      <style>{KEYFRAMES}</style>
      <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-black/55">
        Round {pick.roundNumber} · The hamster picks
      </p>
      <svg
        viewBox="0 0 320 320"
        className="w-full max-w-[min(20rem,55dvh)]"
        role="img"
        aria-label={`A hamster runs around a circle of holes and picks ${info.name}.`}
      >
        <circle cx={CENTER} cy={CENTER} r={150} fill="#efe3cf" />
        <circle
          cx={CENTER}
          cy={CENTER}
          r={150}
          fill="none"
          stroke="#e2d2b6"
          strokeWidth={4}
        />
        {holes.map((hole, index) => {
          const at = pointAt(hole.angle, HOLE_RADIUS)
          const label = { x: at.x, y: at.y + 30 }
          const picked = hole === target
          return (
            <g key={index}>
              <g
                className={picked ? 'hm-anim' : undefined}
                style={{
                  transformOrigin: `${at.x}px ${at.y}px`,
                  ...(picked ? timing('hm-hole', 'ease-out') : {}),
                }}
              >
                {picked ? (
                  <ellipse
                    className="hm-anim"
                    cx={at.x}
                    cy={at.y}
                    rx={31}
                    ry={23}
                    fill="#f5c84c"
                    style={timing('hm-glow')}
                  />
                ) : null}
                <ellipse cx={at.x} cy={at.y} rx={26} ry={18} fill="#d9c7a7" />
                <ellipse
                  cx={at.x}
                  cy={at.y + 2}
                  rx={22}
                  ry={14}
                  fill="#3b3127"
                />
              </g>
              <text
                x={label.x}
                y={label.y + 4}
                textAnchor="middle"
                fontSize={12}
                fontWeight={700}
                fill={picked ? '#181713' : '#7a6a55'}
              >
                {modeInfo(hole.mode).name}
              </text>
            </g>
          )
        })}
        <g className="hm-moving">
          <g
            className="hm-anim"
            style={{
              transformOrigin: `${CENTER}px ${CENTER}px`,
              ['--hm-final' as string]: `${finalAngle}deg`,
              ...timing('hm-orbit', 'cubic-bezier(0.2, 0.7, 0.3, 1)'),
            }}
          >
            <g
              className="hm-anim"
              style={{
                transformOrigin: `${CENTER}px ${CENTER}px`,
                ...timing('hm-reach', 'ease-in-out'),
              }}
            >
              <g style={{ animation: 'hm-bob 260ms ease-in-out infinite' }}>
                <Hamster />
              </g>
            </g>
          </g>
          <g
            className="hm-anim"
            style={{
              transformOrigin: `${CENTER}px ${CENTER + 30}px`,
              ...timing('hm-glass', 'ease-in'),
            }}
          >
            <path
              d={`M ${CENTER - 44} ${CENTER + 30} A 44 52 0 0 1 ${CENTER + 44} ${CENTER + 30} Z`}
              fill="rgba(255,255,255,0.28)"
              stroke="rgba(255,255,255,0.95)"
              strokeWidth={3}
            />
            <path
              d={`M ${CENTER - 26} ${CENTER - 4} Q ${CENTER - 22} ${CENTER - 18} ${CENTER - 10} ${CENTER - 22}`}
              fill="none"
              stroke="rgba(255,255,255,0.9)"
              strokeWidth={4}
              strokeLinecap="round"
            />
            <ellipse
              cx={CENTER}
              cy={CENTER + 32}
              rx={46}
              ry={6}
              fill="rgba(60,40,20,0.15)"
            />
          </g>
        </g>
        <g className="hm-still" style={{ display: 'none' }}>
          <g
            transform={`translate(${peek.x - CENTER} ${peek.y - CENTER - 10})`}
          >
            <Hamster headOnly />
          </g>
        </g>
      </svg>
      <div
        className="hm-anim text-center"
        style={timing('hm-text', 'ease-out')}
        aria-live="polite"
      >
        <p className="text-2xl font-bold tracking-[-0.02em]">
          Next round: {info.name}
        </p>
        <p className="text-sm font-semibold text-black/60">{info.line}</p>
      </div>
    </div>
  )
}

function Hamster({ headOnly = false }: { readonly headOnly?: boolean }) {
  const c = CENTER
  return (
    <g>
      {headOnly ? null : (
        <>
          <ellipse cx={c - 9} cy={c + 17} rx={5} ry={3.5} fill="#e8a39b" />
          <ellipse cx={c + 9} cy={c + 17} rx={5} ry={3.5} fill="#e8a39b" />
          <ellipse cx={c} cy={c + 4} rx={22} ry={17} fill="#d9a066" />
          <ellipse cx={c} cy={c + 8} rx={13} ry={10} fill="#f6e7cf" />
        </>
      )}
      <circle cx={c - 11} cy={c - 14} r={6} fill="#d9a066" />
      <circle cx={c - 11} cy={c - 14} r={3.2} fill="#f2b7ae" />
      <circle cx={c + 11} cy={c - 14} r={6} fill="#d9a066" />
      <circle cx={c + 11} cy={c - 14} r={3.2} fill="#f2b7ae" />
      <ellipse cx={c} cy={c - 6} rx={15} ry={12} fill="#d9a066" />
      <ellipse cx={c} cy={c - 2} rx={8} ry={6} fill="#f6e7cf" />
      <circle cx={c - 6} cy={c - 9} r={2} fill="#181713" />
      <circle cx={c + 6} cy={c - 9} r={2} fill="#181713" />
      <circle cx={c - 5.4} cy={c - 9.6} r={0.7} fill="#ffffff" />
      <circle cx={c + 6.6} cy={c - 9.6} r={0.7} fill="#ffffff" />
      <ellipse
        cx={c}
        cy={c - 4}
        rx={2}
        ry={1.4}
        fill="#e07b86"
        style={{
          transformOrigin: `${c}px ${c - 4}px`,
          animation: 'hm-nose 300ms ease-in-out 2',
        }}
      />
      <path
        d={`M ${c - 3} ${c - 3} L ${c - 13} ${c - 5} M ${c - 3} ${c - 2} L ${c - 13} ${c} M ${c + 3} ${c - 3} L ${c + 13} ${c - 5} M ${c + 3} ${c - 2} L ${c + 13} ${c}`}
        stroke="#8a6a4a"
        strokeWidth={0.8}
        strokeLinecap="round"
      />
    </g>
  )
}
