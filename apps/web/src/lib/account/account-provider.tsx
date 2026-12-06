'use client'

import type { AccountProfileView } from '@drawing-games/game-core'
import {
  accountIdFromToken,
  type AccountSecurityView,
  type LoginRequest,
  type PasswordWarning,
  type PasskeyChangeResponse,
  type PasskeyView,
  type SignupRequest,
} from '@drawing-games/protocol'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'

import type { SignedOutReason } from './account-text'
import * as api from './api'
import { signInAgainWithGoogleOf } from './google-sign-in'
import {
  createPasskey,
  signInAgainWithPasskeyOf,
  signInWithPasskey,
} from './passkeys'
import {
  clearAccountToken,
  clearAccountTokenIfStillCurrent,
  isCurrentAccountToken,
  readAccountToken,
  replaceAccountTokenIfStillCurrent,
  subscribeAccountToken,
  writeAccountToken,
} from './token-store'

export type AccountStatus = 'loading' | 'guest' | 'signed-in'

export interface AccountContextValue {
  readonly status: AccountStatus
  readonly token: string | null
  readonly username: string | null
  readonly profile: AccountProfileView | null
  readonly error: string | null
  /**
   * Set after a password sign-in whose password is shorter than the rules
   * for new ones allow, or found in a data leak, until it is changed.
   */
  readonly passwordWarning: PasswordWarning | null
  /** 'ended' when the server ended the session here, rather than the player logging out. */
  readonly signedOutReason: SignedOutReason | null
  signup(input: SignupRequest): Promise<AccountProfileView>
  login(input: LoginRequest): Promise<AccountProfileView>
  logout(): Promise<void>
  refresh(): Promise<void>
  updateDisplayName(displayName: string): Promise<AccountProfileView>
  loadSecurity(): Promise<AccountSecurityView>
  /**
   * Keeps this device signed in, with the new token the server gives in place
   * of the old one, and signs out every other one. `removeOtherWaysIn` also
   * removes every passkey and the Google link. Without a current password it
   * adds one to an account that has none, which needs a recent sign-in
   * (REAUTH_REQUIRED, or MASTER_KEY_REQUIRED with Google) and signs nobody out.
   */
  changePassword(
    currentPassword: string | null,
    newPassword: string,
    options?: { readonly removeOtherWaysIn?: boolean },
  ): Promise<AccountSecurityView>
  /** Needs a sign-in with the master key in the last 10 minutes (MASTER_KEY_REQUIRED). */
  signOutOtherDevices(): Promise<AccountSecurityView>
  /**
   * Signs in again with the password, for changes that need a recent
   * sign-in. The new session replaces this one, which is signed out.
   */
  signInAgain(password: string, turnstileToken?: string): Promise<void>
  /** Signs in with a passkey this browser has: no username. */
  loginWithPasskey(): Promise<AccountProfileView>
  /**
   * Signs in again with a passkey of this same account, for changes that
   * need a recent sign-in. A passkey of another account is refused.
   */
  signInAgainWithPasskey(): Promise<void>
  listPasskeys(): Promise<PasskeyView[]>
  /** Answers REAUTH_REQUIRED when this sign-in is over 10 minutes old. */
  addPasskey(): Promise<PasskeyChangeResponse>
  renamePasskey(
    passkeyId: string,
    nickname: string,
  ): Promise<PasskeyChangeResponse>
  /** Needs a sign-in with the master key; never removes the last way to sign in. */
  removePasskey(passkeyId: string): Promise<PasskeyChangeResponse>
  /**
   * For an account whose master key is Google: needs a Google sign-in in the
   * last 10 minutes. Signs out every other device; this one carries on with
   * a new token.
   */
  removeEveryPasskey(): Promise<PasskeyChangeResponse>
  /** Needs the current password, typed again, and another way to sign in afterwards. */
  removePassword(currentPassword: string): Promise<AccountSecurityView>
  /**
   * Signs in with what Google's button handed over, or makes an account when
   * a username (and the quick human check's token) comes along.
   * 'needs-username' means no account has this Google account yet and
   * nothing was made.
   */
  continueWithGoogle(
    input: api.GoogleCredential & api.GoogleSignupFields,
  ): Promise<GoogleContinueResult>
  /**
   * Signs in again with Google for changes that need a recent sign-in. A
   * Google account of another account is refused.
   */
  signInAgainWithGoogle(input: api.GoogleCredential): Promise<void>
  /** Answers REAUTH_REQUIRED when this sign-in is over 10 minutes old. */
  linkGoogle(input: api.GoogleCredential): Promise<AccountSecurityView>
  /** Needs a sign-in with the master key; never removes the last way to sign in. */
  unlinkGoogle(): Promise<AccountSecurityView>
}

