'use client'

import {
  MAX_MEMBERS_PER_TEAM,
  MIN_MEMBERS_PER_TEAM,
  TEAM_NAMES,
  otherTeam,
  type MemberView,
  type TeamId,
} from '@drawing-games/game-core'
import { useState, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'
import { IconButton } from '@/components/ui/icon-button'
import { Modal } from '@/components/ui/modal'
import {
  TEAM_COLORS,
  TEAM_SOFT_COLORS,
  TeamBadge,
} from '@/components/ui/team-badge'

import { useMembers, useRoomSession } from '../room-session'
import { SECTION_CLASS } from '../shared/layout'

export function TeamPanel({ team }: { readonly team: TeamId }) {
  const { me, actions, pending } = useRoomSession()
  const members = useMembers().team(team)
  const full = members.length >= MAX_MEMBERS_PER_TEAM
  const mine = me.team === team
  const headingId = `team-${team}-heading`
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null)
  const confirmRemove =
    members.find((member) => member.id === confirmRemoveId) ?? null
  const remove = (member: MemberView) =>
    void pending.run(`remove-${member.id}`, () =>
      actions.removeMember(member.id),
    )

  return (
    <section
      aria-labelledby={headingId}
      className={cx(SECTION_CLASS, 'flex flex-col sm:overflow-hidden')}
    >
      <header
        className="flex flex-wrap items-center gap-2 border-b border-ink/10 px-4 py-2"
        style={{ backgroundColor: TEAM_SOFT_COLORS[team] }}
      >
        <h2 id={headingId} className="flex items-center gap-2">
          <TeamBadge team={team} />
          <span className="font-mono text-sm font-bold tabular-nums text-ink/60">
            {members.length}/{MAX_MEMBERS_PER_TEAM}
          </span>
          {mine ? (
            <span className="text-xs font-bold text-ink/55">Your team</span>
          ) : null}
        </h2>
        <div className="ml-auto flex flex-wrap gap-2">
          {!mine ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={full}
              loading={pending.has(`team-${team}`)}
              onClick={() =>
                void pending.run(`team-${team}`, () => actions.setTeam(team))
              }
            >
              {full ? 'Team full' : `Join ${TEAM_NAMES[team]}`}
            </Button>
          ) : null}
          {me.isHost ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={full}
              loading={pending.has(`bot-${team}`)}
              onClick={() =>
                void pending.run(`bot-${team}`, () => actions.addBot(team))
              }
            >
              <span aria-hidden="true">+</span> Add bot
              <span className="sr-only"> to {TEAM_NAMES[team]}</span>
            </Button>
          ) : null}
        </div>
      </header>
      <ul className="grid gap-1 p-2" aria-label={`${TEAM_NAMES[team]} players`}>
        {members.map((member) => (
          <MemberRow
            key={member.id}
            member={member}
            onRemove={() =>
              member.kind === 'bot'
                ? remove(member)
                : setConfirmRemoveId(member.id)
            }
          />
        ))}
        {members.length < MIN_MEMBERS_PER_TEAM ? (
          <li className="px-2 py-2 text-sm text-ink/50">
            {members.length === 0
              ? `Nobody on ${TEAM_NAMES[team]} yet.`
              : `${TEAM_NAMES[team]} needs ${MIN_MEMBERS_PER_TEAM - members.length} more.`}
            {me.isHost ? ' Invite a friend or add a bot.' : ''}
          </li>
        ) : null}
      </ul>
      {me.isHost ? (
        <Modal
          open={confirmRemove !== null}
          onClose={() => setConfirmRemoveId(null)}
          title={`Remove ${confirmRemove?.displayName ?? 'this player'}?`}
          description={
            confirmRemove
              ? `${confirmRemove.displayName} leaves the room at once. To come back, they join again with the room code and ready up.`
              : undefined
          }
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => setConfirmRemoveId(null)}
              >
                Keep
              </Button>
              <Button
                variant="accent"
                onClick={() => {
                  setConfirmRemoveId(null)
                  if (confirmRemove) remove(confirmRemove)
                }}
              >
                Remove
              </Button>
            </>
          }
        />
      ) : null}
    </section>
  )
}

