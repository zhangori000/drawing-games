import { describe, expect, it } from 'vitest'

import {
  BOT_TEXT_BOUNDS,
  type BotPuzzle,
  type BotStroke,
  renderLetterPuzzle,
} from './bot-font'

const LETTERS_AND_DIGITS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789']

function strokesOf(puzzle: BotPuzzle): BotStroke[] {
  return [
    ...puzzle.marks,
    ...puzzle.slots.flatMap((slot) => [slot.blank, ...slot.glyph]),
  ]
}

function expectWellFormed(strokes: readonly BotStroke[]) {
  for (const stroke of strokes) {
    expect(stroke.length).toBeGreaterThanOrEqual(2)
    for (const { x, y } of stroke) {
      expect(x).toBeGreaterThanOrEqual(BOT_TEXT_BOUNDS.left)
      expect(x).toBeLessThanOrEqual(BOT_TEXT_BOUNDS.right)
      expect(y).toBeGreaterThanOrEqual(BOT_TEXT_BOUNDS.top)
      expect(y).toBeLessThanOrEqual(BOT_TEXT_BOUNDS.bottom)
      expect(Math.round(x * 10_000) / 10_000).toBe(x)
      expect(Math.round(y * 10_000) / 10_000).toBe(y)
    }
  }
}

describe('the bot font in a letter puzzle', () => {
  it.each(LETTERS_AND_DIGITS)('draws %s with at least one stroke', (char) => {
    const puzzle = renderLetterPuzzle(char)
    expect(puzzle.slots.map((slot) => slot.char)).toEqual([char])
    expect(puzzle.slots[0]!.glyph.length).toBeGreaterThanOrEqual(1)
    expectWellFormed(strokesOf(puzzle))
  })

  it('folds case and accents and skips characters it cannot draw', () => {
    expect(renderLetterPuzzle('cat')).toEqual(renderLetterPuzzle('CAT'))
    expect(renderLetterPuzzle('crème brûlée')).toEqual(
      renderLetterPuzzle('CREME BRULEE'),
    )
    expect(renderLetterPuzzle('cat!?')).toEqual(renderLetterPuzzle('cat'))
    expect(renderLetterPuzzle('🐱 cat')).toEqual(renderLetterPuzzle('cat'))
    expect(renderLetterPuzzle('dragon’s')).toEqual(
      renderLetterPuzzle("dragon's"),
    )
  })

  it.each(['', '   ', '!!!', '🐱🐶'])('draws nothing for %j', (text) => {
    expect(renderLetterPuzzle(text)).toEqual({ slots: [], marks: [] })
  })

  it('keeps every point inside the writing box, however long the text', () => {
    const samples = [
      'A',
      'cat',
      'W',
      "jack-o'-lantern",
      'raining cats and dogs',
      'supercalifragilisticexpialidocious',
      'a b c d e f g h i j k l m n o p q r s t u v w x y z',
      'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
    ]
    for (const text of samples) {
      const strokes = strokesOf(renderLetterPuzzle(text))
      expect(strokes.length).toBeGreaterThan(0)
      expectWellFormed(strokes)
    }
  })
})
