'use client'

import { playableRoundModes, roundModesOf } from '@drawing-games/game-core'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { CopyButton } from '@/components/ui/copy-button'
import { Sheet } from '@/components/ui/sheet'
import { plural } from '@/lib/plural'

import {
  useSettingsDraft,
  type SettingsDraft,
} from '../../_lib/use-settings-draft'
import { useMembers, useRoomSession } from '../room-session'
import { cx } from '@/components/ui/cx'

import {
  INSET_CLASS,
  PAGE_CLASS,
  ScrollPane,
  LOBBY_CARD_CLASS,
} from '../shared/layout'
import { useInviteLink } from '../top-bar'
import { SettingsPanel } from './settings-panel'
import { TeamPanel } from './team-panel'
import { useArrivingPack } from './use-arriving-pack'

export function LobbyScreen() {
  const { view, me, actions } = useRoomSession()
  const draft = useSettingsDraft(view.settings, actions.updateSettings)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const arrivingPackNote = useArrivingPack(draft, me.isHost)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScrollPane>
        <div className={PAGE_CLASS}>
          {arrivingPackNote ? (
            <p
              role="status"
              data-testid="arriving-pack-note"
              className={cx(INSET_CLASS, 'text-sm leading-6 text-ink/75')}
            >
              {arrivingPackNote}
            </p>
          ) : null}
          <section className={cx(LOBBY_CARD_CLASS, 'grid')}>
            <InviteCard />
            <SettingsCard
              draft={draft}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          </section>
          <Teams />
        </div>
      </ScrollPane>
      <LobbyActionBar draft={draft} />
      <Sheet
        open={settingsOpen}
        onClose={() => {
          setSettingsOpen(false)
          void draft.flush()
        }}
        title="Game settings"
        subtitle={
          me.isHost
            ? 'Changes save automatically'
            : 'Only the host can change these'
        }
        testId="settings-sheet"
      >
        <SettingsPanel draft={draft} editable={me.isHost} />
      </Sheet>
    </div>
  )
}

