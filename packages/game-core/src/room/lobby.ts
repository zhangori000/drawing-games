import { frenzyPool, frenzyWordsNeeded, playableRoundModes } from './frenzy'
import type { TeamId } from '../types'
import { TEAM_IDS, otherTeam } from '../types'
import { creditLinkedMember, markMatchCredited } from './account-effects'
import { BOT_NAMES, MAX_STORED_MEMBERS_INCLUDING_LEFT } from './constants'
import { handOffDrawerTurn, markLateJoiner } from './drawer-handoff'
import type { RoomContext } from './context'
import { patchState, reject, updateMatch, updateMember } from './context'
import { startMatch } from './match'
import {
  activeMembers,
  capMemory,
  chooseHost,
  findActiveMember,
  findMember,
  mergeMemory,
  teamRoster,
} from './members'
import { EMPTY_MEMBER_MATCH_STATS, EMPTY_WORD_MEMORY } from './records'
import { isMatchRunning } from './selectors'
import type { RoomSettings } from './settings'
import {
  MAX_MEMBERS_PER_TEAM,
  MAX_ROOM_MEMBERS,
  MIN_MEMBERS_PER_TEAM,
  TEAM_NAMES,
} from './settings'
import { applySettingsPatch, settingsEqual } from './settings-rules'
import { cleanTeamName, teamName } from './team-names'
import { dedupeDisplayName, sanitizeDisplayName } from './text'
import type { RoomCommand, RoomMember, RoomState } from './types'
import { countCustomWords } from './words'

type Command<T extends RoomCommand['type']> = Extract<RoomCommand, { type: T }>

function isTeamId(value: unknown): value is TeamId {
  return value === 'A' || value === 'B'
}

function uniqueName(state: RoomState, raw: unknown, selfId: string): string {
  const taken = activeMembers(state)
    .filter((member) => member.id !== selfId)
    .map((member) => member.displayName)
  return dedupeDisplayName(sanitizeDisplayName(raw), taken)
}

function requireLobby(ctx: RoomContext, message: string): void {
  if (ctx.state.phase !== 'lobby') reject('NOT_ALLOWED', message)
}

function requireHost(ctx: RoomContext, actorId: string, message: string): void {
  if (ctx.state.hostId === null || ctx.state.hostId !== actorId) {
    reject('NOT_ALLOWED', message)
  }
}

function requireHuman(ctx: RoomContext, memberId: string): RoomMember {
  const member = findActiveMember(ctx.state, memberId)
  if (member === undefined || member.kind !== 'human') {
    reject('NOT_ALLOWED', 'You are not in this room.')
  }
  return member
}

function joinTeam(state: RoomState, preferred: TeamId | undefined): TeamId {
  const sizeA = teamRoster(state, 'A').length
  const sizeB = teamRoster(state, 'B').length
  if (preferred === 'A' && sizeA < MAX_MEMBERS_PER_TEAM) return 'A'
  if (preferred === 'B' && sizeB < MAX_MEMBERS_PER_TEAM) return 'B'
  return sizeB < sizeA ? 'B' : 'A'
}

export function handleJoin(
  ctx: RoomContext,
  command: Command<'member.join'>,
): void {
  if (typeof command.memberId !== 'string' || command.memberId.length === 0) {
    reject('BAD_COMMAND', 'Missing member id.')
  }
  if (findMember(ctx.state, command.memberId) !== undefined) {
    reject('BAD_COMMAND', 'You are already in this room.')
  }
  if (activeMembers(ctx.state).length >= MAX_ROOM_MEMBERS) {
    reject('ROOM_FULL', `This room is full (${MAX_ROOM_MEMBERS} players).`)
  }
  if (ctx.state.members.length >= MAX_STORED_MEMBERS_INCLUDING_LEFT) {
    reject(
      'ROOM_FULL',
      'Too many players have joined and left during this match. Join again when it ends.',
    )
  }
  const member: RoomMember = {
    id: command.memberId,
    kind: 'human',
    displayName: uniqueName(ctx.state, command.displayName, command.memberId),
    team: joinTeam(
      ctx.state,
      isTeamId(command.preferredTeam) ? command.preferredTeam : undefined,
    ),
    joinedAtMs: ctx.now,
    connected: true,
    lastSeenAtMs: ctx.now,
    ready: false,
    accountId: typeof command.accountId === 'string' ? command.accountId : null,
    memory: capMemory(command.memory),
  }
  patchState(ctx, {
    members: [...ctx.state.members, member],
    hostId: ctx.state.hostId ?? member.id,
  })
  if (isMatchRunning(ctx.state)) {
    updateMatch(ctx, (match) => ({
      ...match,
      stats: { ...match.stats, [member.id]: EMPTY_MEMBER_MATCH_STATS },
    }))
    if (member.accountId !== null) markMatchCredited(ctx, member.id)
    markLateJoiner(ctx, member)
  }
}

