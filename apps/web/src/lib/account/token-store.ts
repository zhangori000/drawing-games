import { ACCOUNT_TOKEN_PATTERN } from '@drawing-games/protocol'

import { isRecord, readJson, removeKey, writeJson } from '../browser-storage'

export const ACCOUNT_STORAGE_KEY = 'dd.account.v1'
const CHANGE_EVENT = 'dd:account-token'

interface UnpersistedSession {
  readonly token: string | null
}

let sessionHeldOnlyInMemory: UnpersistedSession | null = null

function readPersistedAccountToken(): string | null {
  const stored = readJson('local', ACCOUNT_STORAGE_KEY)
  const token = isRecord(stored) ? stored.token : null
  return typeof token === 'string' && ACCOUNT_TOKEN_PATTERN.test(token)
    ? token
    : null
}

function holdInMemoryUnlessPersisted(token: string | null): void {
  sessionHeldOnlyInMemory =
    readPersistedAccountToken() === token ? null : { token }
}

function trustStorageAgain(): void {
  sessionHeldOnlyInMemory = null
}

export function readAccountToken(): string | null {
  return sessionHeldOnlyInMemory
    ? sessionHeldOnlyInMemory.token
    : readPersistedAccountToken()
}

export function isCurrentAccountToken(token: string): boolean {
  return readAccountToken() === token
}

export function writeAccountToken(token: string): void {
  writeJson('local', ACCOUNT_STORAGE_KEY, { token })
  holdInMemoryUnlessPersisted(token)
  announce()
}

export function clearAccountToken(): void {
  removeKey('local', ACCOUNT_STORAGE_KEY)
  holdInMemoryUnlessPersisted(null)
  announce()
}

export function clearAccountTokenIfStillCurrent(token: string): boolean {
  if (!isCurrentAccountToken(token)) return false
  clearAccountToken()
  return true
}

/**
 * Puts the token the server gave in place of this one, after a change that
 * ended every session and handed the caller a new one (a password change,
 * removing every passkey). False, writing nothing, when this browser has
 * left that session since (signed out, or into another account).
 */
export function replaceAccountTokenIfStillCurrent(
  previous: string,
  replacement: string,
): boolean {
  if (!isCurrentAccountToken(previous)) return false
  writeAccountToken(replacement)
  return true
}

export function subscribeAccountToken(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== ACCOUNT_STORAGE_KEY) return
    trustStorageAgain()
    listener()
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener(CHANGE_EVENT, listener)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(CHANGE_EVENT, listener)
  }
}

function announce(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(CHANGE_EVENT))
  }
}
