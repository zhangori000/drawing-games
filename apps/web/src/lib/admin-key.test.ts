import { beforeEach, describe, expect, test } from 'vitest'

import { MIN_ADMIN_KEY_LENGTH } from '@drawing-games/protocol'

import {
  ADMIN_KEY_LIFETIME_MS,
  ADMIN_KEY_TOO_SHORT_TEXT,
  NEW_ADMIN_KEY_STEPS,
  adminHeaders,
  forgetAdminKey,
  isAdminKeyTooShort,
  readAdminKey,
  saveAdminKey,
  savedAdminKeyProblem,
} from './admin-key'
import {
  installMemoryStorage,
  type MemoryStorage,
} from './testing/memory-storage'

const STORAGE_KEY = 'dd.adminKey.v1'
const SAVED_AT = 1_800_000_000_000
const DAY_MS = 24 * 60 * 60 * 1000

let local: MemoryStorage

beforeEach(() => {
  local = installMemoryStorage().local
})

describe('saving the key', () => {
  test('stores the trimmed key with the time it was saved', () => {
    saveAdminKey('  secret-key  ', SAVED_AT)
    expect(JSON.parse(local.getItem(STORAGE_KEY) ?? 'null')).toEqual({
      key: 'secret-key',
      savedAtMs: SAVED_AT,
    })
    expect(readAdminKey(SAVED_AT)).toBe('secret-key')
  })

  test('an empty key forgets the saved one', () => {
    saveAdminKey('secret-key', SAVED_AT)
    saveAdminKey('   ', SAVED_AT)
    expect(local.getItem(STORAGE_KEY)).toBeNull()
    expect(readAdminKey(SAVED_AT)).toBeNull()
  })
})

describe('30 days', () => {
  test('the key still works a moment before 30 days are up', () => {
    saveAdminKey('secret-key', SAVED_AT)
    expect(readAdminKey(SAVED_AT + ADMIN_KEY_LIFETIME_MS - 1)).toBe(
      'secret-key',
    )
  })

  test('after 30 days the key is gone and removed from storage', () => {
    saveAdminKey('secret-key', SAVED_AT)
    expect(ADMIN_KEY_LIFETIME_MS).toBe(30 * DAY_MS)
    expect(readAdminKey(SAVED_AT + ADMIN_KEY_LIFETIME_MS)).toBeNull()
    expect(local.getItem(STORAGE_KEY)).toBeNull()
  })

  test('a clock a few seconds behind keeps the key; one far behind does not', () => {
    saveAdminKey('secret-key', SAVED_AT)
    expect(readAdminKey(SAVED_AT - 30_000)).toBe('secret-key')
    expect(readAdminKey(SAVED_AT - DAY_MS)).toBeNull()
  })
})

describe('the old plain-string format', () => {
  test('is read once and rewritten with a fresh 30 days', () => {
    local.setItem(STORAGE_KEY, ' old-key ')
    expect(readAdminKey(SAVED_AT)).toBe('old-key')
    expect(JSON.parse(local.getItem(STORAGE_KEY) ?? 'null')).toEqual({
      key: 'old-key',
      savedAtMs: SAVED_AT,
    })
    expect(readAdminKey(SAVED_AT + ADMIN_KEY_LIFETIME_MS)).toBeNull()
  })

  test('an old key made only of digits is still a key, not JSON', () => {
    local.setItem(STORAGE_KEY, '123456')
    expect(readAdminKey(SAVED_AT)).toBe('123456')
  })
})

test('a damaged saved value is removed', () => {
  local.setItem(STORAGE_KEY, JSON.stringify({ key: '', savedAtMs: SAVED_AT }))
  expect(readAdminKey(SAVED_AT)).toBeNull()
  expect(local.getItem(STORAGE_KEY)).toBeNull()

  local.setItem(STORAGE_KEY, JSON.stringify({ key: 'k', savedAtMs: 'soon' }))
  expect(readAdminKey(SAVED_AT)).toBeNull()
  expect(local.getItem(STORAGE_KEY)).toBeNull()
})

const LONG_KEY = 'k'.repeat(MIN_ADMIN_KEY_LENGTH)

test('forgetting the key removes it and stops sending it', () => {
  saveAdminKey(LONG_KEY)
  expect(adminHeaders()).toEqual({ Authorization: `Bearer ${LONG_KEY}` })
  forgetAdminKey()
  expect(local.getItem(STORAGE_KEY)).toBeNull()
  expect(adminHeaders()).toEqual({})
})

describe('a key shorter than the server accepts', () => {
  test('is too short below 32 characters, spaces around it aside', () => {
    expect(MIN_ADMIN_KEY_LENGTH).toBe(32)
    expect(isAdminKeyTooShort('k'.repeat(31))).toBe(true)
    expect(isAdminKeyTooShort(` ${'k'.repeat(31)} `)).toBe(true)
    expect(isAdminKeyTooShort(LONG_KEY)).toBe(false)
    // An empty field is not a short key: there is nothing to explain.
    expect(isAdminKeyTooShort('   ')).toBe(false)
  })

  test('is never sent, and the page can say why it did not open', () => {
    // Saved now, because adminHeaders reads the key with the real clock.
    saveAdminKey('an-eighteen-chars!')
    expect(adminHeaders()).toEqual({})
    expect(savedAdminKeyProblem()).toBe('too-short')
    saveAdminKey(LONG_KEY)
    expect(savedAdminKeyProblem()).toBe('wrong')
    forgetAdminKey()
    expect(savedAdminKeyProblem()).toBeNull()
  })

  test('is explained in plain words with the two commands that make and set a new one', () => {
    expect(ADMIN_KEY_TOO_SHORT_TEXT).toMatch(/^That key is too short\./)
    expect(ADMIN_KEY_TOO_SHORT_TEXT).toContain('32 or more characters')
    expect(NEW_ADMIN_KEY_STEPS.map((step) => step.command)).toEqual([
      'openssl rand -base64 32',
      'pnpm --filter @drawing-games/realtime exec wrangler secret put ADMIN_KEY',
    ])
  })
})