export function handlePresence(
  ctx: RoomContext,
  command: Command<'member.presence'>,
): void {
  const member = requireHuman(ctx, command.memberId)
  if (typeof command.connected !== 'boolean') {
    reject('BAD_COMMAND', 'Presence must be connected or not.')
  }
  if (member.connected === command.connected) return
  const clearReady = !command.connected && ctx.state.phase === 'lobby'
  updateMember(ctx, member.id, (current) => ({
    ...current,
    connected: command.connected,
    lastSeenAtMs: ctx.now,
    ready: clearReady ? false : current.ready,
  }))
}

export function handleLeave(
  ctx: RoomContext,
  command: Command<'member.leave'>,
): void {
  const member = requireHuman(ctx, command.memberId)
  if (ctx.state.phase === 'lobby') {
    patchState(ctx, {
      members: ctx.state.members.filter((entry) => entry.id !== member.id),
    })
  } else {
    updateMember(ctx, member.id, (current) => ({
      ...current,
      connected: false,
      ready: false,
      left: true,
      lastSeenAtMs: ctx.now,
      memory: EMPTY_WORD_MEMORY,
    }))
    handOffDrawerTurn(ctx, member.id)
  }
  if (ctx.state.hostId === member.id) {
    patchState(ctx, { hostId: chooseHost(ctx.state, member.id) })
  }
}

export function handleLinkAccount(
  ctx: RoomContext,
  command: Command<'member.link-account'>,
): void {
  const member = requireHuman(ctx, command.memberId)
  const accountId =
    typeof command.accountId === 'string' ? command.accountId : null
  updateMember(ctx, member.id, (current) => ({
    ...current,
    accountId,
    memory: mergeMemory(current.memory, capMemory(command.memory)),
  }))
  if (accountId !== null) creditLinkedMember(ctx, member.id)
}

export function handleRename(
  ctx: RoomContext,
  command: Command<'member.rename'>,
): void {
  const member = requireHuman(ctx, command.memberId)
  const displayName = uniqueName(ctx.state, command.displayName, member.id)
  if (displayName === member.displayName) return
  updateMember(ctx, member.id, (current) => ({ ...current, displayName }))
}

export function handleSetTeam(
  ctx: RoomContext,
  command: Command<'lobby.set-team'>,
): void {
  requireLobby(ctx, 'Teams can only change in the lobby.')
  const actor = requireHuman(ctx, command.actorId)
  const target = findActiveMember(ctx.state, command.memberId)
  if (target === undefined) reject('BAD_COMMAND', 'That player is not here.')
  if (target.id !== actor.id && ctx.state.hostId !== actor.id) {
    reject('NOT_ALLOWED', 'Only the host can move other players.')
  }
  if (!isTeamId(command.team)) reject('BAD_COMMAND', 'Unknown team.')
  if (target.team === command.team) return
  if (teamRoster(ctx.state, command.team).length >= MAX_MEMBERS_PER_TEAM) {
    reject('NOT_ALLOWED', `${teamName(ctx.state, command.team)} is full.`)
  }
  updateMember(ctx, target.id, (member) => ({ ...member, team: command.team }))
}

/**
 * Renames a team. Anyone on the team may name it, and the host may name
 * either team. A blank name, or the default one, goes back to "Team 1" or
 * "Team 2". Two teams can't share a name, or nobody could tell them apart.
 */
