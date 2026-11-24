import type { TeamId } from '../types'
import { otherTeam } from '../types'
import { runPhaseDeadline } from './advance'
import type { RoomContext } from './context'
import { reject, requireRound, updateTeamRound } from './context'
import { solveRound } from './guess'
import { findActiveMember, teamRoster } from './members'
import { isRunningMatchPhase } from './phases'
import type { RoomCommand } from './types'

type Command<T extends RoomCommand['type']> = Extract<RoomCommand, { type: T }>

export function handleDevSkipPhase(
  ctx: RoomContext,
  command: Command<'dev.skip-phase'>,
): void {
  if (ctx.state.hostId !== command.actorId) {
    reject('NOT_ALLOWED', 'Only the host can skip ahead.')
  }
  if (!isRunningMatchPhase(ctx.state.phase)) {
    reject('NOT_ALLOWED', 'There is nothing to skip right now.')
  }
  if (command.outcome === undefined) {
    runPhaseDeadline(ctx)
    return
  }
  decideRound(ctx, command.actorId, command.outcome)
}

const FEWEST_POINTS_THAT_WIN_A_ROUND = 1

function keepEnoughOfTheSolveToWinTheRound(
  ctx: RoomContext,
  winner: TeamId,
): void {
  updateTeamRound(ctx, winner, (teamRound) => {
    const solution = teamRound.solution
    if (
      solution === null ||
      solution.points >= FEWEST_POINTS_THAT_WIN_A_ROUND
    ) {
      return teamRound
    }
    const { speedScore, difficultyBonus } = solution.breakdown
    return {
      ...teamRound,
      solution: {
        ...solution,
        points: FEWEST_POINTS_THAT_WIN_A_ROUND,
        breakdown: {
          ...solution.breakdown,
          hintCost:
            speedScore + difficultyBonus - FEWEST_POINTS_THAT_WIN_A_ROUND,
          total: FEWEST_POINTS_THAT_WIN_A_ROUND,
        },
      },
    }
  })
}

function decideRound(
  ctx: RoomContext,
  actorId: string,
  outcome: 'win' | 'lose',
): void {
  if (ctx.state.phase === 'word-draft') runPhaseDeadline(ctx)
  if (ctx.state.phase !== 'drawing') {
    reject('NOT_ALLOWED', 'A round is only won or lost while it is played.')
  }
  const actor = findActiveMember(ctx.state, actorId)
  if (actor === undefined) reject('NOT_ALLOWED', 'You are not in this room.')
  const winner = outcome === 'win' ? actor.team : otherTeam(actor.team)
  const round = requireRound(ctx.state)
  if (round.teams[otherTeam(winner)].solution !== null) {
    reject('NOT_ALLOWED', 'The other team already solved this round.')
  }
  if (round.teams[winner].solution === null) {
    const drawerId = round.teams[winner].drawerId
    const guessers = teamRoster(ctx.state, winner).filter(
      (member) => member.id !== drawerId,
    )
    const guesser =
      guessers.find((member) => member.id === actorId) ?? guessers[0]
    if (guesser === undefined) {
      reject('NOT_ALLOWED', 'That team has nobody to guess.')
    }
    solveRound(ctx, winner, guesser.id)
  }
  keepEnoughOfTheSolveToWinTheRound(ctx, winner)
  if (ctx.state.phase === 'drawing') runPhaseDeadline(ctx)
}
