import { readString, removeKey, writeString } from './browser-storage'

const ADMIN_KEY_KEY = 'dd.adminKey.v1'

/** The developer's key for the private dashboards, kept in this browser only. */
export function readAdminKey(): string | null {
  return readString('local', ADMIN_KEY_KEY)
}

export function saveAdminKey(key: string): void {
  const trimmed = key.trim()
  if (trimmed.length === 0) removeKey('local', ADMIN_KEY_KEY)
  else writeString('local', ADMIN_KEY_KEY, trimmed)
}

export function adminHeaders(): Record<string, string> {
  const key = readAdminKey()
  return key === null ? {} : { Authorization: `Bearer ${key}` }
}
