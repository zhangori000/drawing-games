import { MAX_DISPLAY_NAME_LENGTH } from '@drawing-games/game-core'

import {
  isRecord,
  listKeys,
  readJson,
  readString,
  removeKey,
  writeJson,
  writeString,
} from './browser-storage'
import { randomId } from './random-id'

export interface Seat {
  readonly memberId: string
  readonly resumeToken: string
  readonly displayName: string
  readonly savedAtMs: number
}

const SEAT_PREFIX = 'dd.seat.'
const TAB_PREFIX = 'dd.tab.'
const DISPLAY_NAME_KEY = 'dd.displayName'
const JOIN_NAME_PREFIX = 'dd.joinName.'
const SESSION_ID_KEY = 'dd.session'
const CLIENT_SEQ_KEY = 'dd.clientSeq'
const SEAT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

const MEMBER_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/
const RESUME_TOKEN_PATTERN = /^[A-Za-z0-9_.-]{16,256}$/
const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/

function latestSeatKey(roomCode: string): string {
  return `${SEAT_PREFIX}${roomCode}`
}

function memberSeatKey(roomCode: string, memberId: string): string {
  return `${SEAT_PREFIX}${roomCode}.${memberId}`
}

function tabKey(roomCode: string): string {
  return `${TAB_PREFIX}${roomCode}`
}

function parseSeat(value: unknown): Seat | null {
  if (!isRecord(value)) return null
  const { memberId, resumeToken, displayName, savedAtMs } = value
  if (typeof memberId !== 'string' || !MEMBER_ID_PATTERN.test(memberId)) {
    return null
  }
  if (
    typeof resumeToken !== 'string' ||
    !RESUME_TOKEN_PATTERN.test(resumeToken)
  ) {
    return null
  }
  return {
    memberId,
    resumeToken,
    displayName: typeof displayName === 'string' ? displayName : '',
    savedAtMs: typeof savedAtMs === 'number' ? savedAtMs : 0,
  }
}

export function loadLatestSeat(roomCode: string): Seat | null {
  return parseSeat(readJson('local', latestSeatKey(roomCode)))
}

export function loadTabSeat(roomCode: string): Seat | null {
  const memberId = readString('session', tabKey(roomCode))
  if (!memberId) return null
  const latest = loadLatestSeat(roomCode)
  if (latest?.memberId === memberId) return latest
  return parseSeat(readJson('local', memberSeatKey(roomCode, memberId)))
}

export function claimSeatForTab(roomCode: string, memberId: string): void {
  writeString('session', tabKey(roomCode), memberId)
}

export function saveSeat(
  roomCode: string,
  seat: Omit<Seat, 'savedAtMs'>,
  nowMs = Date.now(),
): Seat {
  const stored: Seat = { ...seat, savedAtMs: nowMs }
  writeJson('local', latestSeatKey(roomCode), stored)
  writeJson('local', memberSeatKey(roomCode, seat.memberId), stored)
  claimSeatForTab(roomCode, seat.memberId)
  pruneExpiredSeats(nowMs)
  return stored
}

export function updateSeatDisplayName(
  roomCode: string,
  memberId: string,
  displayName: string,
): void {
  for (const key of [
    latestSeatKey(roomCode),
    memberSeatKey(roomCode, memberId),
  ]) {
    const seat = parseSeat(readJson('local', key))
    if (
      seat &&
      seat.memberId === memberId &&
      seat.displayName !== displayName
    ) {
      writeJson('local', key, { ...seat, displayName })
    }
  }
}

export function forgetSeat(roomCode: string, memberId?: string): void {
  const target =
    memberId ??
    readString('session', tabKey(roomCode)) ??
    loadLatestSeat(roomCode)?.memberId
  if (!target) return

  removeKey('local', memberSeatKey(roomCode, target))
  if (loadLatestSeat(roomCode)?.memberId === target) {
    removeKey('local', latestSeatKey(roomCode))
  }
  if (readString('session', tabKey(roomCode)) === target) {
    removeKey('session', tabKey(roomCode))
  }
}

function pruneExpiredSeats(nowMs: number): void {
  for (const key of listKeys('local')) {
    if (!key.startsWith(SEAT_PREFIX)) continue
    const seat = parseSeat(readJson('local', key))
    if (!seat || nowMs - seat.savedAtMs > SEAT_MAX_AGE_MS) {
      removeKey('local', key)
    }
  }
}

export function getRememberedDisplayName(): string {
  return (
    readString('local', DISPLAY_NAME_KEY)?.slice(0, MAX_DISPLAY_NAME_LENGTH) ??
    ''
  )
}

export function rememberDisplayName(displayName: string): void {
  const trimmed = displayName.trim().slice(0, MAX_DISPLAY_NAME_LENGTH)
  if (trimmed) writeString('local', DISPLAY_NAME_KEY, trimmed)
}

export function normalizeDisplayName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, MAX_DISPLAY_NAME_LENGTH)
}

function joinNameKey(roomCode: string): string {
  return `${JOIN_NAME_PREFIX}${roomCode}`
}

export function saveJoinName(roomCode: string, displayName: string): void {
  const name = normalizeDisplayName(displayName)
  if (!name) return
  writeString('session', joinNameKey(roomCode), name)
  rememberDisplayName(name)
}

export function loadJoinName(roomCode: string): string | null {
  const stored = readString('session', joinNameKey(roomCode))
  return (stored && normalizeDisplayName(stored)) || null
}

export function clearJoinName(roomCode: string): void {
  removeKey('session', joinNameKey(roomCode))
}

export function getTabSessionId(): string {
  const existing = readString('session', SESSION_ID_KEY)
  if (existing && SESSION_ID_PATTERN.test(existing)) return existing
  const created = randomId()
  writeString('session', SESSION_ID_KEY, created)
  return created
}

export function loadClientSeq(): number {
  const value = Number(readString('session', CLIENT_SEQ_KEY))
  return Number.isSafeInteger(value) && value > 0 ? value : 0
}

export function storeClientSeq(value: number): void {
  writeString('session', CLIENT_SEQ_KEY, String(value))
}
