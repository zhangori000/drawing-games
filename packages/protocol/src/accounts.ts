import { z } from 'zod'

import {
  codePointCount,
  displayNameSchema,
  MAX_UTF16_UNITS_PER_CODE_POINT,
  stringCappedBeforeAnyPatternRuns,
} from './shared'

export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/
/** For new passwords only: passwords set before the minimum rose to 8 still sign in. */
export const MIN_PASSWORD_LENGTH = 8
export const MAX_PASSWORD_LENGTH = 128
/** Cloudflare's documented maximum Turnstile token length. */
export const MAX_ACCOUNT_TURNSTILE_TOKEN_LENGTH = 2048

const USERNAME_RULE = '3–20 letters, numbers, or underscores'
const MAX_USERNAME_LENGTH = 20
const SPACES_TOLERATED_AROUND_A_USERNAME = 16

export const ACCOUNT_TOKEN_PATTERN = /^[a-z0-9_]{3,20}\.[A-Za-z0-9_-]{32,128}$/

const MAX_ACCOUNT_TOKEN_SECRET_LENGTH = 128
const MAX_ACCOUNT_TOKEN_LENGTH =
  MAX_USERNAME_LENGTH + '.'.length + MAX_ACCOUNT_TOKEN_SECRET_LENGTH

/** A session token as the server hands it out: the username, a dot, a secret. */
export const accountTokenSchema = stringCappedBeforeAnyPatternRuns(
  MAX_ACCOUNT_TOKEN_LENGTH,
).regex(ACCOUNT_TOKEN_PATTERN)

export const usernameSchema = stringCappedBeforeAnyPatternRuns(
  MAX_USERNAME_LENGTH + SPACES_TOLERATED_AROUND_A_USERNAME,
  USERNAME_RULE,
)
  .trim()
  .toLowerCase()
  .regex(USERNAME_PATTERN, USERNAME_RULE)

/** A password being set: at sign-up or when changing it. */
export const passwordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `At least ${MIN_PASSWORD_LENGTH} characters`)
  .max(MAX_PASSWORD_LENGTH)

/** A password being checked: any length the server ever accepted. */
export const currentPasswordSchema = z.string().min(1).max(MAX_PASSWORD_LENGTH)

export const accountDisplayNameSchema = displayNameSchema

/**
 * The token from Cloudflare's "are you a person" check (ADR 0016). The server
 * asks for it at sign-up, and at sign-in after repeated failures.
 */
export const accountTurnstileTokenSchema = z
  .string()
  .min(1)
  .max(MAX_ACCOUNT_TURNSTILE_TOKEN_LENGTH)

export const signupRequestSchema = z.strictObject({
  username: usernameSchema,
  password: passwordSchema,
  displayName: accountDisplayNameSchema.optional(),
  turnstileToken: accountTurnstileTokenSchema.optional(),
})

export const loginRequestSchema = z.strictObject({
  username: usernameSchema,
  password: currentPasswordSchema,
  turnstileToken: accountTurnstileTokenSchema.optional(),
})

export const updateProfileRequestSchema = z.strictObject({
  displayName: accountDisplayNameSchema,
})

/**
 * POST /accounts/me/password. With a password already set, checks the current
 * one, signs out every other session and replaces this session's token with a
 * new one. With `removeOtherWaysIn` it also removes every passkey and the
 * Google link in the same change; the current password is the proof (ADR
 * 0015, decision t). An account with no password (made with Google, or after
 * Remove password) sends only newPassword to add one; that needs a fresh
 * sign-in instead, with Google when Google is the account's master key.
 */
export const changePasswordRequestSchema = z
  .strictObject({
    currentPassword: currentPasswordSchema.optional(),
    newPassword: passwordSchema,
    removeOtherWaysIn: z.boolean().optional(),
  })
  .refine(
    (request) =>
      !(
        request.removeOtherWaysIn === true &&
        request.currentPassword === undefined
      ),
    { message: 'Type your current password too.', path: ['currentPassword'] },
  )

