import { isRecord, readJson, removeKey, writeJson } from '../browser-storage'

/**
 * After someone leaves a room, the browser's Back would open that room again
 * at its join screen, which looks like the game pulled them back in. The
 * room page reads this note and sends them home instead. Starting or joining
 * a room on purpose clears it.
 */
const KEY = 'dd-left-room'
const REMEMBER_MS = 30 * 60_000

export function markLeftRoom(roomCode: string, nowMs = Date.now()): void {
  writeJson('session', KEY, { roomCode, atMs: nowMs })
}

export function forgetLeftRoom(): void {
  removeKey('session', KEY)
}

export function leftRoomRecently(
  roomCode: string,
  nowMs = Date.now(),
): boolean {
  const note = readJson('session', KEY)
  if (!isRecord(note)) return false
  return (
    note.roomCode === roomCode &&
    typeof note.atMs === 'number' &&
    nowMs - note.atMs < REMEMBER_MS
  )
}
