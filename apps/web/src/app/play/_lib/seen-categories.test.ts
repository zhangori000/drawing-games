import { expect, test } from 'vitest'

import { installMemoryStorage } from '@/lib/testing/memory-storage'

import {
  SEEN_CATEGORIES_KEY,
  hasSeenCategory,
  markCategorySeen,
  seenCategoryIds,
} from './seen-categories'

test('a new category stays unseen until it is marked, then stays seen', () => {
  installMemoryStorage()
  expect(hasSeenCategory('study')).toBe(false)

  markCategorySeen('study')
  markCategorySeen('study')

  expect(hasSeenCategory('study')).toBe(true)
  expect(hasSeenCategory('brands')).toBe(false)
  expect([...seenCategoryIds()]).toEqual(['study'])
})

test('a damaged record counts as nothing seen and is repaired on the next mark', () => {
  const { local } = installMemoryStorage()
  local.setItem(SEEN_CATEGORIES_KEY, '{"study": true}')
  expect(hasSeenCategory('study')).toBe(false)

  markCategorySeen('brands')

  expect(JSON.parse(local.getItem(SEEN_CATEGORIES_KEY) ?? '')).toEqual([
    'brands',
  ])
})

test('storage that cannot save never throws', () => {
  const { local } = installMemoryStorage()
  local.setItem = () => {
    throw new Error('QuotaExceededError')
  }
  expect(() => markCategorySeen('study')).not.toThrow()
})
