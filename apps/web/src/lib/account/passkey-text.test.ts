import { describe, expect, it } from 'vitest'

import {
  guessPasskeyNickname,
  NO_PASSKEYS_IN_THIS_BROWSER,
  PASSKEY_EXPLAINER,
  PASSKEY_PROMPT_MESSAGES,
  passkeyAddedText,
  passkeyLastUsedText,
  passkeyPromptProblem,
  passkeyRowDetail,
} from './passkey-text'

const NOON = new Date(2026, 11, 5, 12, 0, 0).getTime()
const HOUR_MS = 60 * 60 * 1000

describe('passkey last-used text', () => {
  it('says when a passkey last signed in, in days', () => {
    expect(passkeyLastUsedText(null, NOON)).toBe('Not used to sign in yet')
    expect(passkeyLastUsedText(NOON - HOUR_MS, NOON)).toBe('Last used today')
    expect(passkeyLastUsedText(NOON - 13 * HOUR_MS, NOON)).toBe(
      'Last used yesterday',
    )
    expect(passkeyLastUsedText(NOON - 3 * 24 * HOUR_MS, NOON)).toBe(
      'Last used 3 days ago',
    )
  })

  it('gives a date once it is a month old', () => {
    const text = passkeyLastUsedText(
      new Date(2026, 9, 1, 12).getTime(),
      NOON,
      'en-GB',
    )
    expect(text).toBe('Last used on 1 Oct 2026')
  })
})

describe('passkey row detail (third review, R2-X2)', () => {
  it('says when a passkey was added, so two with the same name differ', () => {
    expect(
      passkeyRowDetail(
        { createdAtMs: NOON - HOUR_MS, lastUsedAtMs: null },
        NOON,
      ),
    ).toBe('Added today · Not used to sign in yet')
    expect(
      passkeyRowDetail(
        { createdAtMs: NOON - 13 * HOUR_MS, lastUsedAtMs: NOON - HOUR_MS },
        NOON,
      ),
    ).toBe('Added yesterday · Last used today')
  })

  it('gives the day it was added, with the year only when it differs', () => {
    expect(
      passkeyAddedText(new Date(2026, 10, 3, 9).getTime(), NOON, 'en-GB'),
    ).toBe('Added 3 Nov')
    expect(
      passkeyAddedText(new Date(2025, 10, 3, 9).getTime(), NOON, 'en-GB'),
    ).toBe('Added 3 Nov 2025')
  })
})

describe('a browser without passkeys', () => {
  it('tells a player who logs in with a passkey where to go instead', () => {
    expect(NO_PASSKEYS_IN_THIS_BROWSER).toBe(
      'This browser can’t use passkeys. To log in with one, open this page in your usual browser, like Safari or Chrome.',
    )
  })
})

describe('passkey nickname guesses', () => {
  it('names the device from the browser’s description of itself', () => {
    const cases: readonly [string, string][] = [
      [
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15',
        'iPhone',
      ],
      ['Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)', 'iPad'],
      ['Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/131', 'Android phone'],
      ['Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) Chrome/131', 'Chromebook'],
      ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605', 'Mac'],
      ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131', 'Windows PC'],
      ['Mozilla/5.0 (X11; Linux x86_64) Firefox/133', 'Linux computer'],
      ['', 'Passkey'],
    ]
    for (const [userAgent, nickname] of cases) {
      expect(guessPasskeyNickname(userAgent)).toBe(nickname)
    }
  })
})

describe('passkey prompt problems', () => {
  function named(name: string, code?: string): Error {
    const error = new Error('prompt failed')
    error.name = name
    return code === undefined ? error : Object.assign(error, { code })
  }

  it('treats a closed, timed-out or refused prompt as cancelled', () => {
    expect(passkeyPromptProblem(named('NotAllowedError'))).toBe('cancelled')
    expect(passkeyPromptProblem(named('AbortError'))).toBe('cancelled')
    expect(passkeyPromptProblem(named('Error', 'ERROR_CEREMONY_ABORTED'))).toBe(
      'cancelled',
    )
  })

  it('knows a device that already holds a passkey for the account', () => {
    expect(passkeyPromptProblem(named('InvalidStateError'))).toBe(
      'already-added',
    )
    expect(
      passkeyPromptProblem(
        named('Error', 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED'),
      ),
    ).toBe('already-added')
  })

  it('calls anything else a failure, with plain words for each', () => {
    expect(passkeyPromptProblem(named('SecurityError'))).toBe('failed')
    expect(passkeyPromptProblem('not an error')).toBe('failed')
    expect(Object.values(PASSKEY_PROMPT_MESSAGES)).toHaveLength(3)
    expect(PASSKEY_EXPLAINER).toBe(
      'Sign in with Face ID, Touch ID or your phone’s screen lock. Nothing to remember, nothing anyone can steal from us.',
    )
  })
})
