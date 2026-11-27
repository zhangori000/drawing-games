import { describe, expect, it } from 'vitest'

import {
  MAX_SAVED_COLORS,
  parseSavedColors,
  withSavedColor,
} from './saved-colors'

describe('saved colors', () => {
  it('puts a new color first, keeps no duplicates and skips built-in swatches', () => {
    const once = withSavedColor([], '#12AB34')
    expect(once).toEqual(['#12ab34'])
    expect(withSavedColor(once, '#abcdef')).toEqual(['#abcdef', '#12ab34'])
    expect(withSavedColor(['#abcdef', '#12ab34'], '#12ab34')).toEqual([
      '#12ab34',
      '#abcdef',
    ])
    expect(withSavedColor(once, '#181713')).toBe(once)
    expect(withSavedColor(once, 'red')).toBe(once)
  })

  it(`keeps at most ${MAX_SAVED_COLORS}, newest first`, () => {
    let colors: readonly string[] = []
    for (let index = 0; index < MAX_SAVED_COLORS + 3; index += 1) {
      colors = withSavedColor(colors, `#0000${String(index).padStart(2, '0')}`)
    }
    expect(colors).toHaveLength(MAX_SAVED_COLORS)
    expect(colors[0]).toBe('#000010')
  })

  it('reads only valid hex colors back from storage', () => {
    expect(parseSavedColors(null)).toEqual([])
    expect(parseSavedColors('not json')).toEqual([])
    expect(parseSavedColors('["#ABCDEF", 3, "blue", "#abcdef"]')).toEqual([
      '#abcdef',
    ])
  })
})
