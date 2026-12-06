import { MAX_DISPLAY_NAME_LENGTH } from '@drawing-games/game-core'
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  accountDisplayNameSchema,
} from '@drawing-games/protocol'

export const USERNAME_MIN_LENGTH = 3
export const USERNAME_MAX_LENGTH = 20

export const USERNAME_HINT = '3–20 letters, numbers, or underscores'
export const NEW_PASSWORD_HINT = `At least ${MIN_PASSWORD_LENGTH} characters. There is no reset by email, so keep it somewhere safe.`

function moreCharacters(missing: number): string {
  return `${missing} more character${missing === 1 ? '' : 's'}`
}

export function usernameIssue(value: string): string | undefined {
  const name = value.trim().toLowerCase()
  if (name.length === 0) return 'Enter a username.'
  const invalid = [...new Set(name.replace(/[a-z0-9_]/g, ''))]
  if (invalid.length > 0) {
    const shown = invalid
      .slice(0, 3)
      .map((character) => (/\s/.test(character) ? 'spaces' : `“${character}”`))
      .join(', ')
    return `Remove ${shown}: only letters, numbers, and underscores work.`
  }
  if (name.length < USERNAME_MIN_LENGTH) {
    return `Add ${moreCharacters(USERNAME_MIN_LENGTH - name.length)}: usernames need at least ${USERNAME_MIN_LENGTH}.`
  }
  if (name.length > USERNAME_MAX_LENGTH) {
    return `Shorten it to ${USERNAME_MAX_LENGTH} characters or fewer.`
  }
  return undefined
}

export function newPasswordIssue(value: string): string | undefined {
  if (value.length === 0) return 'Choose a password.'
  if (value.length < MIN_PASSWORD_LENGTH) {
    return `Add ${moreCharacters(MIN_PASSWORD_LENGTH - value.length)}: passwords need at least ${MIN_PASSWORD_LENGTH}.`
  }
  if (value.length > MAX_PASSWORD_LENGTH) {
    return `Shorten it to ${MAX_PASSWORD_LENGTH} characters or fewer.`
  }
  return undefined
}

/**
 * The account form's password field: sign-up makes a new password, which gets
 * a Show button because that first password is the master key and has no
 * reset (R3-PHONE-1); log in types the current one, with no Show.
 */
export function accountFormPasswordAutoComplete(
  mode: 'signup' | 'login',
): 'new-password' | 'current-password' {
  return mode === 'signup' ? 'new-password' : 'current-password'
}

export function currentPasswordIssue(value: string): string | undefined {
  return value.length === 0 ? 'Enter your password.' : undefined
}

export function displayNameIssue(value: string): string | undefined {
  if (value.trim().length === 0) return undefined
  return accountDisplayNameSchema.safeParse(value).success
    ? undefined
    : `Shorten it to ${MAX_DISPLAY_NAME_LENGTH} characters or fewer.`
}
