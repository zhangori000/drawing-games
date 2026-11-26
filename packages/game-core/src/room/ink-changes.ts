import type { TeamId } from '../types'
import { TEAM_IDS } from '../types'
import type { InkTail, RoomState } from './types'

export type InkField =
  'strokeCount' | 'inkLength' | 'inkTail' | 'firstStrokeAtMs'

export const INK_FIELDS: readonly InkField[] = [
  'strokeCount',
  'inkLength',
  'inkTail',
  'firstStrokeAtMs',
]

export const LIVE_INK_FIELDS: readonly InkField[] = [
  'inkLength',
  'inkTail',
  'firstStrokeAtMs',
]

interface InkTailHolder {
  readonly inkTail?: InkTail
}

interface TeamsHolder {
  readonly teams: Readonly<Record<TeamId, object>>
}

function sameExcept(
  before: object,
  after: object,
  ignored: readonly string[],
): boolean {
  if (before === after) return true
  const beforeFields = before as Readonly<Record<string, unknown>>
  const afterFields = after as Readonly<Record<string, unknown>>
  const keys = new Set([...Object.keys(before), ...Object.keys(after)])
  for (const key of keys) {
    if (ignored.includes(key)) continue
    if (beforeFields[key] !== afterFields[key]) return false
  }
  return true
}

function teamsDifferOnlyIn(
  before: TeamsHolder | null,
  after: TeamsHolder | null,
  fields: readonly InkField[],
): boolean {
  if (before === after) return true
  if (before === null || after === null) return false
  return (
    sameExcept(before, after, ['teams']) &&
    TEAM_IDS.every((team) =>
      sameExcept(before.teams[team], after.teams[team], fields),
    )
  )
}

export function changedOnlyIn(
  before: RoomState,
  after: RoomState,
  fields: readonly InkField[],
): boolean {
  if (before === after) return true
  if (before.match === null || after.match === null) return false
  return (
    sameExcept(before, after, ['match']) &&
    sameExcept(before.match, after.match, ['round', 'showdown']) &&
    teamsDifferOnlyIn(before.match.round, after.match.round, fields) &&
    teamsDifferOnlyIn(before.match.showdown, after.match.showdown, fields)
  )
}

function withoutInkTail<T extends InkTailHolder>(teamState: T): T {
  if (teamState.inkTail === undefined) return teamState
  const { inkTail: _unfinished, ...rest } = teamState
  return rest as T
}

function teamsWithoutInkTails<T extends InkTailHolder>(
  teams: Readonly<Record<TeamId, T>>,
): Readonly<Record<TeamId, T>> {
  if (TEAM_IDS.every((team) => teams[team].inkTail === undefined)) return teams
  return TEAM_IDS.reduce<Readonly<Record<TeamId, T>>>(
    (next, team) => ({ ...next, [team]: withoutInkTail(teams[team]) }),
    teams,
  )
}

function withTeams<H extends TeamsHolder>(holder: H, teams: H['teams']): H {
  return teams === holder.teams ? holder : { ...holder, teams }
}

export function forgetUnfinishedStrokes(state: RoomState): RoomState {
  const match = state.match
  if (match === null) return state
  const round =
    match.round === null
      ? null
      : withTeams(match.round, teamsWithoutInkTails(match.round.teams))
  const showdown =
    match.showdown === null
      ? null
      : withTeams(match.showdown, teamsWithoutInkTails(match.showdown.teams))
  if (round === match.round && showdown === match.showdown) return state
  return { ...state, match: { ...match, round, showdown } }
}
