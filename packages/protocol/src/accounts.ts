import { z } from 'zod'

import { displayNameSchema, stringCappedBeforeAnyPatternRuns } from './shared'

export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/
export const MIN_PASSWORD_LENGTH = 6
export const MAX_PASSWORD_LENGTH = 128

const USERNAME_RULE = '3–20 letters, numbers, or underscores'
const MAX_USERNAME_LENGTH = 20
const SPACES_TOLERATED_AROUND_A_USERNAME = 16

export const usernameSchema = stringCappedBeforeAnyPatternRuns(
  MAX_USERNAME_LENGTH + SPACES_TOLERATED_AROUND_A_USERNAME,
  USERNAME_RULE,
)
  .trim()
  .toLowerCase()
  .regex(USERNAME_PATTERN, USERNAME_RULE)

export const passwordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `At least ${MIN_PASSWORD_LENGTH} characters`)
  .max(MAX_PASSWORD_LENGTH)

export const accountDisplayNameSchema = displayNameSchema

export const signupRequestSchema = z.strictObject({
  username: usernameSchema,
  password: passwordSchema,
  displayName: accountDisplayNameSchema.optional(),
})

export const loginRequestSchema = z.strictObject({
  username: usernameSchema,
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
})

export const updateProfileRequestSchema = z.strictObject({
  displayName: accountDisplayNameSchema,
})

export type SignupRequest = z.infer<typeof signupRequestSchema>
export type LoginRequest = z.infer<typeof loginRequestSchema>
export type UpdateProfileRequest = z.infer<typeof updateProfileRequestSchema>

export const ACCOUNT_TOKEN_PATTERN = /^[a-z0-9_]{3,20}\.[A-Za-z0-9_-]{32,128}$/

const MAX_ACCOUNT_TOKEN_SECRET_LENGTH = 128
const MAX_ACCOUNT_TOKEN_LENGTH =
  MAX_USERNAME_LENGTH + '.'.length + MAX_ACCOUNT_TOKEN_SECRET_LENGTH

export function accountIdFromToken(token: string): string | null {
  if (token.length > MAX_ACCOUNT_TOKEN_LENGTH) return null
  if (!ACCOUNT_TOKEN_PATTERN.test(token)) return null
  const dot = token.indexOf('.')
  return token.slice(0, dot)
}

export interface AccountErrorBody {
  readonly error: string
  readonly code:
    | 'INVALID_INPUT'
    | 'USERNAME_TAKEN'
    | 'INVALID_CREDENTIALS'
    | 'RATE_LIMITED'
    | 'UNAUTHORIZED'
    | 'NOT_FOUND'
    | 'INTERNAL'
}