function SettingsCard({
  draft,
  onOpenSettings,
}: {
  readonly draft: SettingsDraft
  readonly onOpenSettings: () => void
}) {
  const { view, me } = useRoomSession()
  const settings = draft.settings
  const frenzySeconds = settings.frenzySeconds ?? 60
  // Only the host's copy of the settings holds the room's own words, which
  // decide whether Mix can fit Frenzy rounds in.
  const modes = me.isHost
    ? playableRoundModes(settings)
    : roundModesOf(settings)
  const hasFrenzy = modes.includes('frenzy')
  const hasDrawing = modes.some((mode) => mode !== 'frenzy')
  const time =
    hasFrenzy && hasDrawing
      ? `${settings.drawingSeconds}s / ${frenzySeconds}s`
      : hasFrenzy
        ? `${frenzySeconds}s`
        : `${settings.drawingSeconds}s`
  const poolSize = view.lobby?.poolSize ?? null
  return (
    <div
      role="group"
      aria-labelledby="settings-heading"
      data-testid="lobby-settings"
      className="flex items-center justify-between gap-3 border-t border-ink/10 px-4 py-2"
    >
      <div className="grid min-w-0 gap-0.5">
        <h2 id="settings-heading" className="sr-only">
          Game settings
        </h2>
        <p className="text-sm font-medium leading-5">
          {plural(settings.rounds, 'round')}
        </p>
        <p className="text-xs leading-4 text-ink/50">{time} to draw</p>
        {poolSize !== null ? (
          <p className="text-xs leading-4 text-ink/50">
            {poolSize.toLocaleString('en-US')}{' '}
            {poolSize === 1 ? 'word' : 'words'} to draw from
          </p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={onOpenSettings}
        data-testid="open-settings"
        className="-mr-2 inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-[13px] font-semibold text-ink/70 hover:bg-ink/5 hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35"
      >
        Game settings
        <span aria-hidden="true">›</span>
      </button>
    </div>
  )
}

function InviteCard() {
  const { roomCode, view } = useRoomSession()
  const link = useInviteLink(roomCode)
  const humans = view.members.filter((member) => member.kind === 'human').length
  return (
    <div
      role="group"
      aria-labelledby="invite-heading"
      className="flex min-h-14 items-center gap-3 px-4 py-2"
    >
      <div className="min-w-0 flex-1">
        <h2
          id="invite-heading"
          className="flex min-w-0 items-center gap-2 whitespace-nowrap"
        >
          <span className="sr-only">Invite friends with room code</span>
          <span className="font-mono text-lg font-bold leading-none tracking-[0.18em]">
            {roomCode}
          </span>
          <span className="truncate text-xs leading-none text-ink/50">
            {humans === 1 ? 'Just you so far' : `${humans} players here`}
          </span>
        </h2>
      </div>
      <CopyButton text={link} label="Copy link" variant="secondary" size="sm" />
    </div>
  )
}

function Teams() {
  const { me, actions, pending } = useRoomSession()
  return (
    <section aria-labelledby="teams-heading" className="grid gap-2">
      <div
        className={cx(
          INSET_CLASS,
          'flex flex-wrap items-center justify-between gap-2 pt-2',
        )}
      >
        <h2
          id="teams-heading"
          className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/45"
        >
          Teams
        </h2>
        {me.isHost ? (
          <Button
            size="sm"
            variant="ghost"
            className="-mr-2 text-[13px] font-semibold text-ink/65"
            loading={pending.has('shuffle')}
            onClick={() => void pending.run('shuffle', () => actions.shuffle())}
          >
            Shuffle teams
          </Button>
        ) : null}
      </div>
      <div className="grid gap-2 sm:gap-4 md:grid-cols-2">
        <TeamPanel team="A" />
        <TeamPanel team="B" />
      </div>
    </section>
  )
}

function LobbyActionBar({ draft }: { readonly draft: SettingsDraft }) {
  const { view, me, actions, pending } = useRoomSession()
  const { byId } = useMembers()
  const lobby = view.lobby
  const self = byId.get(me.memberId)
  const ready = self?.ready ?? false
  const blockers = lobby?.blockers ?? []
  const host = view.hostId ? byId.get(view.hostId) : undefined

  const start = () =>
    pending.run('start', async () => {
      await draft.flush()
      await actions.start()
    })

  return (
    <div className="shrink-0 border-t border-ink/10 bg-surface px-4 py-3 sm:px-3">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1" aria-live="polite">
          {blockers.length > 0 ? (
            <ul
              className="grid gap-0.5 text-[13px] font-medium text-ink/55"
              data-testid="lobby-blockers"
            >
              {blockers.slice(0, 3).map((blocker) => (
                <li key={blocker} className="flex gap-1.5">
                  <span aria-hidden="true">•</span>
                  {blocker}
                </li>
              ))}
              {blockers.length > 3 ? (
                <li className="text-ink/45">+{blockers.length - 3} more</li>
              ) : null}
            </ul>
          ) : (
            <p className="text-sm font-semibold text-ink/70">
              {me.isHost
                ? 'Everyone’s set. Start when you like!'
                : `Waiting for ${host?.displayName ?? 'the host'} to start.`}
            </p>
          )}
        </div>
        {me.isHost ? (
          <Button
            size="lg"
            variant="primary"
            disabled={!lobby?.canStart}
            data-testid="lobby-start"
            loading={pending.has('start')}
            onClick={() => void start()}
          >
            Start match
          </Button>
        ) : (
          <Button
            size="lg"
            variant={ready ? 'secondary' : 'primary'}
            aria-pressed={ready}
            data-testid="lobby-ready"
            loading={pending.has('ready')}
            onClick={() =>
              void pending.run('ready', () => actions.setReady(!ready))
            }
          >
            {ready ? '✓ Ready — tap to undo' : 'I’m ready'}
          </Button>
        )}
      </div>
    </div>
  )
}
