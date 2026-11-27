'use client'

import { HEX_COLOR_PATTERN } from '@drawing-games/drawing-model'
import { useSyncExternalStore } from 'react'

import { DRAWING_COLORS } from './palette'

const STORAGE_KEY = 'dd.savedColors.v1'
const CHANGE_EVENT = 'dd:saved-colors'
export const MAX_SAVED_COLORS = 8

const BUILT_IN = new Set(DRAWING_COLORS.map((swatch) => swatch.value))
const EMPTY: readonly string[] = Object.freeze([])

let cachedRaw: string | null = null
let cachedColors: readonly string[] = EMPTY

export function parseSavedColors(raw: string | null): readonly string[] {
  if (raw === null) return EMPTY
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return EMPTY
    return parsed
      .filter(
        (value): value is string =>
          typeof value === 'string' && HEX_COLOR_PATTERN.test(value),
      )
      .map((value) => value.toLowerCase())
      .filter((value, index, all) => all.indexOf(value) === index)
      .slice(0, MAX_SAVED_COLORS)
  } catch {
    return EMPTY
  }
}

export function withSavedColor(
  colors: readonly string[],
  color: string,
): readonly string[] {
  const value = color.toLowerCase()
  if (!HEX_COLOR_PATTERN.test(value) || BUILT_IN.has(value)) return colors
  return [value, ...colors.filter((entry) => entry !== value)].slice(
    0,
    MAX_SAVED_COLORS,
  )
}

function readSavedColors(): readonly string[] {
  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(STORAGE_KEY)
  } catch {
    raw = null
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw
    cachedColors = parseSavedColors(raw)
  }
  return cachedColors
}

export function saveColor(color: string): void {
  const next = withSavedColor(readSavedColors(), color)
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    return
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('storage', onChange)
  window.addEventListener(CHANGE_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(CHANGE_EVENT, onChange)
  }
}

const serverColors = () => EMPTY

export function useSavedColors(): readonly string[] {
  return useSyncExternalStore(subscribe, readSavedColors, serverColors)
}
