'use client'

import type { TeamId } from '@drawing-games/game-core'
import type { ReactNode } from 'react'

import { cx } from '@/components/ui/cx'
import { TEAM_COLORS, TEAM_SYMBOLS } from '@/components/ui/team-badge'

import { useRoomSession } from '../room-session'
import { CanvasThumb, OpponentPreview } from '../shared/room-canvas'
import { usePlayChrome, usePlayLayout } from './play-layout'

export interface OpponentTileProps {
  readonly team: TeamId
  readonly canvasId: string
  readonly access: 'full' | 'preview'
  readonly drawerName: string | null
  readonly status: ReactNode
  readonly done: boolean
  readonly watching: boolean
  readonly onToggleWatch: () => void
  readonly unlockedLabel?: string
}

export function OpponentTile({
  team,
  canvasId,
  access,
  drawerName,
  status,
  done,
  watching,
  onToggleWatch,
  unlockedLabel = 'Your team solved it',
}: OpponentTileProps) {
  const layout = usePlayLayout()
  const { view } = useRoomSession()
  const name = view.teams[team].name
  const full = access === 'full'
  const picture = full ? (
    <CanvasThumb canvasId={canvasId} label={`${name}'s drawing`} />
  ) : (
    <OpponentPreview canvasId={canvasId} label={name} />
  )

  if (layout === 'wide-short') {
    return (
      <div
        className="relative flex items-center gap-2"
        data-testid="opponent-tile"
      >
        <div className="w-20 shrink-0 [&_figcaption]:hidden">{picture}</div>
        <div className="min-w-0 flex-1 text-xs">
          <p className="flex min-w-0 items-center gap-1 font-bold">
            <span
              aria-hidden="true"
              className="grid size-5 shrink-0 place-items-center rounded-full text-[10px] text-on-team"
              style={{ backgroundColor: TEAM_COLORS[team] }}
            >
              {TEAM_SYMBOLS[team]}
            </span>
            <span className="[overflow-wrap:anywhere]">{name}</span>
          </p>
          <p
            className={cx(
              'mt-0.5 [overflow-wrap:anywhere] font-bold',
              done ? 'text-good' : 'text-ink/55',
            )}
          >
            {status}
          </p>
          {full ? (
            <p className="[overflow-wrap:anywhere] font-bold text-accent">
              {watching ? 'Back to ours' : 'Tap to watch'}
            </p>
          ) : null}
        </div>
        {full ? (
          <button
            type="button"
            onClick={onToggleWatch}
            className="absolute inset-0 rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/50"
            aria-label={
              watching ? 'Back to your drawing' : `Watch ${name} draw`
            }
          />
        ) : null}
      </div>
    )
  }

  if (layout === 'stacked') {
    return (
      <div
        className="relative flex h-full flex-col justify-start"
        data-testid="opponent-tile"
      >
        <div className="relative [&_figcaption]:hidden">
          {picture}
          <span
            className={cx(
              'absolute bottom-1 left-1 right-1 flex flex-wrap justify-center gap-x-1 rounded-md px-1 text-center text-[10px] font-bold',
              done ? 'bg-good text-white' : 'bg-surface/90 text-ink',
            )}
          >
            <span className="min-w-0 [overflow-wrap:anywhere]">
              <span aria-hidden="true">{TEAM_SYMBOLS[team]} </span>
              {done
                ? `${name} solved`
                : drawerName
                  ? `${name} · ${drawerName} draws`
                  : name}
            </span>
            {done ? null : <span className="shrink-0">· {status}</span>}
          </span>
        </div>
        {full ? (
          <button
            type="button"
            onClick={onToggleWatch}
            className="absolute inset-0 rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/50"
            aria-label={
              watching ? 'Back to your drawing' : `Watch ${name} draw`
            }
          />
        ) : null}
      </div>
    )
  }

  return (
    <section
      aria-label={`${name}, the other team`}
      data-testid="opponent-tile"
      className="rounded-xl border border-ink/10 bg-surface p-2.5"
    >
      <header className="mb-2 flex items-center gap-2">
        <span
          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold text-on-team"
          style={{ backgroundColor: TEAM_COLORS[team] }}
        >
          <span aria-hidden="true">{TEAM_SYMBOLS[team]}</span>
          {name}
        </span>
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere] text-xs font-semibold text-ink/55">
          {drawerName ? `${drawerName} drawing` : ''}
        </span>
        <span
          className={cx(
            'shrink-0 rounded-full px-2 py-0.5 text-xs font-bold',
            done ? 'bg-good text-white' : 'bg-ink/5',
          )}
        >
          {status}
        </span>
      </header>
      {picture}
      {full ? (
        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="text-xs font-bold text-ink/60">
            {unlockedLabel} — watch {name}
          </p>
          <button
            type="button"
            onClick={onToggleWatch}
            className="min-h-11 rounded-xl border border-ink/10 bg-surface px-3 text-xs font-bold"
          >
            {watching ? 'Back to ours' : 'Watch big'}
          </button>
        </div>
      ) : (
        <p className="mt-2 text-xs text-ink/50">
          Blurred on purpose — no peeking.
        </p>
      )}
    </section>
  )
}

export interface OpponentChipProps {
  readonly team: TeamId
  readonly status: ReactNode
  readonly done: boolean
}

export function OpponentChip({ team, status, done }: OpponentChipProps) {
  const { opponentInDock } = usePlayChrome()
  const { view } = useRoomSession()
  if (!opponentInDock) return null
  const name = view.teams[team].name
  return (
    <span
      data-testid="opponent-chip"
      className={cx(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-ink/10 px-2 py-px text-[11px] font-bold',
        done ? 'bg-good text-white' : 'text-on-team',
      )}
      style={done ? undefined : { backgroundColor: TEAM_COLORS[team] }}
    >
      <span aria-hidden="true">{TEAM_SYMBOLS[team]}</span>
      <span className="sr-only">{name}:</span>
      <span>{status}</span>
    </span>
  )
}
