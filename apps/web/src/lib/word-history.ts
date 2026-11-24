import { readJson, removeKey, writeJson } from './browser-storage'

export const WORD_HISTORY_KEY = 'dd.wordHistory.v2'
export const LEGACY_WORD_HISTORY_KEY = 'dd.wordHistory.v1'
export const WORD_HISTORY_LIMIT = 300

export interface WordHistory {
  readonly avoid: readonly string[]
  readonly soft: readonly string[]
}

const WORD_ID_PATTERN = /^[a-z0-9-]+\/[a-z0-9-]+$/

export function isRecordableWordId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 160 &&
    WORD_ID_PATTERN.test(value)
  )
}

export function getWordHistory(): WordHistory {
  const stored = readJson('local', WORD_HISTORY_KEY)
  if (stored !== null) return clean(stored)
  const legacy = readJson('local', LEGACY_WORD_HISTORY_KEY)
  if (legacy === null) return { avoid: [], soft: [] }
  const migrated = clean({ avoid: [], soft: legacy })
  writeJson('local', WORD_HISTORY_KEY, migrated)
  removeKey('local', LEGACY_WORD_HISTORY_KEY)
  return migrated
}

export function countRememberedWords(): number {
  const history = getWordHistory()
  return history.avoid.length + history.soft.length
}

export function recordWordHistory(entry: {
  readonly avoid?: readonly string[]
  readonly soft?: readonly string[]
}): void {
  const avoid = (entry.avoid ?? []).filter(isRecordableWordId)
  const soft = (entry.soft ?? []).filter(isRecordableWordId)
  if (avoid.length === 0 && soft.length === 0) return
  const current = getWordHistory()
  writeJson(
    'local',
    WORD_HISTORY_KEY,
    clean({
      avoid: [...avoid, ...current.avoid],
      soft: [...soft, ...current.soft],
    }),
  )
}

function clean(stored: unknown): WordHistory {
  const record =
    typeof stored === 'object' && stored !== null
      ? (stored as Record<string, unknown>)
      : {}
  const avoid = uniqueIds(record.avoid).slice(0, WORD_HISTORY_LIMIT)
  const avoided = new Set(avoid)
  const soft = uniqueIds(record.soft)
    .filter((id) => !avoided.has(id))
    .slice(0, WORD_HISTORY_LIMIT)
  return { avoid, soft }
}

function uniqueIds(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter(isRecordableWordId))]
}
