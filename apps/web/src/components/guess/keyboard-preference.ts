'use client'

import { useCallback, useSyncExternalStore } from 'react'

import { readString, writeString } from '@/lib/browser-storage'

export const COMPACT_KEYBOARD_KEY = 'dd.compactKeyboard'
const CHANGE_EVENT = 'dd:compact-keyboard'
const COARSE_POINTER = '(pointer: coarse)'

let choiceMadeInThisTab: boolean | null = null

export function rememberCompactKeyboardChoice(useCompact: boolean): void {
  choiceMadeInThisTab = useCompact
  writeString('local', COMPACT_KEYBOARD_KEY, useCompact ? '1' : '0')
}

export function compactKeyboardChoice(): boolean | null {
  if (choiceMadeInThisTab !== null) return choiceMadeInThisTab
  const stored = readString('local', COMPACT_KEYBOARD_KEY)
  if (stored === '1') return true
  if (stored === '0') return false
  return null
}

function followChoiceMadeInAnotherTab(): void {
  choiceMadeInThisTab = null
}

function subscribe(listener: () => void): () => void {
  const media = window.matchMedia(COARSE_POINTER)
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== COMPACT_KEYBOARD_KEY) return
    followChoiceMadeInAnotherTab()
    listener()
  }
  media.addEventListener('change', listener)
  window.addEventListener('storage', onStorage)
  window.addEventListener(CHANGE_EVENT, listener)
  return () => {
    media.removeEventListener('change', listener)
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(CHANGE_EVENT, listener)
  }
}

function isCoarsePointer(): boolean {
  return window.matchMedia(COARSE_POINTER).matches
}

function readPreference(): boolean {
  return compactKeyboardChoice() ?? isCoarsePointer()
}

const serverFalse = () => false

export function useCoarsePointer(): boolean {
  return useSyncExternalStore(subscribe, isCoarsePointer, serverFalse)
}

export function useCompactKeyboardPreference(): readonly [
  boolean,
  (enabled: boolean) => void,
] {
  const enabled = useSyncExternalStore(subscribe, readPreference, serverFalse)
  const setEnabled = useCallback((next: boolean) => {
    rememberCompactKeyboardChoice(next)
    window.dispatchEvent(new Event(CHANGE_EVENT))
  }, [])
  return [enabled, setEnabled] as const
}