/**
 * Sent with a password sign-in whose password no longer meets the rules for
 * new ones: shorter than MIN_PASSWORD_LENGTH (set before the minimum rose),
 * or found in a data leak. The web app then asks the player to change it.
 */
export const PASSWORD_WARNINGS = ['too-short', 'leaked'] as const
export const passwordWarningSchema = z.enum(PASSWORD_WARNINGS)
export type PasswordWarning = z.infer<typeof passwordWarningSchema>

/**
 * How recent a sign-in must be to change how the account signs in, or to
 * sign out other devices (ADR 0015).
 */
export const FRESH_SIGN_IN_MS = 10 * 60 * 1000

/** The kinds of ways in a session can sign in with. */
export const SIGN_IN_WAYS = ['password', 'passkey', 'google'] as const
export type SignInWay = (typeof SIGN_IN_WAYS)[number]

/**
 * The way in that can remove every other way in (ADR 0015, decision t): the
 * password when the account has one, otherwise its linked Google account,
 * otherwise none (an account with only passkeys).
 */
export type MasterKey = Extract<SignInWay, 'password' | 'google'>

// Answers are read with z.object, not strictObject, so a web app built before
// the server adds a field still understands the rest.
export const accountSignInMethodsSchema = z.object({
  password: z.boolean(),
  passkeys: z.number().int().nonnegative(),
  google: z.boolean(),
})

/**
 * GET /accounts/me/security: how the account signs in, how many sessions are
 * signed in, and whether this one signed in recently enough for changes.
 */
export const accountSecuritySchema = z.object({
  methods: accountSignInMethodsSchema,
  /** Sessions still signed in, this one included. */
  sessionCount: z.number().int().nonnegative(),
  /** True when this session signed in within FRESH_SIGN_IN_MS. */
  freshSignIn: z.boolean(),
  /**
   * True when this session signed in with the account's master key within
   * FRESH_SIGN_IN_MS, which removing a way in and signing out other devices
   * need. Always false for an account with no master key. Read as false from
   * a server that does not send it yet.
   */
  masterKeySignIn: z.boolean().default(false),
})

/**
 * The answer to POST /accounts/me/password: the account's security after the
 * change, and this session's new token when the change replaced it. Changing
 * the password always does; adding a first password does not.
 */
export const changePasswordResponseSchema = accountSecuritySchema.extend({
  token: accountTokenSchema.optional(),
})

/**
 * POST /accounts/me/sign-out-others takes no body and answers with the
 * account's security afterwards. Needs a fresh sign-in (REAUTH_REQUIRED).
 */
export const signOutOthersResponseSchema = accountSecuritySchema

export type SignupRequest = z.infer<typeof signupRequestSchema>
export type LoginRequest = z.infer<typeof loginRequestSchema>
export type UpdateProfileRequest = z.infer<typeof updateProfileRequestSchema>
export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>
export type AccountSignInMethods = z.infer<typeof accountSignInMethodsSchema>

/** The master key of an account with these ways in, or null when it has none (decision t). */
export function masterKeyOf(methods: AccountSignInMethods): MasterKey | null {
  if (methods.password) return 'password'
  return methods.google ? 'google' : null
}
export type AccountSecurityView = z.infer<typeof accountSecuritySchema>
export type ChangePasswordResponse = z.infer<
  typeof changePasswordResponseSchema
>
export type SignOutOthersResponse = z.infer<typeof signOutOthersResponseSchema>

// Passkeys (ADR 0015). Every route lives under /accounts/passkeys.

/** How long a passkey challenge lasts, on the server and in the browser's prompt. */
export const PASSKEY_CHALLENGE_TTL_MS = 5 * 60 * 1000
export const MAX_PASSKEYS_PER_ACCOUNT = 10
export const MAX_PASSKEY_NICKNAME_LENGTH = 40
/** A credential id is at most 1,023 bytes, which is 1,364 base64url characters. */
export const MAX_PASSKEY_CREDENTIAL_ID_LENGTH = 1364

const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/

function base64UrlSchema(maxLength: number) {
  return stringCappedBeforeAnyPatternRuns(maxLength)
    .min(1)
    .regex(BASE64URL_PATTERN)
}

