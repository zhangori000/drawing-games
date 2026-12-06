import { describe, expect, test } from 'vitest'

import {
  HUMAN_CHECK_FAILED_TEXT,
  HUMAN_CHECK_WAITING,
  holdForHumanCheck,
  humanCheckGate,
  humanCheckMessage,
  humanCheckToken,
} from './human-check'
import { signedInDevicesText } from './security-text'

const OFF = { required: false, token: null, failed: false }
const RUNNING = { required: true, token: null, failed: false }
const PASSED = { required: true, token: 'tok', failed: false }
const BROKEN = { required: true, token: null, failed: true }

describe('the quick human check on account forms', () => {
  test('sends right away when the site has no check or the form does not need one', () => {
    expect(humanCheckGate(OFF, true)).toBe('ready')
    expect(humanCheckGate(RUNNING, false)).toBe('ready')
    expect(humanCheckGate(BROKEN, false)).toBe('ready')
    expect(humanCheckToken(OFF, true)).toEqual({})
    expect(humanCheckToken(PASSED, false)).toEqual({})
  })

  test('sends the token once the check has passed', () => {
    expect(humanCheckGate(PASSED, true)).toBe('ready')
    expect(humanCheckToken(PASSED, true)).toEqual({ turnstileToken: 'tok' })
    expect(humanCheckMessage('ready')).toBeNull()
  })

  test('waits while the check runs', () => {
    expect(humanCheckGate(RUNNING, true)).toBe('waiting')
    expect(humanCheckMessage('waiting')).toBe(HUMAN_CHECK_WAITING)
  })

  test('loads a check that failed again on the next tap, and leaves the one message to the check itself', () => {
    expect(humanCheckGate(BROKEN, true)).toBe('unavailable')
    expect(humanCheckMessage('unavailable')).toBeNull()
    expect(HUMAN_CHECK_FAILED_TEXT).toBe(
      'The quick human check didn’t load. Check your connection, then tap the button again.',
    )
    expect(HUMAN_CHECK_FAILED_TEXT).not.toMatch(/reload|minute/i)

    let retries = 0
    const retry = () => {
      retries += 1
    }
    expect(holdForHumanCheck({ ...BROKEN, retry }, true)).toBeNull()
    expect(retries).toBe(1)
    expect(holdForHumanCheck({ ...RUNNING, retry }, true)).toBe(
      HUMAN_CHECK_WAITING,
    )
    expect(holdForHumanCheck({ ...PASSED, retry }, true)).toBeUndefined()
    expect(holdForHumanCheck({ ...BROKEN, retry }, false)).toBeUndefined()
    expect(retries).toBe(1)
  })
})

test('says where the account is signed in', () => {
  expect(signedInDevicesText(1)).toBe('Signed in on this device only.')
  expect(signedInDevicesText(0)).toBe('Signed in on this device only.')
  expect(signedInDevicesText(3)).toBe(
    'Signed in on 3 devices, this one included.',
  )
})
