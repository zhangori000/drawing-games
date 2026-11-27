import { describe, expect, it } from 'vitest'

import {
  MAX_CUSTOM_DEFINITION_LENGTH,
  MAX_CUSTOM_WORD_ENTRY_LENGTH,
  MAX_CUSTOM_WORD_LENGTH,
  roomSettingsPatchSchema,
} from './commands'

const accepts = (customWords: string[]) =>
  roomSettingsPatchSchema.safeParse({ customWords }).success

describe('custom words with definitions', () => {
  it('accept a word, an optional tag, and a definition', () => {
    expect(
      accepts([
        'heap||A tree where each parent outranks its children.',
        'recursion|hard|Calls itself on a smaller input.',
        'kite',
        'kite|easy',
      ]),
    ).toBe(true)
  })

  it('count the word and the definition against their own limits', () => {
    const longestWord = 'y'.repeat(MAX_CUSTOM_WORD_LENGTH)
    const longestDefinition = 'd'.repeat(MAX_CUSTOM_DEFINITION_LENGTH)
    expect(accepts([`${longestWord}|medium|${longestDefinition}`])).toBe(true)
    expect(accepts([`${longestWord}y||short`])).toBe(false)
    expect(accepts([`kite||${longestDefinition}d`])).toBe(false)
  })

  it('refuse a misspelled tag in front of a definition', () => {
    expect(accepts(['kite|huge|a toy on a string'])).toBe(false)
  })

  it('fit the longest emoji word and definition under the entry cap', () => {
    const entry = `${'\u{1F389}'.repeat(MAX_CUSTOM_WORD_LENGTH)}|medium|${'\u{1F389}'.repeat(MAX_CUSTOM_DEFINITION_LENGTH)}`
    expect(entry.length).toBeLessThanOrEqual(MAX_CUSTOM_WORD_ENTRY_LENGTH)
    expect(accepts([entry])).toBe(true)
  })
})