export const passkeyCredentialIdSchema = base64UrlSchema(
  MAX_PASSKEY_CREDENTIAL_ID_LENGTH,
)

/** The account's own short id for one of its passkeys, used in addresses. */
export const passkeyIdSchema = stringCappedBeforeAnyPatternRuns(32).regex(
  /^[A-Za-z0-9_-]{16,32}$/,
)

/** Names one sign-in challenge (POST login/options), never an account. */
export const passkeyChallengeIdSchema = stringCappedBeforeAnyPatternRuns(
  64,
).regex(/^[A-Za-z0-9_-]{16,64}$/)

const SPACES_TOLERATED_AROUND_A_NICKNAME = 16

/** What the owner calls a passkey, such as "iPhone". Only the owner sees it. */
export const passkeyNicknameSchema = stringCappedBeforeAnyPatternRuns(
  MAX_PASSKEY_NICKNAME_LENGTH * MAX_UTF16_UNITS_PER_CODE_POINT +
    SPACES_TOLERATED_AROUND_A_NICKNAME,
)
  .trim()
  .min(1)
  .refine((name) => codePointCount(name) <= MAX_PASSKEY_NICKNAME_LENGTH, {
    message: `Passkey names are at most ${MAX_PASSKEY_NICKNAME_LENGTH} characters.`,
  })

const authenticatorTransportSchema =
  stringCappedBeforeAnyPatternRuns(32).regex(/^[a-z-]{1,32}$/)

const authenticatorAttachmentSchema = z
  .enum(['platform', 'cross-platform'])
  .nullish()

// Browsers send more fields than these, and add new ones over time: z.object
// drops the rest instead of refusing the passkey.

/** What the browser answers to navigator.credentials.create(), as JSON. */
export const passkeyRegistrationCredentialSchema = z.object({
  id: passkeyCredentialIdSchema,
  rawId: passkeyCredentialIdSchema,
  type: z.literal('public-key'),
  response: z.object({
    clientDataJSON: base64UrlSchema(4096),
    attestationObject: base64UrlSchema(12_000),
    transports: z.array(authenticatorTransportSchema).max(8).optional(),
  }),
  authenticatorAttachment: authenticatorAttachmentSchema,
})

/** What the browser answers to navigator.credentials.get(), as JSON. */
export const passkeyAuthenticationCredentialSchema = z.object({
  id: passkeyCredentialIdSchema,
  rawId: passkeyCredentialIdSchema,
  type: z.literal('public-key'),
  response: z.object({
    clientDataJSON: base64UrlSchema(4096),
    authenticatorData: base64UrlSchema(4096),
    signature: base64UrlSchema(2048),
    /** The account's random WebAuthn user id, never its username. */
    userHandle: base64UrlSchema(128).nullish(),
  }),
  authenticatorAttachment: authenticatorAttachmentSchema,
})

/**
 * POST /accounts/passkeys/register/verify (signed in), after register/options
 * gave the browser a challenge. The nickname defaults to "Passkey".
 */
export const passkeyRegistrationRequestSchema = z.strictObject({
  credential: passkeyRegistrationCredentialSchema,
  nickname: passkeyNicknameSchema.optional(),
})

/** POST /accounts/passkeys/login/verify: signs in with no username. */
export const passkeyLoginRequestSchema = z.strictObject({
  challengeId: passkeyChallengeIdSchema,
  credential: passkeyAuthenticationCredentialSchema,
})

/** PATCH /accounts/passkeys/<id>. */
export const renamePasskeyRequestSchema = z.strictObject({
  nickname: passkeyNicknameSchema,
})

/**
 * The options handed to the browser's passkey prompt. Read loosely: the
 * browser library checks the rest.
 */
export const passkeyCreationOptionsSchema = z.looseObject({
  challenge: z.string().min(1),
  rp: z.looseObject({ name: z.string() }),
  user: z.looseObject({
    id: z.string().min(1),
    name: z.string(),
    displayName: z.string(),
  }),
  pubKeyCredParams: z.array(
    z.looseObject({ type: z.string(), alg: z.number() }),
  ),
})

