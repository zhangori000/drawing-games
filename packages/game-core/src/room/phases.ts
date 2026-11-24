import type { RoomPhase } from './types'

export const RUNNING_MATCH_PHASES: readonly RoomPhase[] = [
  'word-draft',
  'drawing',
  'round-results',
  'showdown',
]

export function isRunningMatchPhase(phase: RoomPhase): boolean {
  return RUNNING_MATCH_PHASES.includes(phase)
}
