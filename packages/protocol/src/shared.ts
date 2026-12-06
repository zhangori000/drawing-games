import { KEY_THAT_PARSED_JSON_RECORDS_CANNOT_HOLD } from '@drawing-games/drawing-model'
import { z } from 'zod'

export const PROTOCOL_VERSION = 1 as const

const OPAQUE_ID_PATTERN = /^[A-Za-z0-9_-]+$/

export function stringCappedBeforeAnyPatternRuns(
  maxLength: number,
  tooLongMessage?: string,
) {
  return z
    .string()
    .max(
      maxLength,
      tooLongMessage === undefined
        ? { abort: true }
        : { abort: true, error: tooLongMessage },
    )
}

export const commandIdSchema = stringCappedBeforeAnyPatternRuns(128)
  .min(1)
  .regex(OPAQUE_ID_PATTERN)

export const sessionIdSchema = stringCappedBeforeAnyPatternRuns(128)
  .min(1)
  .regex(OPAQUE_ID_PATTERN)

export const strokeIdSchema = stringCappedBeforeAnyPatternRuns(128)
  .min(1)
  .regex(OPAQUE_ID_PATTERN)
  .refine((strokeId) => strokeId !== KEY_THAT_PARSED_JSON_RECORDS_CANNOT_HOLD)

export const canvasIdSchema = stringCappedBeforeAnyPatternRuns(64)
  .min(1)
  .regex(OPAQUE_ID_PATTERN)

const MAX_ROOM_CODE_LENGTH = 8

export const roomCodeSchema =
  stringCappedBeforeAnyPatternRuns(MAX_ROOM_CODE_LENGTH).regex(
    /^[A-Z0-9]{4,8}$/,
  )

export const sequenceSchema = z
  .number()
  .int()
  .nonnegative()
  .max(Number.MAX_SAFE_INTEGER)

/**
 * The shortest developer key (ADMIN_KEY) the server accepts: a key a person
 * might pick is too short to survive guessing, and `openssl rand -base64 32`
 * gives 44 characters (review finding F9). The admin pages refuse a shorter
 * key before sending it, and say how to make a new one.
 */
export const MIN_ADMIN_KEY_LENGTH = 32

export const MAX_DISPLAY_NAME_CODE_POINTS = 24

export const MAX_UTF16_UNITS_PER_CODE_POINT = 2

export function codePointCount(text: string): number {
  return Array.from(text).length
}

const SPACES_TOLERATED_AROUND_A_DISPLAY_NAME = 16

export const displayNameSchema = stringCappedBeforeAnyPatternRuns(
  MAX_DISPLAY_NAME_CODE_POINTS * MAX_UTF16_UNITS_PER_CODE_POINT +
    SPACES_TOLERATED_AROUND_A_DISPLAY_NAME,
)
  .trim()
  .min(1)
  .refine((name) => codePointCount(name) <= MAX_DISPLAY_NAME_CODE_POINTS, {
    message: `Display names are at most ${MAX_DISPLAY_NAME_CODE_POINTS} characters.`,
  })
