'use client'

import { useEffect, useSyncExternalStore } from 'react'

import {
  DARK_QUERY,
  parseThemeChoice,
  resolveTheme,
  THEME_STORAGE_KEY,
  type Theme,
  type ThemeChoice,
} from './theme-core'

const STORAGE_KEY = THEME_STORAGE_KEY
const CHANGE_EVENT = 'dd:theme'

function readChoice(): ThemeChoice {
  try {
    return parseThemeChoice(window.localStorage.getItem(STORAGE_KEY))
  } catch {
    return 'system'
  }
}

function systemDark(): boolean {
  return window.matchMedia(DARK_QUERY).matches
}

function readTheme(): Theme {
  return resolveTheme(readChoice(), systemDark())
}

export function applyTheme(): void {
  document.documentElement.dataset.theme = readTheme()
}

export function setThemeChoice(choice: ThemeChoice): void {
  try {
    if (choice === 'system') window.localStorage.removeItem(STORAGE_KEY)
    else window.localStorage.setItem(STORAGE_KEY, choice)
  } catch {
    // Private mode: the choice lasts for this page only.
  }
  applyTheme()
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia(DARK_QUERY)
  const update = () => {
    applyTheme()
    onChange()
  }
  media.addEventListener('change', update)
  window.addEventListener('storage', update)
  window.addEventListener(CHANGE_EVENT, onChange)
  return () => {
    media.removeEventListener('change', update)
    window.removeEventListener('storage', update)
    window.removeEventListener(CHANGE_EVENT, onChange)
  }
}

const serverTheme = (): Theme => 'light'

/** Keeps the page's theme in step with the phone's setting on every page. */
export function useThemeSync(): void {
  useEffect(() => {
    applyTheme()
    const media = window.matchMedia(DARK_QUERY)
    media.addEventListener('change', applyTheme)
    window.addEventListener('storage', applyTheme)
    return () => {
      media.removeEventListener('change', applyTheme)
      window.removeEventListener('storage', applyTheme)
    }
  }, [])
}

/** The theme on screen now; follows the phone's setting until someone picks. */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, readTheme, serverTheme)
}
