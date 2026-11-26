'use client'

import { useSyncExternalStore } from 'react'

import {
  readWordPackLibrary,
  subscribeToWordPacks,
  type WordPackLibrary,
} from '@/lib/word-packs'

function notOnServer(): null {
  return null
}

export function useWordPackLibrary(): WordPackLibrary | null {
  return useSyncExternalStore(
    subscribeToWordPacks,
    readWordPackLibrary,
    notOnServer,
  )
}
