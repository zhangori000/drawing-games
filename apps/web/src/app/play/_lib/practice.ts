import { otherTeam, type RoomView, type TeamId } from '@drawing-games/game-core'

import { readString, writeString } from '@/lib/browser-storage'

const PRACTICE_KEY_PREFIX = 'dd.practice.'
const claimedThisPage = new Set<string>()

export function practiceBotPlan(view: RoomView): readonly TeamId[] | null {
  const me = view.me
  if (view.phase !== 'lobby' || !me?.isHost) return null
  if (view.members.length !== 1 || view.members[0]?.id !== me.memberId) {
    return null
  }
  const rival = otherTeam(me.team)
  return [me.team, rival, rival]
}

export function claimPracticeSetup(roomCode: string): boolean {
  const key = `${PRACTICE_KEY_PREFIX}${roomCode}`
  if (claimedThisPage.has(key) || readString('session', key) === '1') {
    return false
  }
  claimedThisPage.add(key)
  writeString('session', key, '1')
  return true
}
