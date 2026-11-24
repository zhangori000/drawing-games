import { expect, test } from 'vitest'

import { installMemoryStorage } from '@/lib/testing/memory-storage'

import {
  COMPACT_KEYBOARD_KEY,
  compactKeyboardChoice,
  rememberCompactKeyboardChoice,
} from './keyboard-preference'

test('a keyboard choice holds for this tab even when storage cannot save it', () => {
  const { local } = installMemoryStorage()
  local.setItem(COMPACT_KEYBOARD_KEY, '1')
  local.setItem = () => {
    throw new Error('QuotaExceededError')
  }

  rememberCompactKeyboardChoice(false)

  expect(compactKeyboardChoice()).toBe(false)
})
