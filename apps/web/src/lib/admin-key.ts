import { MIN_ADMIN_KEY_LENGTH } from '@drawing-games/protocol'

import { isRecord, readString, removeKey, writeJson } from './browser-storage'

const ADMIN_KEY_KEY = 'dd.adminKey.v1'

/** A saved key is forgotten 30 days after it was typed, used or not. */
export const ADMIN_KEY_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000

/** A clock that moved back a little should not throw the key away. */
const CLOCK_SLACK_MS = 5 * 60 * 1000

interface StoredAdminKey {
  readonly key: string
  readonly savedAtMs: number
}

type Parsed =
  | { readonly kind: 'stored'; readonly value: StoredAdminKey }
  | { readonly kind: 'plain'; readonly key: string }
  | { readonly kind: 'unusable' }

/** Earlier versions saved the bare key; now it is { key, savedAtMs }. */
function parse(raw: string): Parsed {
  let value: unknown = null
  try {
    value = JSON.parse(raw) as unknown
  } catch {
    value = null
  }
  if (isRecord(value)) {
    const { key, savedAtMs } = value
    return typeof key === 'string' &&
      key.trim().length > 0 &&
      typeof savedAtMs === 'number' &&
      Number.isFinite(savedAtMs)
      ? { kind: 'stored', value: { key: key.trim(), savedAtMs } }
      : { kind: 'unusable' }
  }
  const plain = raw.trim()
  return plain.length > 0 ? { kind: 'plain', key: plain } : { kind: 'unusable' }
}

function isFresh(savedAtMs: number, nowMs: number): boolean {
  const ageMs = nowMs - savedAtMs
  return ageMs >= -CLOCK_SLACK_MS && ageMs < ADMIN_KEY_LIFETIME_MS
}

/**
 * The developer's key for the private dashboards, kept in this browser for
 * 30 days so it does not have to be typed on every visit.
 */
export function readAdminKey(nowMs: number = Date.now()): string | null {
  const raw = readString('local', ADMIN_KEY_KEY)
  if (raw === null) return null
  const parsed = parse(raw)
  if (parsed.kind === 'plain') {
    // A key saved before expiry existed: start its 30 days now.
    saveAdminKey(parsed.key, nowMs)
    return parsed.key
  }
  if (parsed.kind === 'stored' && isFresh(parsed.value.savedAtMs, nowMs)) {
    return parsed.value.key
  }
  removeKey('local', ADMIN_KEY_KEY)
  return null
}

export function saveAdminKey(key: string, nowMs: number = Date.now()): void {
  const trimmed = key.trim()
  if (trimmed.length === 0) {
    forgetAdminKey()
    return
  }
  const stored: StoredAdminKey = { key: trimmed, savedAtMs: nowMs }
  writeJson('local', ADMIN_KEY_KEY, stored)
}

export function forgetAdminKey(): void {
  removeKey('local', ADMIN_KEY_KEY)
}

/**
 * Whether the server would ignore this key for being shorter than
 * MIN_ADMIN_KEY_LENGTH. The pages say so before sending anything, because the
 * server's answer to a short key looks the same as to a wrong one.
 */
export function isAdminKeyTooShort(key: string): boolean {
  const trimmed = key.trim()
  return trimmed.length > 0 && trimmed.length < MIN_ADMIN_KEY_LENGTH
}

export type AdminKeyProblem = 'too-short' | 'wrong'

/** Why the key saved in this browser did not open the page, or null when none is saved. */
export function savedAdminKeyProblem(
  nowMs: number = Date.now(),
): AdminKeyProblem | null {
  const saved = readAdminKey(nowMs)
  if (saved === null) return null
  return isAdminKeyTooShort(saved) ? 'too-short' : 'wrong'
}

export const ADMIN_KEY_TOO_SHORT_TEXT = `That key is too short. Developer keys need ${MIN_ADMIN_KEY_LENGTH} or more characters now. Make a new one on your computer, then copy it to your phone (AirDrop or your password manager) and paste it here.`

/** The two commands that make a new key and put it on the server, run from the repository. */
export const NEW_ADMIN_KEY_STEPS: readonly {
  readonly label: string
  readonly command: string
}[] = [
  { label: 'Make a new key:', command: 'openssl rand -base64 32' },
  {
    label: 'Put it on the server (paste the key when it asks):',
    command:
      'pnpm --filter @drawing-games/realtime exec wrangler secret put ADMIN_KEY',
  },
]

/** A key too short to be accepted is never sent. */
export function adminHeaders(): Record<string, string> {
  const key = readAdminKey()
  return key === null || isAdminKeyTooShort(key)
    ? {}
    : { Authorization: `Bearer ${key}` }
}
