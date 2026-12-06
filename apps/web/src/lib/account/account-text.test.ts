import { describe, expect, it } from 'vitest'

import {
  GOOGLE_NEW_ACCOUNT_TEXT,
  SECURITY_SECTION_HREF,
  SECURITY_SECTION_ID,
  SIGN_IN_ENDED_TEXT,
  accountFormStartMode,
  accountIntroText,
  humanCheckAskedText,
  passwordWarningShortText,
  passwordWarningText,
} from './account-text'
import {
  PASSKEYS_CANT_BE_ADDED_HERE,
  REMOVED_PASSKEY_STAYS_ON_DEVICE,
} from './passkey-text'

describe('the account form', () => {
  it('opens on Log in, with a plain line, after the server ended the sign-in', () => {
    expect(accountFormStartMode('signup', 'ended')).toBe('login')
    expect(accountFormStartMode('signup', null)).toBe('signup')
    expect(accountFormStartMode('login', null)).toBe('login')
    expect(SIGN_IN_ENDED_TEXT).toBe('Your sign-in ended. Log in again.')
  })

  it('names Google in the intro only where this site shows its button', () => {
    expect(accountIntroText(true)).toContain('or Google')
    expect(accountIntroText(false)).not.toContain('Google')
    for (const googleOn of [true, false]) {
      expect(accountIntroText(googleOn)).toMatch(/^No email needed\./)
    }
  })

  it('asks for one more tap when the server wants the human check, which usually shows nothing', () => {
    expect(humanCheckAskedText('Log in')).toBe(
      'One more step: checking you’re a person. Tap Log in again.',
    )
    expect(humanCheckAskedText('Log in')).not.toMatch(/finish/i)
  })

  it('says the Google username step makes a new account, and how to link Google instead', () => {
    expect(GOOGLE_NEW_ACCOUNT_TEXT).toMatch(/^This makes a new account\./)
    expect(GOOGLE_NEW_ACCOUNT_TEXT).toContain('link Google')
  })
})

describe('the Security block', () => {
  it('asks for a new password after a sign-in with a short or leaked one', () => {
    expect(passwordWarningText('too-short')).toContain('shorter than 8')
    expect(passwordWarningText('leaked')).toContain('data leak')
  })

  it('says the same warning in one short line on /me, linking to the Security block', () => {
    expect(passwordWarningShortText('too-short')).toBe(
      'Your password is short and easy to guess. Change it',
    )
    expect(passwordWarningShortText('leaked')).toBe(
      'Your password showed up in a data leak. Change it',
    )
    expect(SECURITY_SECTION_HREF).toBe(`/account#${SECURITY_SECTION_ID}`)
  })

  it('explains a missing Add a passkey button, and that a removed passkey stays on the device', () => {
    expect(PASSKEYS_CANT_BE_ADDED_HERE).toContain('can’t add passkeys')
    expect(REMOVED_PASSKEY_STAYS_ON_DEVICE).toContain('passwords app')
  })
})
