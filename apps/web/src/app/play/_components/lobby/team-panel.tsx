'use client'

import {
  MAX_MEMBERS_PER_TEAM,
  MAX_TEAM_NAME_LENGTH,
  MIN_MEMBERS_PER_TEAM,
  otherTeam,
  type MemberView,
  type TeamId,
} from '@drawing-games/game-core'
import { useState, type FormEvent, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'
import { IconButton } from '@/components/ui/icon-button'
import { Modal } from '@/components/ui/modal'
import {
  TEAM_COLORS,
  TEAM_INK_COLORS,
  TEAM_SYMBOLS,
} from '@/components/ui/team-badge'

import { useMembers, useRoomSession } from '../room-session'
import { LOBBY_CARD_CLASS } from '../shared/layout'

export function TeamPanel({ team }: { readonly team: TeamId }) {
  const { view, me, actions, pending } = useRoomSession()
  const members = useMembers().team(team)
  const name = view.teams[team].name
  const full = members.length >= MAX_MEMBERS_PER_TEAM
  const mine = me.team === team
  const canRename = mine || me.isHost
  const [renaming, setRenaming] = useState(false)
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
      className={cx(LOBBY_CARD_CLASS, 'flex flex-col gap-1 px-2 py-3')}
    >
      {renaming ? (
        <TeamNameForm
          team={team}
          name={name}
          onDone={() => setRenaming(false)}
        />
      ) : (
        <div className="flex min-h-11 items-center gap-2 px-2">
          <h2
            id={headingId}
            className="flex min-w-0 items-center gap-2 text-xl font-bold tracking-[-0.02em]"
          >
            <span
              aria-hidden="true"
              className="size-3.5 shrink-0 rounded-full"
              style={{ backgroundColor: TEAM_COLORS[team] }}
            />
            <span className="sr-only">{TEAM_SYMBOLS[team]}</span>
            <span className="truncate">{name}</span>
            <span className="shrink-0 font-mono text-xs font-medium tabular-nums text-ink/45">
              {members.length}/{MAX_MEMBERS_PER_TEAM}
            </span>
          </h2>
          {canRename ? (
            <button
              type="button"
              aria-label={`Rename ${name}`}
              title="Rename team"
              data-testid={`rename-team-${team}`}
              onClick={() => setRenaming(true)}
              className="-ml-1 grid size-9 shrink-0 place-items-center rounded-lg text-ink/45 hover:bg-ink/5 hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35"
            >
              <PencilIcon />
            </button>
          ) : null}
          {mine ? (
            <span className="ml-auto shrink-0 text-xs font-semibold text-ink/50">
              Your team
            </span>
          ) : null}
        </div>
      )}
      <ul className="grid gap-0.5" aria-label={`${name} players`}>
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
          <li className="px-2 py-1.5 text-[13px] text-ink/45">
            {members.length === 0
              ? `Nobody on ${name} yet.`
              : `${name} needs ${MIN_MEMBERS_PER_TEAM - members.length} more.`}
            {me.isHost ? ' Invite a friend or add a bot.' : ''}
          </li>
        ) : null}
      </ul>
      {!mine || me.isHost ? (
        <div className="flex items-center gap-2 px-2 pt-1">
          {me.isHost ? (
            <Button
              size="sm"
              variant="ghost"
              className="-ml-2 px-2 text-[13px] font-semibold"
              style={{ color: TEAM_INK_COLORS[team] }}
              disabled={full}
              loading={pending.has(`bot-${team}`)}
              onClick={() =>
                void pending.run(`bot-${team}`, () => actions.addBot(team))
              }
            >
              <span aria-hidden="true">+</span> Add bot
              <span className="sr-only"> to {name}</span>
            </Button>
          ) : null}
          {!mine ? (
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto min-w-36 text-on-team hover:brightness-95"
              style={{ backgroundColor: TEAM_COLORS[team] }}
              disabled={full}
              loading={pending.has(`team-${team}`)}
              onClick={() =>
                void pending.run(`team-${team}`, () => actions.setTeam(team))
              }
            >
              {full ? 'Team full' : `Join ${name}`}
            </Button>
          ) : null}
        </div>
      ) : null}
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
  const { view, me, actions, pending } = useRoomSession()
  const isMe = member.id === me.memberId
  const bot = member.kind === 'bot'
  const target = otherTeam(member.team)

  return (
    <li
      data-testid="lobby-member"
      data-kind={member.kind}
      className={cx(
        'flex min-h-11 items-center gap-2.5 rounded-lg px-2 py-1',
        isMe && 'bg-ink/[0.04]',
        !member.connected && 'opacity-55',
      )}
    >
      <span
        aria-hidden="true"
        className="grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold text-on-team"
        style={{ backgroundColor: TEAM_COLORS[member.team] }}
      >
        {bot ? '🤖' : member.displayName.slice(0, 1).toUpperCase() || '?'}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="[overflow-wrap:anywhere] text-[15px] font-semibold">
            {member.displayName}
          </span>
          {isMe ? (
            <span className="shrink-0 text-xs font-bold text-ink/50">
              (you)
            </span>
          ) : null}
        </span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          {member.isHost ? <Tag tone="lime">👑 Host</Tag> : null}
          {bot ? <Tag tone="ink">Bot</Tag> : null}
          {member.hasAccount ? <Tag tone="violet">Stats saved</Tag> : null}
          {!member.connected ? <Tag tone="plain">Offline</Tag> : null}
        </span>
      </span>
      {bot || member.isHost ? null : (
        <span
          className={cx(
            'shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold',
            member.ready ? 'bg-good-soft text-good-ink' : 'text-ink/45',
          )}
        >
          {member.ready ? '✓ Ready' : 'Not ready'}
        </span>
      )}
      {me.isHost && !isMe ? (
        <span className="flex shrink-0 gap-1">
          {bot ? null : (
            <IconButton
              className="bg-transparent text-ink/55 hover:text-ink"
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
            className="bg-transparent text-ink/55 hover:text-ink"
            label={`Move ${member.displayName} to ${view.teams[target].name}`}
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
            className="bg-transparent text-ink/55 hover:text-ink"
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
  lime: 'text-ink/70',
  ink: 'text-ink/55',
  violet: 'text-ink/55',
  plain: 'text-ink/45',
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
        'inline-flex items-center text-xs font-medium',
        TAG_TONES[tone],
      )}
    >
      {children}
    </span>
  )
}

/**
 * Renames a team in place. Enter or Save sends it, Escape or Cancel keeps the
 * old name, and a blank name goes back to "Team 1" or "Team 2".
 */
function TeamNameForm({
  team,
  name,
  onDone,
}: {
  readonly team: TeamId
  readonly name: string
  readonly onDone: () => void
}) {
  const { actions, pending } = useRoomSession()
  const [text, setText] = useState(name)
  const key = `team-name-${team}`
  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (text.trim() === name) return onDone()
    if (await pending.run(key, () => actions.setTeamName(team, text))) onDone()
  }
  return (
    <form onSubmit={save} className="flex min-w-0 items-center gap-2 px-2">
      <span
        aria-hidden="true"
        className="size-3.5 shrink-0 rounded-full"
        style={{ backgroundColor: TEAM_COLORS[team] }}
      />
      <input
        autoFocus
        value={text}
        maxLength={MAX_TEAM_NAME_LENGTH}
        aria-label="Team name"
        data-testid={`team-name-input-${team}`}
        onChange={(event) => setText(event.target.value)}
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            onDone()
          }
        }}
        className="min-h-11 w-0 min-w-0 flex-1 rounded-lg bg-ink/[0.06] px-3 text-lg font-bold outline-none focus:ring-4 focus:ring-accent/25"
      />
      <Button
        size="sm"
        type="submit"
        className="shrink-0"
        loading={pending.has(key)}
      >
        Save
      </Button>
      <button
        type="button"
        aria-label="Cancel renaming"
        title="Cancel"
        onClick={onDone}
        className="-ml-1 grid size-11 shrink-0 place-items-center rounded-lg text-xl font-bold text-ink/55 hover:bg-ink/5 hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35"
      >
        <span aria-hidden="true">×</span>
      </button>
    </form>
  )
}

function PencilIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="block size-4"
    >
      <path d="M4 20h4L19 9l-4-4L4 16v4z" />
      <path d="M13.5 6.5l4 4" />
    </svg>
  )
}
