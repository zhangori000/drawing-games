import { expect, test } from 'vitest'

import { MISSING_ROOM_INFO, RoomsApiError, parseRoomInfo } from './rooms-api'
import {
  ROOM_INFO_BACKOFF_MS,
  ROOM_INFO_POLL_MS,
  roomInfoPollDelayMs,
} from './use-room-info'

test('room info: reads the phase, count and both team rosters', () => {
  expect(
    parseRoomInfo({
      exists: true,
      phase: 'drawing',
      memberCount: 3,
      teams: {
        A: [{ name: 'Ana', bot: false }],
        B: [
          { name: 'Bo', bot: false },
          { name: 'Doodlebot', bot: true },
        ],
      },
    }),
  ).toEqual({
    exists: true,
    phase: 'drawing',
    memberCount: 3,
    teams: {
      A: [{ name: 'Ana', bot: false }],
      B: [
        { name: 'Bo', bot: false },
        { name: 'Doodlebot', bot: true },
      ],
    },
  })
})

test('room info: an older server without rosters still parses', () => {
  expect(
    parseRoomInfo({ exists: true, phase: 'lobby', memberCount: 2 }),
  ).toEqual({
    exists: true,
    phase: 'lobby',
    memberCount: 2,
    teams: { A: [], B: [] },
  })
  expect(parseRoomInfo({ exists: false, phase: null, memberCount: 0 })).toEqual(
    MISSING_ROOM_INFO,
  )
})

test('room info: drops malformed seats and caps a list at a room’s size', () => {
  const info = parseRoomInfo({
    exists: true,
    phase: 'nonsense',
    memberCount: -4,
    teams: {
      A: [
        { name: 'Ana' },
        { name: '   ', bot: false },
        { bot: true },
        'Bo',
        null,
        { name: 'x'.repeat(80), bot: 'yes' },
      ],
      B: Array.from({ length: 40 }, (_, index) => ({ name: `P${index}` })),
    },
  })
  expect(info.phase).toBeNull()
  expect(info.memberCount).toBe(0)
  expect(info.teams.A).toEqual([
    { name: 'Ana', bot: false },
    { name: 'x'.repeat(32), bot: false },
  ])
  expect(info.teams.B).toHaveLength(16)
})

test('room info: a body that is not an object is an error', () => {
  expect(() => parseRoomInfo('nope')).toThrow(RoomsApiError)
  expect(() => parseRoomInfo(null)).toThrow(RoomsApiError)
})

test('room info polling backs off after a failed lookup', () => {
  expect(roomInfoPollDelayMs(false)).toBe(ROOM_INFO_POLL_MS)
  expect(roomInfoPollDelayMs(true)).toBe(ROOM_INFO_BACKOFF_MS)
  // Two phones on one Wi-Fi stay well inside the server's 2 lookups/s.
  expect(ROOM_INFO_POLL_MS).toBeGreaterThanOrEqual(3_000)
  expect(ROOM_INFO_BACKOFF_MS).toBeGreaterThan(ROOM_INFO_POLL_MS)
})