function MemberRow({
  member,
  onRemove,
}: {
  readonly member: MemberView
  readonly onRemove: () => void
}) {
  const { me, actions, pending } = useRoomSession()
  const isMe = member.id === me.memberId
  const bot = member.kind === 'bot'
  const target = otherTeam(member.team)

  return (
    <li
      data-testid="lobby-member"
      data-kind={member.kind}
      className={cx(
        'flex min-h-12 items-center gap-2 rounded-xl px-2 py-1.5',
        isMe && 'bg-note/60',
        !member.connected && 'opacity-55',
      )}
    >
      <span
        aria-hidden="true"
        className="grid size-9 shrink-0 place-items-center rounded-full border border-ink/10 text-sm font-bold text-white"
        style={{ backgroundColor: TEAM_COLORS[member.team] }}
      >
        {bot ? '🤖' : member.displayName.slice(0, 1).toUpperCase() || '?'}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="[overflow-wrap:anywhere] font-bold">
            {member.displayName}
          </span>
          {isMe ? (
            <span className="shrink-0 text-xs font-bold text-ink/50">
              (you)
            </span>
          ) : null}
        </span>
        <span className="flex flex-wrap items-center gap-1 pt-0.5">
          {member.isHost ? <Tag tone="lime">👑 Host</Tag> : null}
          {bot ? <Tag tone="ink">Bot</Tag> : null}
          {member.hasAccount ? <Tag tone="violet">Stats saved</Tag> : null}
          {!member.connected ? <Tag tone="plain">Offline</Tag> : null}
        </span>
      </span>
      {bot || member.isHost ? null : (
        <span
          className={cx(
            'shrink-0 rounded-full border-2 px-2 py-0.5 text-xs font-bold',
            member.ready
              ? 'border-ink bg-good text-white'
              : 'border-ink/15 text-ink/50',
          )}
        >
          {member.ready ? '✓ Ready' : 'Not ready'}
        </span>
      )}
      {me.isHost && !isMe ? (
        <span className="flex shrink-0 gap-1">
          {bot ? null : (
            <IconButton
              label={`Make ${member.displayName} the host`}
              disabled={pending.has(`host-${member.id}`)}
              onClick={() =>
                void pending.run(`host-${member.id}`, () =>
                  actions.makeHost(member.id),
                )
              }
            >
              <span aria-hidden="true" className="text-base leading-none">
                👑
              </span>
            </IconButton>
          )}
          <IconButton
            label={`Move ${member.displayName} to ${TEAM_NAMES[target]}`}
            disabled={pending.has(`move-${member.id}`)}
            onClick={() =>
              void pending.run(`move-${member.id}`, () =>
                actions.setTeam(target, member.id),
              )
            }
          >
            <span aria-hidden="true" className="text-lg font-bold">
              ⇄
            </span>
          </IconButton>
          <IconButton
            label={`Remove ${member.displayName}`}
            disabled={pending.has(`remove-${member.id}`)}
            onClick={onRemove}
          >
            <span aria-hidden="true" className="text-xl font-bold leading-none">
              ×
            </span>
          </IconButton>
        </span>
      ) : null}
    </li>
  )
}

const TAG_TONES = {
  lime: 'border-ink bg-note text-ink',
  ink: 'border-ink/10 bg-ink/5 text-ink/60',
  violet: 'border-accent bg-accent/12 text-accent',
  plain: 'border-ink/20 bg-surface text-ink/60',
} as const

function Tag({
  tone,
  children,
}: {
  readonly tone: keyof typeof TAG_TONES
  readonly children: ReactNode
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-full border px-1.5 text-[10px] font-bold uppercase tracking-wider',
        TAG_TONES[tone],
      )}
    >
      {children}
    </span>
  )
}
