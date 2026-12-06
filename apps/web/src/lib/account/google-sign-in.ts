import { accountIdFromToken } from '@drawing-games/protocol'

import * as api from './api'

/**
 * Signs in again with Google as `username`, for changes that need a recent
 * sign-in. The person may pick a Google account linked to another account,
 * or to none: a session of another account is signed out at once and the
 * attempt refused, so the change that follows never runs on the wrong
 * account, and an unknown Google account makes nothing.
 */
export async function signInAgainWithGoogleOf(
  username: string,
  input: api.GoogleCredential,
): Promise<api.AccountSession> {
  const result = await api.signInWithGoogle(input)
  if (result.kind === 'needs-username') {
    throw new api.AccountApiError(
      'GOOGLE_FAILED',
      `That Google account isn’t linked to @${username}. Pick the one that is.`,
      null,
    )
  }
  const { session } = result
  if (accountIdFromToken(session.token) === username) return session
  await api.logout(session.token).catch(() => undefined)
  throw new api.AccountApiError(
    'GOOGLE_IN_USE',
    `That Google account is for a different account. Pick the one for @${username}.`,
    null,
  )
}
