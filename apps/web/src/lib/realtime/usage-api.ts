import { usageNoteSchema, type UsageNote } from '@drawing-games/protocol'

import { realtimeHttpUrl } from './config'

export async function getUsageToday(
  signal?: AbortSignal,
): Promise<UsageNote | null> {
  try {
    const response = await fetch(realtimeHttpUrl('/usage'), {
      headers: { Accept: 'application/json' },
      signal,
    })
    if (!response.ok) return null
    const parsed = usageNoteSchema.safeParse(await response.json())
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}
