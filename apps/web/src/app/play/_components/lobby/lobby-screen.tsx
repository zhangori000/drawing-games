'use client'

import { roundModesOf } from '@drawing-games/game-core'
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
  Eyebrow,
  INSET_CLASS,
  PAGE_CLASS,
  ScrollPane,
  SECTION_CLASS,
} from '../shared/layout'
import { useInviteLink } from '../top-bar'
import {
  MODE_CHOICES,
  modeChoice,
  modeHint,
  modesForChoice,
  SettingsPanel,
} from './settings-panel'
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
          <InviteCard />
          <ModeCard
            draft={draft}
            onOpenSettings={() => setSettingsOpen(true)}
          />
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

function ModeCard({
  draft,
  onOpenSettings,
}: {
  readonly draft: SettingsDraft
  readonly onOpenSettings: () => void
}) {
  const { view, me } = useRoomSession()
  const settings = draft.settings
  const choice = modeChoice(settings)
  const editable = me.isHost
  const frenzySeconds = settings.frenzySeconds ?? 60
  const modes = roundModesOf(settings)
  const hasFrenzy = modes.includes('frenzy')
  const hasDrawing = modes.some((mode) => mode !== 'frenzy')
  const time =
    hasFrenzy && hasDrawing
      ? `${settings.drawingSeconds}s or ${frenzySeconds}s rounds`
      : hasFrenzy
        ? `${frenzySeconds}s rounds`
        : `${settings.drawingSeconds}s to draw`
  const words = view.lobby
    ? ` · ${view.lobby.poolSize.toLocaleString('en-US')} ${view.lobby.poolSize === 1 ? 'word' : 'words'}`
    : ''
  return (
    <section
      aria-labelledby="mode-heading"
      className={cx(SECTION_CLASS, 'grid gap-3 px-4 py-3 sm:p-4')}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="mode-heading" className="text-lg font-bold tracking-[-0.02em]">
          Game mode
        </h2>
        <button
          type="button"
          onClick={onOpenSettings}
          data-testid="open-settings"
          className="inline-flex min-h-11 items-center gap-1 rounded-xl px-3 text-sm font-bold text-ink/75 hover:bg-ink/5 hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35"
        >
          {editable ? 'Edit settings' : 'See settings'}
          <span aria-hidden="true">›</span>
        </button>
      </div>
      <div
        role="radiogroup"
        aria-label="Game mode"
        aria-readonly={!editable || undefined}
        data-testid="lobby-mode"
        className="grid grid-cols-3 gap-1 rounded-xl bg-ink/5 p-1"
      >
        {MODE_CHOICES.map((option) => {
          const checked = option.value === choice
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-disabled={!editable || undefined}
              onClick={() => {
                if (editable && !checked) {
                  draft.update({
                    roundModes: modesForChoice(option.value, settings),
                  })
                }
              }}
              className={cx(
                'min-h-11 rounded-lg text-[15px] font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35',
                checked
                  ? 'bg-surface text-ink shadow-[0_1px_3px_rgb(0_0_0/0.14)] dark:bg-line'
                  : 'text-ink/55',
                editable && !checked && 'hover:text-ink',
                !editable && 'cursor-default',
              )}
            >
              {option.label}
            </button>
          )
        })}
      </div>
      <p className="text-sm leading-6 text-ink/70">{modeHint(settings)}</p>
      <p className="font-mono text-xs font-bold tracking-[0.02em] text-ink/50">
        {plural(settings.rounds, 'round')} · {time}
        {words}
      </p>
    </section>
  )
}

function InviteCard() {
  const { roomCode, view } = useRoomSession()
  const link = useInviteLink(roomCode)
  const humans = view.members.filter((member) => member.kind === 'human').length
  return (
    <section
      aria-labelledby="invite-heading"
      className={cx(
        SECTION_CLASS,
        'flex flex-wrap items-center gap-3 px-4 py-3 sm:p-3',
      )}
    >
      <div className="min-w-0 flex-1">
        <Eyebrow>Invite friends</Eyebrow>
        <h2
          id="invite-heading"
          className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1"
        >
          <span className="font-mono text-3xl font-bold tracking-[0.2em]">
            {roomCode}
          </span>
          <span className="text-sm font-semibold text-ink/55">
            {humans === 1 ? 'Just you so far' : `${humans} players here`}
          </span>
        </h2>
        <p className="mt-1 hidden [overflow-wrap:anywhere] text-xs text-ink/45 sm:block">
          {link}
        </p>
      </div>
      <CopyButton
        text={link}
        label="Copy invite link"
        variant="primary"
        size="md"
      />
    </section>
  )
}

function Teams() {
  const { me, actions, pending } = useRoomSession()
  return (
    <section aria-labelledby="teams-heading" className="grid gap-2">
      <div
        className={cx(
          INSET_CLASS,
          'flex flex-wrap items-center justify-between gap-2',
        )}
      >
        <h2
          id="teams-heading"
          className="text-2xl font-bold tracking-[-0.03em]"
        >
          Teams
        </h2>
        {me.isHost ? (
          <Button
            size="sm"
            variant="secondary"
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
              className="grid gap-0.5 text-sm font-semibold text-ink/65"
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
            <p className="text-sm font-bold text-good-ink">
              {me.isHost
                ? 'Everyone’s set. Start when you like!'
                : `Waiting for ${host?.displayName ?? 'the host'} to start.`}
            </p>
          )}
        </div>
        {me.isHost ? (
          <Button
            size="lg"
            variant="success"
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
            variant={ready ? 'secondary' : 'success'}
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
