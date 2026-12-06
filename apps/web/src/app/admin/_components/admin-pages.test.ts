import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { expect, test } from 'vitest'

import { ADMIN_PAGES } from './admin-pages'

test('the link row reaches every developer page that shares the key, and each one exists', () => {
  expect(ADMIN_PAGES.map((page) => page.href)).toEqual([
    '/admin/community',
    '/admin/ideas',
    '/admin/load',
  ])
  for (const page of ADMIN_PAGES) {
    const file = new URL(
      `../${page.href.replace('/admin/', '')}/page.tsx`,
      import.meta.url,
    )
    expect(existsSync(fileURLToPath(file))).toBe(true)
  }
})
