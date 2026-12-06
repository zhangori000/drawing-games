import { expect, test } from 'vitest'

import { REMOVED_PASSKEYS_STAY_ON_DEVICES } from './passkey-text'
import {
  SECURITY_LOAD_FAILED_TEXT,
  masterKeySignInReason,
  masterKeyText,
  passwordChangedNotice,
  passwordFormLead,
  securityStatusText,
  signInAgainReason,
  waysInLeftText,
  withOtherDevicesSignedOut,
  withOtherDevicesWarning,
  wrongPasswordAgainText,
} from './security-text'

test('stops saying it is checking once the devices failed to load', () => {
  expect(securityStatusText(null, false)).toBe('Checking your devices…')
  expect(securityStatusText(null, true)).toBeNull()
  expect(securityStatusText(2, true)).toBe(
    'Signed in on 2 devices, this one included.',
  )
  expect(SECURITY_LOAD_FAILED_TEXT).toBe('Your devices didn’t load.')
})

test('warns that removing a way in signs out the other devices, only when there are some', () => {
  expect(withOtherDevicesWarning('Remove “Mac”?', 3)).toBe(
    'Remove “Mac”? Your other devices will be signed out.',
  )
  expect(withOtherDevicesWarning('Remove “Mac”?', 1)).toBe('Remove “Mac”?')
  expect(withOtherDevicesWarning('Remove “Mac”?', undefined)).toBe(
    'Remove “Mac”?',
  )
  expect(withOtherDevicesSignedOut('“Mac” is removed.', 2)).toBe(
    '“Mac” is removed. Your other devices are signed out.',
  )
  expect(withOtherDevicesSignedOut('“Mac” is removed.', 1)).toBe(
    '“Mac” is removed.',
  )
})

test('after other devices are signed out, names the ways in that still work so the owner can remove one they never added', () => {
  expect(waysInLeftText({ password: true, passkeys: 2, google: true })).toBe(
    'These can still sign in: your password, 2 passkeys and Google. If you didn’t add one, remove it below.',
  )
  // A password someone else added to a Google account shows up too.
  expect(waysInLeftText({ password: true, passkeys: 0, google: true })).toBe(
    'These can still sign in: your password and Google. If you didn’t add one, remove it below.',
  )
  expect(waysInLeftText({ password: false, passkeys: 1, google: false })).toBe(
    'These can still sign in: 1 passkey. If you didn’t add one, remove it below.',
  )
  // Only the password, which the owner just typed or changed: nothing to check.
  expect(waysInLeftText({ password: true, passkeys: 0, google: false })).toBe(
    null,
  )
})

test('says under Security which way in can remove the others, and nudges an account with only passkeys to add a password', () => {
  expect(masterKeyText({ password: true, passkeys: 1, google: true })).toBe(
    'Your password can remove every other way in. Nothing else can remove your password.',
  )
  expect(masterKeyText({ password: false, passkeys: 1, google: true })).toBe(
    'Google can remove every other way in. Nothing else can remove Google.',
  )
  expect(masterKeyText({ password: false, passkeys: 2, google: false })).toBe(
    'Add a password: it can remove every other way in, if someone else ever adds one.',
  )
})

test('asks to sign in again with the master key in the server’s own words', () => {
  expect(masterKeySignInReason('password')).toBe(
    'To do this, sign in again with your password.',
  )
  expect(masterKeySignInReason('google')).toBe(
    'To do this, sign in again with Google.',
  )
  const reason = 'For your safety, sign in again to remove a passkey.'
  const googleMaster = { password: false, passkeys: 1, google: true }
  expect(signInAgainReason(googleMaster, 'master-key', reason)).toBe(
    'To do this, sign in again with Google.',
  )
  expect(signInAgainReason(googleMaster, 'fresh', reason)).toBe(reason)
  expect(
    signInAgainReason(
      { password: false, passkeys: 2, google: false },
      'master-key',
      reason,
    ),
  ).toBe(reason)
  expect(signInAgainReason(undefined, 'master-key', reason)).toBe(reason)
})

test('after the box removed every passkey, says the devices may still offer them, as removing them one by one does (X7)', () => {
  const withPasskeys = { password: true, passkeys: 2, google: true }
  expect(passwordChangedNotice(true, withPasskeys, 3)).toBe(
    `Password changed, and every other way in is removed. Your other devices are signed out. ${REMOVED_PASSKEYS_STAY_ON_DEVICES}`,
  )
  // Only a Google link went: no passkey for a device to offer.
  expect(
    passwordChangedNotice(
      true,
      { password: true, passkeys: 0, google: true },
      1,
    ),
  ).toBe('Password changed, and every other way in is removed.')
  // Unticked, the passkeys stay.
  expect(passwordChangedNotice(false, withPasskeys, 1)).toBe(
    'Password changed.',
  )
  expect(passwordChangedNotice(false, undefined, 2)).toBe(
    'Password changed. Your other devices are signed out.',
  )
})

test('after a wrong password, says there is no reset only where the password is the one way offered (X1)', () => {
  expect(wrongPasswordAgainText(true)).toBe(
    'That password isn’t right. There’s no reset, so this needs your password.',
  )
  expect(wrongPasswordAgainText(false)).toBe('That password isn’t right.')
})

test('the Add a password form says the new password becomes the one that removes the other ways in (MK-UX-2)', () => {
  expect(passwordFormLead(true)).toBe(
    'Add a password to log in with your username too. It will be the only thing that can remove your other ways in.',
  )
  expect(passwordFormLead(false)).toBe(
    'Changing your password also signs out your other devices.',
  )
})
