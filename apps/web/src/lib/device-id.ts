import { readString, writeString } from './browser-storage'
import { randomId } from './random-id'

const DEVICE_ID_KEY = 'dd.device.v1'

let remembered: string | null = null

/**
 * A random id for this browser, sent with likes and shares so one browser
 * counts once. It is not tied to a person and the server keeps only its hash.
 */
export function deviceId(): string {
  if (remembered !== null) return remembered
  const saved = readString('local', DEVICE_ID_KEY)
  if (saved !== null && /^[A-Za-z0-9_-]{16,64}$/.test(saved)) {
    remembered = saved
    return saved
  }
  const created = randomId(22)
  writeString('local', DEVICE_ID_KEY, created)
  remembered = created
  return created
}

export const DEVICE_HEADER = 'X-Device'
