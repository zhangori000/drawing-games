import { describe, expect, it } from 'vitest'

import { parseThemeChoice, resolveTheme } from './theme-core'

describe('theme choice', () => {
  it('follows the phone until someone picks', () => {
    expect(resolveTheme(parseThemeChoice(null), true)).toBe('dark')
    expect(resolveTheme(parseThemeChoice(null), false)).toBe('light')
  })

  it('keeps a picked theme whatever the phone says', () => {
    expect(resolveTheme(parseThemeChoice('light'), true)).toBe('light')
    expect(resolveTheme(parseThemeChoice('dark'), false)).toBe('dark')
  })

  it('treats anything else in storage as no choice', () => {
    expect(parseThemeChoice('purple')).toBe('system')
  })
})