export function handleSetTeamName(
  ctx: RoomContext,
  command: Command<'lobby.set-team-name'>,
): void {
  requireLobby(ctx, 'Teams can only be renamed in the lobby.')
  const actor = requireHuman(ctx, command.actorId)
  if (!isTeamId(command.team)) reject('BAD_COMMAND', 'Unknown team.')
  if (actor.team !== command.team && ctx.state.hostId !== actor.id) {
    reject('NOT_ALLOWED', 'Only that team or the host can rename it.')
  }
  const cleaned = cleanTeamName(command.name)
  const custom =
    cleaned === null || cleaned === TEAM_NAMES[command.team] ? null : cleaned
  const other = otherTeam(command.team)
  if (
    custom !== null &&
    [teamName(ctx.state, other), TEAM_NAMES[other]].some(
      (taken) => taken.toLowerCase() === custom.toLowerCase(),
    )
  ) {
    reject('NOT_ALLOWED', 'The other team already has that name.')
  }
  if ((ctx.state.teamNames?.[command.team] ?? null) === custom) return
  const teamNames: Partial<Record<TeamId, string>> = { ...ctx.state.teamNames }
  if (custom === null) delete teamNames[command.team]
  else teamNames[command.team] = custom
  patchState(ctx, { teamNames })
}

export function handleShuffleTeams(
  ctx: RoomContext,
  command: Command<'lobby.shuffle-teams'>,
): void {
  requireLobby(ctx, 'Teams can only change in the lobby.')
  requireHost(ctx, command.actorId, 'Only the host can shuffle teams.')
  const order = ctx.rng.shuffle(
    activeMembers(ctx.state).map((member) => member.id),
  )
  const teamOf = new Map(
    order.map((id, index) => [id, index % 2 === 0 ? 'A' : 'B'] as const),
  )
  patchState(ctx, {
    members: ctx.state.members.map((member) => {
      const team = teamOf.get(member.id)
      return team === undefined || team === member.team
        ? member
        : { ...member, team }
    }),
  })
}

export function handleSetReady(
  ctx: RoomContext,
  command: Command<'lobby.set-ready'>,
): void {
  requireLobby(ctx, 'Ready up in the lobby.')
  const actor = requireHuman(ctx, command.actorId)
  if (typeof command.ready !== 'boolean')
    reject('BAD_COMMAND', 'Ready must be on or off.')
  if (actor.ready === command.ready) return
  updateMember(ctx, actor.id, (member) => ({ ...member, ready: command.ready }))
}

function sameWordList(
  left: readonly string[],
  right: readonly string[],
): boolean {
  return (
    left.length === right.length &&
    left.every((word, index) => word === right[index])
  )
}

export function handleUpdateSettings(
  ctx: RoomContext,
  command: Command<'lobby.update-settings'>,
): void {
  requireLobby(ctx, 'Settings can only change in the lobby.')
  requireHost(ctx, command.actorId, 'Only the host can change settings.')
  const settings: RoomSettings = applySettingsPatch(
    ctx.state.settings,
    command.patch,
  )
  if (settingsEqual(settings, ctx.state.settings)) return
  const replacedCustomWords = !sameWordList(
    settings.customWords,
    ctx.state.settings.customWords,
  )
  patchState(ctx, {
    settings,
    ...(replacedCustomWords ? { customWordsOwnerId: command.actorId } : {}),
    members: ctx.state.members.map((member) =>
      member.kind === 'human' && member.ready
        ? { ...member, ready: false }
        : member,
    ),
  })
}

export function handleAddBot(
  ctx: RoomContext,
  command: Command<'lobby.add-bot'>,
): void {
  requireLobby(ctx, 'Bots can only be added in the lobby.')
  requireHost(ctx, command.actorId, 'Only the host can add bots.')
  if (!isTeamId(command.team)) reject('BAD_COMMAND', 'Unknown team.')
  if (activeMembers(ctx.state).length >= MAX_ROOM_MEMBERS) {
    reject('ROOM_FULL', `This room is full (${MAX_ROOM_MEMBERS} players).`)
  }
  if (teamRoster(ctx.state, command.team).length >= MAX_MEMBERS_PER_TEAM) {
    reject('NOT_ALLOWED', `${teamName(ctx.state, command.team)} is full.`)
  }
  let number = ctx.state.nextBotNumber
  while (findMember(ctx.state, `bot_${number}`) !== undefined) number += 1
  const id = `bot_${number}`
  const baseName = BOT_NAMES[(number - 1) % BOT_NAMES.length] ?? 'Bot'
  const bot: RoomMember = {
    id,
    kind: 'bot',
    displayName: uniqueName(ctx.state, baseName, id),
    team: command.team,
    joinedAtMs: ctx.now,
    connected: true,
    lastSeenAtMs: ctx.now,
    ready: true,
    accountId: null,
    memory: EMPTY_WORD_MEMORY,
  }
  patchState(ctx, {
    members: [...ctx.state.members, bot],
    nextBotNumber: number + 1,
  })
}