export const passkeyRequestOptionsSchema = z.looseObject({
  challenge: z.string().min(1),
})

/** POST /accounts/passkeys/register/options. Needs a fresh sign-in. */
export const passkeyRegistrationOptionsResponseSchema = z.object({
  options: passkeyCreationOptionsSchema,
})

/** POST /accounts/passkeys/login/options. Takes no body. */
export const passkeyLoginOptionsResponseSchema = z.object({
  challengeId: passkeyChallengeIdSchema,
  options: passkeyRequestOptionsSchema,
})

/** One passkey as its owner sees it on the account page. */
export const passkeyViewSchema = z.object({
  id: z.string().min(1),
  nickname: z.string(),
  createdAtMs: z.number(),
  /** When it last signed in, or null when it never has. */
  lastUsedAtMs: z.number().nullable(),
  /** True when the passkey syncs, for example through iCloud Keychain. */
  backedUp: z.boolean(),
})

/** GET /accounts/passkeys. */
export const passkeyListResponseSchema = z.object({
  passkeys: z.array(passkeyViewSchema),
})

/** The answer to adding, renaming or removing a passkey. */
export const passkeyChangeResponseSchema = z.object({
  passkeys: z.array(passkeyViewSchema),
  security: accountSecuritySchema,
})

/**
 * DELETE /accounts/me/password { currentPassword }. Only the current password,
 * typed in this request, can remove the password (ADR 0015, decision t). The
 * account needs a passkey or Google to sign in with afterwards.
 */
export const removePasswordRequestSchema = z.strictObject({
  currentPassword: currentPasswordSchema,
})

export const removePasswordResponseSchema = accountSecuritySchema

/**
 * DELETE /accounts/passkeys takes no body. Needs a sign-in with the master key
 * within FRESH_SIGN_IN_MS. Removes every passkey, signs out every other
 * session, and answers with this session's new token (decision t).
 */
export const removeEveryPasskeyResponseSchema =
  passkeyChangeResponseSchema.extend({
    token: accountTokenSchema,
  })

export type PasskeyRegistrationCredential = z.infer<
  typeof passkeyRegistrationCredentialSchema
>
export type PasskeyAuthenticationCredential = z.infer<
  typeof passkeyAuthenticationCredentialSchema
>
export type PasskeyRegistrationRequest = z.infer<
  typeof passkeyRegistrationRequestSchema
>
export type PasskeyLoginRequest = z.infer<typeof passkeyLoginRequestSchema>
export type RenamePasskeyRequest = z.infer<typeof renamePasskeyRequestSchema>
export type PasskeyRegistrationOptionsResponse = z.infer<
  typeof passkeyRegistrationOptionsResponseSchema
>
export type PasskeyLoginOptionsResponse = z.infer<
  typeof passkeyLoginOptionsResponseSchema
>
export type PasskeyView = z.infer<typeof passkeyViewSchema>
export type PasskeyListResponse = z.infer<typeof passkeyListResponseSchema>
export type PasskeyChangeResponse = z.infer<typeof passkeyChangeResponseSchema>
export type RemovePasswordRequest = z.infer<typeof removePasswordRequestSchema>
export type RemoveEveryPasskeyResponse = z.infer<
  typeof removeEveryPasskeyResponseSchema
>

// Sign in with Google (ADR 0015). Off while GOOGLE_CLIENT_ID is empty: the
// routes answer 404.

/** Google's ID tokens run to about 1,500 characters; this leaves room. */
export const MAX_GOOGLE_CREDENTIAL_LENGTH = 4096
export const MIN_GOOGLE_NONCE_LENGTH = 22
export const MAX_GOOGLE_NONCE_LENGTH = 128

/** The ID token (a signed JWT) Google's button hands the page. */
export const googleCredentialSchema = stringCappedBeforeAnyPatternRuns(
  MAX_GOOGLE_CREDENTIAL_LENGTH,
).regex(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/)

/**
 * The random nonce this browser made before showing Google's button. The
 * browser gives Google only its SHA-256 (base64url), which Google puts in the
 * token; the server hashes this one and compares. Someone who copies the
 * token alone cannot send the nonce that matches it.
 */
