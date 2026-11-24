import type { RoomSettings } from '@drawing-games/game-core'
import type { RoomSettingsPatch } from '@drawing-games/protocol'

import { isRoomCommandError } from '@/lib/realtime/command-error'

export type SettingKey = keyof RoomSettings

export interface DraftEntry {
  readonly value: RoomSettings[SettingKey]
  readonly phase: 'pending' | 'sent' | 'acked'
  readonly editRevision: number
  readonly settingsSnapshotAtAck: RoomSettings | null
}

export type DraftEntries = Partial<Record<SettingKey, DraftEntry>>

export type DraftBatch = readonly (readonly [SettingKey, DraftEntry])[]

export function entryList(entries: DraftEntries): [SettingKey, DraftEntry][] {
  return (Object.keys(entries) as SettingKey[]).flatMap((key) => {
    const entry = entries[key]
    return entry ? [[key, entry] as [SettingKey, DraftEntry]] : []
  })
}

export function collectAndMarkPendingEditsSent(
  entries: DraftEntries,
  server: RoomSettings,
): { readonly next: DraftEntries; readonly batch: DraftBatch } {
  const next: DraftEntries = {}
  const batch: [SettingKey, DraftEntry][] = []
  for (const [key, entry] of entryList(entries)) {
    if (entry.phase === 'pending') {
      const sent: DraftEntry = { ...entry, phase: 'sent' }
      batch.push([key, sent])
      next[key] = sent
    } else if (
      entry.phase === 'sent' ||
      entry.settingsSnapshotAtAck === server
    ) {
      next[key] = entry
    }
  }
  return { next, batch }
}

export function settleBatch(
  entries: DraftEntries,
  batch: DraftBatch,
  accepted: boolean,
  server: RoomSettings,
): DraftEntries {
  const after: DraftEntries = { ...entries }
  for (const [key, sent] of batch) {
    const entry = after[key]
    if (!entry || entry.editRevision !== sent.editRevision) continue
    if (accepted) {
      after[key] = { ...entry, phase: 'acked', settingsSnapshotAtAck: server }
    } else {
      delete after[key]
    }
  }
  return after
}

export function editsNotSupersededSinceSend(
  entries: DraftEntries,
  batch: DraftBatch,
): DraftBatch {
  return batch.filter(
    ([key, sent]) => entries[key]?.editRevision === sent.editRevision,
  )
}

export function shouldRetryAlone(batch: DraftBatch, error: unknown): boolean {
  return (
    batch.length > 1 &&
    isRoomCommandError(error) &&
    error.code === 'BAD_COMMAND'
  )
}

export function mergeDraft(
  server: RoomSettings,
  entries: DraftEntries,
): RoomSettings {
  let merged: RoomSettings = server
  for (const [key, entry] of entryList(entries)) {
    if (entry.phase === 'acked' && entry.settingsSnapshotAtAck !== server)
      continue
    merged = { ...merged, [key]: entry.value }
  }
  return merged
}

export function toPatch(batch: DraftBatch): RoomSettingsPatch {
  const patch: Record<string, unknown> = {}
  for (const [key, entry] of batch) {
    const value = entry.value
    patch[key] = Array.isArray(value) ? [...value] : value
  }
  return patch as RoomSettingsPatch
}