export function handleRemoveMember(
  ctx: RoomContext,
  command: Command<'lobby.remove-member'>,
): void {
  requireLobby(ctx, 'Players can only be removed in the lobby.')
  requireHost(ctx, command.actorId, 'Only the host can remove players.')
  if (command.memberId === command.actorId) {
    reject('NOT_ALLOWED', "You can't remove yourself.")
  }
  if (findActiveMember(ctx.state, command.memberId) === undefined) {
    reject('BAD_COMMAND', 'That player is not here.')
  }
  patchState(ctx, {
    members: ctx.state.members.filter(
      (member) => member.id !== command.memberId,
    ),
  })
}

export function handleSetHost(
  ctx: RoomContext,
  command: Command<'lobby.set-host'>,
): void {
  requireHost(ctx, command.actorId, 'Only the host can hand over hosting.')
  if (command.memberId === command.actorId) {
    reject('NOT_ALLOWED', "You're already the host.")
  }
  const next = findActiveMember(ctx.state, command.memberId)
  if (next === undefined) reject('BAD_COMMAND', 'That player is not here.')
  if (next.kind !== 'human') {
    reject('NOT_ALLOWED', "A practice bot can't be the host.")
  }
  patchState(ctx, { hostId: next.id })
}

function listNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

function playerCount(count: number): string {
  if (count === 0) return 'nobody'
  return count === 1 ? '1 player' : `${count} players`
}

export function lobbyBlockers(state: RoomState): string[] {
  const blockers: string[] = []
  for (const team of TEAM_IDS) {
    const roster = teamRoster(state, team)
    const offline = roster.filter((member) => !member.connected)
    const here = roster.length - offline.length
    if (roster.length < MIN_MEMBERS_PER_TEAM) {
      blockers.push(
        `${teamName(state, team)} needs at least ${MIN_MEMBERS_PER_TEAM} players`,
      )
    } else if (roster.length > MAX_MEMBERS_PER_TEAM) {
      blockers.push(
        `${teamName(state, team)} has more than ${MAX_MEMBERS_PER_TEAM} players`,
      )
    } else if (here < MIN_MEMBERS_PER_TEAM) {
      const names = listNames(offline.map((member) => member.displayName))
      const verb = offline.length === 1 ? 'is' : 'are'
      blockers.push(
        `${names} ${verb} offline, so ${teamName(state, team)} would start with ${playerCount(here)}`,
      )
    }
  }
  for (const member of activeMembers(state)) {
    if (
      member.kind === 'human' &&
      member.connected &&
      member.id !== state.hostId &&
      !member.ready
    ) {
      blockers.push(`Waiting for ${member.displayName} to ready up`)
    }
  }
  if (playableRoundModes(state.settings).includes('frenzy')) {
    const needed = frenzyWordsNeeded(state.settings)
    if (frenzyPool(state.settings).length < needed) {
      blockers.push(
        `Frenzy needs at least ${needed} easy words. Turn on more packs, or add more words set to Easy or Med.`,
      )
    }
  }
  const { customWordsMode, customWords, wordChoiceCount } = state.settings
  const customCount = countCustomWords(customWords)
  if (
    customWordsMode === 'only' &&
    customCount > 0 &&
    customCount < 2 * wordChoiceCount
  ) {
    blockers.push(
      `Add at least ${2 * wordChoiceCount} custom words, or mix them with packs`,
    )
  }
  return blockers
}

export function handleMatchStart(
  ctx: RoomContext,
  command: Command<'match.start'>,
): void {
  requireLobby(ctx, 'The match has already started.')
  requireHost(ctx, command.actorId, 'Only the host can start the match.')
  const [blocker] = lobbyBlockers(ctx.state)
  if (blocker !== undefined) reject('NOT_ALLOWED', `${blocker}.`)
  startMatch(ctx)
}