export const googleNonceSchema = stringCappedBeforeAnyPatternRuns(
  MAX_GOOGLE_NONCE_LENGTH,
).regex(
  new RegExp(
    `^[A-Za-z0-9_-]{${MIN_GOOGLE_NONCE_LENGTH},${MAX_GOOGLE_NONCE_LENGTH}}$`,
  ),
)

/**
 * POST /accounts/google. Without `username` or `link` it signs in, or answers
 * `{ needsUsername: true }` for a Google account no account knows yet; with
 * `username` it makes an account with Google as its only way in, and like
 * any sign-up needs the quick human check's `turnstileToken` (ADR 0016); with
 * `link: true` and a fresh sign-in it adds Google to the signed-in account.
 */
export const googleSignInRequestSchema = z
  .strictObject({
    credential: googleCredentialSchema,
    nonce: googleNonceSchema,
    username: usernameSchema.optional(),
    link: z.boolean().optional(),
    turnstileToken: accountTurnstileTokenSchema.optional(),
  })
  .refine((request) => !(request.link === true && request.username), {
    message: 'Either pick a username or link to this account, not both.',
    path: ['username'],
  })

/** The answer for a Google account no account knows yet. Nothing was made. */
export const googleNeedsUsernameResponseSchema = z.object({
  needsUsername: z.literal(true),
})

/** The answer to `link: true`: the account's security with Google added. */
export const googleLinkResponseSchema = z.object({
  security: accountSecuritySchema,
})

/**
 * DELETE /accounts/me/google takes no body. Needs a fresh sign-in, and
 * another way to sign in afterwards.
 */
export const unlinkGoogleResponseSchema = accountSecuritySchema

export type GoogleSignInRequest = z.infer<typeof googleSignInRequestSchema>
export type GoogleNeedsUsernameResponse = z.infer<
  typeof googleNeedsUsernameResponseSchema
>
export type GoogleLinkResponse = z.infer<typeof googleLinkResponseSchema>

export function accountIdFromToken(token: string): string | null {
  if (token.length > MAX_ACCOUNT_TOKEN_LENGTH) return null
  if (!ACCOUNT_TOKEN_PATTERN.test(token)) return null
  const dot = token.indexOf('.')
  return token.slice(0, dot)
}

export const ACCOUNT_ERROR_CODES = [
  'INVALID_INPUT',
  'USERNAME_TAKEN',
  'INVALID_CREDENTIALS',
  'RATE_LIMITED',
  'UNAUTHORIZED',
  'NOT_FOUND',
  'INTERNAL',
  /** Finish Cloudflare's "are you a person" check and send its token. */
  'TURNSTILE_REQUIRED',
  /** This change needs a sign-in within the last 10 minutes: sign in again. */
  'REAUTH_REQUIRED',
  /** The new password is in a known data leak. */
  'PASSWORD_LEAKED',
  /** The current password given with a change is wrong; the session stays. */
  'WRONG_PASSWORD',
  /** A passkey prompt's answer did not check out, or its challenge ran out. */
  'PASSKEY_FAILED',
  /** That passkey is already linked to a different account. */
  'PASSKEY_IN_USE',
  /** Removing this would leave the account with no way to sign in. */
  'LAST_SIGN_IN_METHOD',
  /** Google's sign-in did not check out: a bad, expired or replayed token. */
  'GOOGLE_FAILED',
  /** That Google account is already linked to a different account. */
  'GOOGLE_IN_USE',
  /**
   * This change needs a sign-in with the account's master key (its password,
   * or Google when it has no password) within the last 10 minutes, not just
   * any recent sign-in (ADR 0015, decision t).
   */
  'MASTER_KEY_REQUIRED',
] as const

export type AccountErrorCode = (typeof ACCOUNT_ERROR_CODES)[number]

export interface AccountErrorBody {
  readonly error: string
  readonly code: AccountErrorCode
}

export function isAccountErrorCode(value: unknown): value is AccountErrorCode {
  return ACCOUNT_ERROR_CODES.some((code) => code === value)
}