export type GoogleContinueResult =
  | { readonly kind: 'signed-in'; readonly profile: AccountProfileView }
  | { readonly kind: 'needs-username' }

const AccountContext = createContext<AccountContextValue | null>(null)

const FOCUS_REFRESH_MIN_GAP_MS = 5_000

interface ProfileEntry {
  readonly token: string
  readonly profile: AccountProfileView
}

interface ErrorEntry {
  readonly token: string
  readonly message: string
}

interface PasswordWarningEntry {
  readonly token: string
  readonly warning: PasswordWarning
}

type LoadResult =
  | { readonly kind: 'profile'; readonly profile: AccountProfileView }
  | { readonly kind: 'signed-out' }
  | { readonly kind: 'error'; readonly message: string }

async function fetchProfile(token: string): Promise<LoadResult> {
  try {
    return { kind: 'profile', profile: await api.getMe(token) }
  } catch (error) {
    if (error instanceof api.AccountApiError && error.status === 401) {
      return { kind: 'signed-out' }
    }
    return {
      kind: 'error',
      message:
        error instanceof Error ? error.message : 'Could not load profile.',
    }
  }
}

function getServerToken(): string | null | undefined {
  return undefined
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const token = useSyncExternalStore(
    subscribeAccountToken,
    readAccountToken,
    getServerToken,
  )
  const [profileEntry, setProfileEntry] = useState<ProfileEntry | null>(null)
  const [errorEntry, setErrorEntry] = useState<ErrorEntry | null>(null)
  const [warningEntry, setWarningEntry] = useState<PasswordWarningEntry | null>(
    null,
  )
  const [signedOutReason, setSignedOutReason] =
    useState<SignedOutReason | null>(null)
  const lastRefreshAt = useRef(0)

  const applyLoad = useCallback((requestToken: string, result: LoadResult) => {
    if (!isCurrentAccountToken(requestToken)) return
    if (result.kind === 'profile') {
      setProfileEntry({ token: requestToken, profile: result.profile })
      setErrorEntry(null)
      return
    }
    if (result.kind === 'signed-out') {
      clearAccountToken()
      setProfileEntry(null)
      setErrorEntry(null)
      setSignedOutReason('ended')
      return
    }
    setErrorEntry({ token: requestToken, message: result.message })
  }, [])

  const load = useCallback(
    (requestToken: string) => {
      lastRefreshAt.current = Date.now()
      return fetchProfile(requestToken).then((result) =>
        applyLoad(requestToken, result),
      )
    },
    [applyLoad],
  )

  useEffect(() => {
    if (!token) return
    let current = true
    lastRefreshAt.current = Date.now()
    fetchProfile(token).then((result) => {
      if (current) applyLoad(token, result)
    })
    return () => {
      current = false
    }
  }, [token, applyLoad])

  useEffect(() => {
    if (!token) return
    const onFocus = () => {
      if (Date.now() - lastRefreshAt.current < FOCUS_REFRESH_MIN_GAP_MS) return
      void load(token)
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [token, load])

  const signOutIfSessionWasRejected = useCallback(
    (requestToken: string, error: unknown) => {
      const rejected =
        error instanceof api.AccountApiError && error.status === 401
      if (rejected && clearAccountTokenIfStillCurrent(requestToken)) {
        setProfileEntry(null)
        setSignedOutReason('ended')
      }
    },
    [],
  )

  /**
   * Puts the token the server gave in place of this one, after a change that
   * signed out every session (a password change, or removing every passkey).
   * The profile moves to the new token, so the page never flashes to loading.
   * A token for a session this browser has left since is signed out at once.
   */
  const adoptReplacementToken = useCallback(
    (previous: string, replacement: string) => {
      setProfileEntry((entry) =>
        entry?.token === previous
          ? { token: replacement, profile: entry.profile }
          : entry,
      )
      if (!replaceAccountTokenIfStillCurrent(previous, replacement)) {
        void api.logout(replacement).catch(() => undefined)
        return
      }
      lastRefreshAt.current = Date.now()
      setErrorEntry(null)
    },
    [],
  )

  /** Runs a call that needs this session, signing out here if the server ended it. */
  const withSession = useCallback(
    async <T,>(run: (token: string) => Promise<T>): Promise<T> => {
      const current = readAccountToken()
      if (!current) {
        throw new api.AccountApiError(
          'UNAUTHORIZED',
          'You’ve been signed out. Sign in again.',
          401,
        )
      }
      try {
        return await run(current)
      } catch (error) {
        signOutIfSessionWasRejected(current, error)
        throw error
      }
    },
    [signOutIfSessionWasRejected],
  )

  // Stable across profile refreshes, so a screen can load security once per session.
  const loadSecurity = useCallback(
    () => withSession((current) => api.getSecurity(current)),
    [withSession],
  )
  const changePassword = useCallback(
    async (
      currentPassword: string | null,
      newPassword: string,
      options: { readonly removeOtherWaysIn?: boolean } = {},
    ) => {
      const { security } = await withSession(async (current) => {
        const answer = await api.changePassword(current, {
          ...(currentPassword === null ? {} : { currentPassword }),
          newPassword,
          ...(options.removeOtherWaysIn ? { removeOtherWaysIn: true } : {}),
        })
        if (answer.token !== undefined) {
          adoptReplacementToken(current, answer.token)
        }
        return answer
      })
      // The new password met the rules, so any warning about the old one is done.
      setWarningEntry(null)
      return security
    },
    [withSession, adoptReplacementToken],
  )
  const signOutOtherDevices = useCallback(
    () => withSession((current) => api.signOutOthers(current)),
    [withSession],
  )
  const listPasskeys = useCallback(
    () => withSession((current) => api.listPasskeys(current)),
    [withSession],
  )
  const addPasskey = useCallback(
    () => withSession((current) => createPasskey(current)),
    [withSession],
  )
  const renamePasskey = useCallback(
    (passkeyId: string, nickname: string) =>
      withSession((current) => api.renamePasskey(current, passkeyId, nickname)),
    [withSession],
  )
  const removePasskey = useCallback(
    (passkeyId: string) =>
      withSession((current) => api.removePasskey(current, passkeyId)),
    [withSession],
  )
  const removeEveryPasskey = useCallback(
    () =>
      withSession(async (current) => {
        const answer = await api.removeEveryPasskey(current)
        adoptReplacementToken(current, answer.token)
        return { passkeys: answer.passkeys, security: answer.security }
      }),
    [withSession, adoptReplacementToken],
  )
  const removePassword = useCallback(
    (currentPassword: string) =>
      withSession((current) => api.removePassword(current, currentPassword)),
    [withSession],
  )
  const linkGoogle = useCallback(
    (input: api.GoogleCredential) =>
      withSession((current) => api.linkGoogle(current, input)),
    [withSession],
  )
  const unlinkGoogle = useCallback(
    () => withSession((current) => api.unlinkGoogle(current)),
    [withSession],
  )

  const value = useMemo<AccountContextValue>(() => {
    const profile =
      token && profileEntry?.token === token ? profileEntry.profile : null
    const error =
      token && errorEntry?.token === token ? errorEntry.message : null
    const passwordWarning =
      token && warningEntry?.token === token ? warningEntry.warning : null
    const status: AccountStatus =
      token === undefined
        ? 'loading'
        : token === null
          ? 'guest'
          : profile || error
            ? 'signed-in'
            : 'loading'

    const startSession = (session: api.AccountSession) => {
      lastRefreshAt.current = Date.now()
      writeAccountToken(session.token)
      setProfileEntry({ token: session.token, profile: session.profile })
      setErrorEntry(null)
      setWarningEntry(
        session.passwordWarning
          ? { token: session.token, warning: session.passwordWarning }
          : null,
      )
      setSignedOutReason(null)
      return session.profile
    }

    return {
      status,
      token: token ?? null,
      username: profile?.username ?? (token ? accountIdFromToken(token) : null),
      profile,
      error,
      passwordWarning,
      signedOutReason,
      signup: async (input) => startSession(await api.signup(input)),
      login: async (input) => startSession(await api.login(input)),
      logout: async () => {
        const current = readAccountToken()
        clearAccountToken()
        setProfileEntry(null)
        setErrorEntry(null)
        setWarningEntry(null)
        setSignedOutReason(null)
        if (current) await api.logout(current).catch(() => undefined)
      },
      refresh: async () => {
        const current = readAccountToken()
        if (current) await load(current)
      },
      updateDisplayName: async (displayName) => {
        const current = readAccountToken()
        if (!current) {
          throw new api.AccountApiError(
            'UNAUTHORIZED',
            'Sign in to change your name.',
            401,
          )
        }
        try {
          const updated = await api.updateDisplayName(current, displayName)
          if (isCurrentAccountToken(current)) {
            setProfileEntry({ token: current, profile: updated })
          }
          return updated
        } catch (error) {
          signOutIfSessionWasRejected(current, error)
          throw error
        }
      },
      loadSecurity,
      changePassword,
      signOutOtherDevices,
      signInAgain: async (password, turnstileToken) => {
        const previous = readAccountToken()
        const username = previous ? accountIdFromToken(previous) : null
        if (!previous || !username) {
          throw new api.AccountApiError(
            'UNAUTHORIZED',
            'You’ve been signed out. Sign in again.',
            401,
          )
        }
        const session = await api.login({
          username,
          password,
          ...(turnstileToken ? { turnstileToken } : {}),
        })
        startSession(session)
        if (previous !== session.token) {
          await api.logout(previous).catch(() => undefined)
        }
      },
      loginWithPasskey: async () => startSession(await signInWithPasskey()),
      signInAgainWithPasskey: async () => {
        const previous = readAccountToken()
        const username = previous ? accountIdFromToken(previous) : null
        if (!previous || !username) {
          throw new api.AccountApiError(
            'UNAUTHORIZED',
            'You’ve been signed out. Sign in again.',
            401,
          )
        }
        const session = await signInAgainWithPasskeyOf(username)
        startSession(session)
        await api.logout(previous).catch(() => undefined)
      },
      listPasskeys,
      addPasskey,
      renamePasskey,
      removePasskey,
      removeEveryPasskey,
      removePassword,
      continueWithGoogle: async (input) => {
        const result = await api.signInWithGoogle(input)
        if (result.kind === 'needs-username') return result
        return { kind: 'signed-in', profile: startSession(result.session) }
      },
      signInAgainWithGoogle: async (input) => {
        const previous = readAccountToken()
        const username = previous ? accountIdFromToken(previous) : null
        if (!previous || !username) {
          throw new api.AccountApiError(
            'UNAUTHORIZED',
            'You’ve been signed out. Sign in again.',
            401,
          )
        }
        const session = await signInAgainWithGoogleOf(username, input)
        startSession(session)
        await api.logout(previous).catch(() => undefined)
      },
      linkGoogle,
      unlinkGoogle,
    }
  }, [
    token,
    profileEntry,
    errorEntry,
    warningEntry,
    signedOutReason,
    load,
    signOutIfSessionWasRejected,
    loadSecurity,
    changePassword,
    signOutOtherDevices,
    listPasskeys,
    addPasskey,
    renamePasskey,
    removePasskey,
    removeEveryPasskey,
    removePassword,
    linkGoogle,
    unlinkGoogle,
  ])

  return <AccountContext value={value}>{children}</AccountContext>
}

export function useAccount(): AccountContextValue {
  const value = useContext(AccountContext)
  if (!value) {
    throw new Error('useAccount must be used inside <AccountProvider>')
  }
  return value
}
