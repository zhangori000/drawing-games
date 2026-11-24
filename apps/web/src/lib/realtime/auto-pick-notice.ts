import { DIFFICULTY_MULTIPLIERS, type RoomView } from '@drawing-games/game-core'

import { DIFFICULTY_LABELS } from '../difficulty-labels'

export function autoPickNotice(
  previous: RoomView | null,
  next: RoomView,
): string | null {
  if (!previous?.me || !next.me) return null
  if (previous.me.memberId !== next.me.memberId) return null
  if (previous.phase !== 'word-draft' || next.phase !== 'drawing') return null
  if ((previous.match?.number ?? null) !== (next.match?.number ?? null)) {
    return null
  }
  const before = previous.round
  const after = next.round
  if (!before?.mine?.amDrawer || !after?.mine?.amDrawer) return null
  if (before.number !== after.number) return null
  const word = after.mine.word
  if (!word?.autoPicked) return null
  const multiplier = DIFFICULTY_MULTIPLIERS[word.difficulty]
  const stake =
    multiplier > 1
      ? `${DIFFICULTY_LABELS[word.difficulty]} ×${multiplier}`
      : DIFFICULTY_LABELS[word.difficulty]
  return `Time’s up! We picked ${word.term} (${stake}) for you.`
}
