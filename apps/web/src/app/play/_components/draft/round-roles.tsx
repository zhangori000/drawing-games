'use client'

import { TEAM_NAMES } from '@drawing-games/game-core'

import { TEAM_COLORS, TEAM_SYMBOLS } from '@/components/ui/team-badge'

import type { RolePlayer, TeamRoles } from '../../_lib/round-roles'

const HEAD_CLASS =
  'pb-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-black/45'
/** Names show in full: a long one wraps onto the next line. */
const NAME_CELL_CLASS = 'align-top [overflow-wrap:anywhere]'

function nameOf(player: RolePlayer): string {
  return player.isMe ? `${player.name} (you)` : player.name
}

/**
 * Who draws and who guesses, as three plain lines: a heading and one row
 * per team.
 */
export function RoundRoles({
  teams,
}: {
  readonly teams: readonly TeamRoles[]
}) {
  return (
    <table
      data-testid="round-roles"
      className="w-full table-fixed text-left text-sm leading-6"
    >
      <caption className="sr-only">Who draws and who guesses</caption>
      <colgroup>
        <col className="w-[5.5rem]" />
        <col />
        <col />
      </colgroup>
      <thead>
        <tr>
          <td />
          <th scope="col" className={HEAD_CLASS}>
            Draws
          </th>
          <th scope="col" className={HEAD_CLASS}>
            Guesses
          </th>
        </tr>
      </thead>
      <tbody>
        {teams.map((roles) => (
          <tr key={roles.team} data-testid={`round-roles-${roles.team}`}>
            <th
              scope="row"
              className="whitespace-nowrap pr-2 align-top font-bold"
            >
              <span
                aria-hidden="true"
                style={{ color: TEAM_COLORS[roles.team] }}
              >
                {TEAM_SYMBOLS[roles.team]}{' '}
              </span>
              {TEAM_NAMES[roles.team]}
            </th>
            <td className={`${NAME_CELL_CLASS} pr-2 font-bold`}>
              {nameOf(roles.drawer)}
            </td>
            <td className={`${NAME_CELL_CLASS} text-black/65`}>
              {roles.guessers.length > 0
                ? roles.guessers.map(nameOf).join(', ')
                : 'Nobody'}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
