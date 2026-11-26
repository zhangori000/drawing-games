import { describe, expect, it } from 'vitest'

import { MAX_ROOM_PACK_IDS, roomSettingsPatchSchema } from './commands'

const packIds = (count: number) =>
  Array.from({ length: count }, (_, index) => `pack-${index}`)

describe('room pack ids', () => {
  it('accept a host switching on every pack, up to the cap', () => {
    expect(MAX_ROOM_PACK_IDS).toBeGreaterThanOrEqual(64)
    expect(
      roomSettingsPatchSchema.safeParse({
        packIds: packIds(MAX_ROOM_PACK_IDS),
      }).success,
    ).toBe(true)
    expect(
      roomSettingsPatchSchema.safeParse({
        packIds: packIds(MAX_ROOM_PACK_IDS + 1),
      }).success,
    ).toBe(false)
  })
})
