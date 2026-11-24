import type {
  MyTeamRoundView,
  ShowdownMineView,
} from '@drawing-games/game-core'

export function roundGuessClosedReason(
  mine: Pick<MyTeamRoundView, 'canGuess' | 'solved' | 'sittingOut'>,
  opponentName: string,
): string | null {
  if (mine.canGuess) return null
  if (mine.solved) return `Solved! Now watch ${opponentName} scramble.`
  if (mine.sittingOut === 'former-drawer') {
    return 'You saw this word as the drawer. Guess next round!'
  }
  return 'Guessing is closed.'
}

export function showdownGuessClosedReason(
  mine: Pick<ShowdownMineView, 'canGuess' | 'finished' | 'sittingOut'>,
): string | null {
  if (mine.canGuess) return null
  if (mine.finished) return 'Your team is done. Cheer them on!'
  if (mine.sittingOut === 'former-drawer') {
    return 'You saw this card as the drawer. Guess the next one!'
  }
  return 'Guessing is closed.'
}
