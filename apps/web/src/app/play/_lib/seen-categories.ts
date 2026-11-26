import { readJson, writeJson } from '@/lib/browser-storage'

export const SEEN_CATEGORIES_KEY = 'dd.seenPackCategories.v1'

const listeners = new Set<() => void>()

export function seenCategoryIds(): ReadonlySet<string> {
  const stored = readJson('local', SEEN_CATEGORIES_KEY)
  if (!Array.isArray(stored)) return new Set()
  return new Set(stored.filter((id): id is string => typeof id === 'string'))
}

export function markCategorySeen(categoryId: string): void {
  const seen = seenCategoryIds()
  if (seen.has(categoryId)) return
  writeJson('local', SEEN_CATEGORIES_KEY, [...seen, categoryId])
  for (const listener of listeners) listener()
}

export function hasSeenCategory(categoryId: string): boolean {
  return seenCategoryIds().has(categoryId)
}

export function subscribeToSeenCategories(onChange: () => void): () => void {
  listeners.add(onChange)
  window.addEventListener('storage', onChange)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener('storage', onChange)
  }
}
