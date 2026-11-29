import { describe, expect, test } from 'vitest'

import {
  clampIndex,
  indexAfterKey,
  indexFromScroll,
  slideLabel,
} from './carousel-math'

describe('clampIndex', () => {
  test.each([
    [-1, 5, 0],
    [0, 5, 0],
    [3, 5, 3],
    [5, 5, 4],
    [99, 5, 4],
    [1.6, 5, 2],
    [Number.NaN, 5, 0],
    [2, 0, 0],
  ])('clampIndex(%d, %d) is %d', (index, count, expected) => {
    expect(clampIndex(index, count)).toBe(expected)
  })
})

describe('indexFromScroll', () => {
  test('picks the slide that fills most of the view', () => {
    expect(indexFromScroll(0, 358, 5)).toBe(0)
    expect(indexFromScroll(170, 358, 5)).toBe(0)
    expect(indexFromScroll(190, 358, 5)).toBe(1)
    expect(indexFromScroll(716, 358, 5)).toBe(2)
  })

  test('never leaves the slide range', () => {
    expect(indexFromScroll(-40, 358, 5)).toBe(0)
    expect(indexFromScroll(5000, 358, 5)).toBe(4)
  })

  test('is the first slide before the card has a width', () => {
    expect(indexFromScroll(300, 0, 5)).toBe(0)
  })
})

describe('slideLabel', () => {
  test('counts from one', () => {
    expect(slideLabel(0, 4)).toBe('1 of 4')
    expect(slideLabel(3, 4)).toBe('4 of 4')
  })
})

describe('indexAfterKey', () => {
  test('arrows move one slide and stop at the ends', () => {
    expect(indexAfterKey('ArrowRight', 0, 3)).toBe(1)
    expect(indexAfterKey('ArrowRight', 2, 3)).toBe(2)
    expect(indexAfterKey('ArrowLeft', 2, 3)).toBe(1)
    expect(indexAfterKey('ArrowLeft', 0, 3)).toBe(0)
  })

  test('Home and End jump to the ends', () => {
    expect(indexAfterKey('Home', 2, 3)).toBe(0)
    expect(indexAfterKey('End', 0, 3)).toBe(2)
  })

  test('other keys are left alone', () => {
    expect(indexAfterKey('Tab', 1, 3)).toBeNull()
    expect(indexAfterKey('a', 1, 3)).toBeNull()
  })
})
