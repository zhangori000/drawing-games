import {
  WORD_DIFFICULTIES,
  cleanCustomDefinition,
  createSameWordSet,
  type WordDifficulty,
} from '@drawing-games/word-bank'

import { isRecord, readJson, writeJson } from './browser-storage'
import { randomId } from './random-id'

export const WORD_PACKS_KEY = 'dd.wordPacks.v1'

export const WORD_PACK_LIMITS = Object.freeze({
  minTermLength: 2,
  maxTermLength: 32,
  maxWordsPerPack: 300,
  maxPacks: 200,
  maxFolders: 50,
  maxNameLength: 60,
})

export const FOLDER_COLORS = [
  'blue',
  'green',
  'peach',
  'yellow',
  'lilac',
] as const

export type FolderColor = (typeof FOLDER_COLORS)[number]

export interface PackWord {
  readonly term: string
  readonly definition: string | null
  readonly difficulty: WordDifficulty | null
}

export interface WordFolder {
  readonly id: string
  readonly name: string
  readonly color: FolderColor
  readonly createdAt: number
}

export interface WordPack {
  readonly id: string
  readonly name: string
  readonly folderId: string | null
  readonly words: readonly PackWord[]
  readonly createdAt: number
  readonly updatedAt: number
}

export interface WordPackLibrary {
  readonly folders: readonly WordFolder[]
  readonly packs: readonly WordPack[]
}

const EMPTY_LIBRARY: WordPackLibrary = Object.freeze({
  folders: Object.freeze([]) as readonly WordFolder[],
  packs: Object.freeze([]) as readonly WordPack[],
})

const DIFFICULTIES: ReadonlySet<string> = new Set(WORD_DIFFICULTIES)

function codePoints(text: string): number {
  return Array.from(text).length
}

export function cleanName(raw: string, fallback: string): string {
  const name = Array.from(raw.replace(/\s+/g, ' ').trim())
    .slice(0, WORD_PACK_LIMITS.maxNameLength)
    .join('')
  return name.length > 0 ? name : fallback
}

export function cleanPackWord(raw: {
  readonly term: string
  readonly definition?: string | null
  readonly difficulty?: WordDifficulty | string | null
}): PackWord | null {
  const term = raw.term
    .replace(/[\p{Cc}\p{Cf}|]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const length = codePoints(term)
  if (
    length < WORD_PACK_LIMITS.minTermLength ||
    length > WORD_PACK_LIMITS.maxTermLength
  ) {
    return null
  }
  const difficulty =
    typeof raw.difficulty === 'string' && DIFFICULTIES.has(raw.difficulty)
      ? (raw.difficulty as WordDifficulty)
      : null
  const definition =
    typeof raw.definition === 'string'
      ? cleanCustomDefinition(raw.definition)
      : null
  return { term, definition, difficulty }
}

function readWord(value: unknown): PackWord | null {
  if (!isRecord(value) || typeof value.term !== 'string') return null
  return cleanPackWord({
    term: value.term,
    definition: typeof value.definition === 'string' ? value.definition : null,
    difficulty: typeof value.difficulty === 'string' ? value.difficulty : null,
  })
}

function readFolder(value: unknown): WordFolder | null {
  if (!isRecord(value) || typeof value.id !== 'string') return null
  const color = FOLDER_COLORS.includes(value.color as FolderColor)
    ? (value.color as FolderColor)
    : 'blue'
  return {
    id: value.id,
    name: cleanName(typeof value.name === 'string' ? value.name : '', 'Folder'),
    color,
    createdAt: typeof value.createdAt === 'number' ? value.createdAt : 0,
  }
}

function readPack(
  value: unknown,
  folderIds: ReadonlySet<string>,
): WordPack | null {
  if (!isRecord(value) || typeof value.id !== 'string') return null
  const words = Array.isArray(value.words)
    ? dedupeWords(
        value.words
          .map(readWord)
          .filter((word): word is PackWord => word !== null),
      )
    : []
  const folderId =
    typeof value.folderId === 'string' && folderIds.has(value.folderId)
      ? value.folderId
      : null
  return {
    id: value.id,
    name: cleanName(
      typeof value.name === 'string' ? value.name : '',
      'Word pack',
    ),
    folderId,
    words: words.slice(0, WORD_PACK_LIMITS.maxWordsPerPack),
    createdAt: typeof value.createdAt === 'number' ? value.createdAt : 0,
    updatedAt: typeof value.updatedAt === 'number' ? value.updatedAt : 0,
  }
}

export function parseWordPackLibrary(value: unknown): WordPackLibrary {
  if (!isRecord(value) || value.version !== 1) return EMPTY_LIBRARY
  const folders = Array.isArray(value.folders)
    ? value.folders
        .map(readFolder)
        .filter((folder): folder is WordFolder => folder !== null)
    : []
  const folderIds = new Set(folders.map((folder) => folder.id))
  const packs = Array.isArray(value.packs)
    ? value.packs
        .map((pack) => readPack(pack, folderIds))
        .filter((pack): pack is WordPack => pack !== null)
    : []
  return { folders, packs }
}

function dedupeWords(words: readonly PackWord[]): PackWord[] {
  const seen = createSameWordSet()
  const kept: PackWord[] = []
  for (const word of words) {
    if (seen.has(word.term)) continue
    seen.add(word.term)
    kept.push(word)
  }
  return kept
}

let cachedRaw: string | null | undefined
let cachedLibrary: WordPackLibrary = EMPTY_LIBRARY
const listeners = new Set<() => void>()

export function readWordPackLibrary(): WordPackLibrary {
  let raw: string | null = null
  try {
    raw = globalThis.localStorage?.getItem(WORD_PACKS_KEY) ?? null
  } catch {
    raw = null
  }
  if (raw === cachedRaw) return cachedLibrary
  cachedRaw = raw
  cachedLibrary =
    raw === null
      ? EMPTY_LIBRARY
      : parseWordPackLibrary(readJson('local', WORD_PACKS_KEY))
  return cachedLibrary
}

function save(library: WordPackLibrary): boolean {
  const saved = writeJson('local', WORD_PACKS_KEY, { version: 1, ...library })
  for (const listener of listeners) listener()
  return saved
}

export function subscribeToWordPacks(onChange: () => void): () => void {
  listeners.add(onChange)
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === WORD_PACKS_KEY) onChange()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener('storage', onStorage)
  }
}

export function emptyWordPackLibrary(): WordPackLibrary {
  return EMPTY_LIBRARY
}

function update(change: (library: WordPackLibrary) => WordPackLibrary): void {
  save(change(readWordPackLibrary()))
}

export function createFolder(
  name: string,
  color: FolderColor = 'blue',
): string | null {
  const library = readWordPackLibrary()
  if (library.folders.length >= WORD_PACK_LIMITS.maxFolders) return null
  const folder: WordFolder = {
    id: randomId(12),
    name: cleanName(name, 'New folder'),
    color,
    createdAt: Date.now(),
  }
  save({ ...library, folders: [...library.folders, folder] })
  return folder.id
}

export function updateFolder(
  folderId: string,
  patch: { readonly name?: string; readonly color?: FolderColor },
): void {
  update((library) => ({
    ...library,
    folders: library.folders.map((folder) =>
      folder.id === folderId
        ? {
            ...folder,
            ...(patch.name === undefined
              ? {}
              : { name: cleanName(patch.name, folder.name) }),
            ...(patch.color === undefined ? {} : { color: patch.color }),
          }
        : folder,
    ),
  }))
}

export function deleteFolder(folderId: string): void {
  update((library) => ({
    folders: library.folders.filter((folder) => folder.id !== folderId),
    packs: library.packs.map((pack) =>
      pack.folderId === folderId ? { ...pack, folderId: null } : pack,
    ),
  }))
}

export function createPack(
  name: string,
  folderId: string | null = null,
): string | null {
  const library = readWordPackLibrary()
  if (library.packs.length >= WORD_PACK_LIMITS.maxPacks) return null
  const now = Date.now()
  const pack: WordPack = {
    id: randomId(12),
    name: cleanName(name, 'New pack'),
    folderId:
      folderId !== null &&
      library.folders.some((folder) => folder.id === folderId)
        ? folderId
        : null,
    words: [],
    createdAt: now,
    updatedAt: now,
  }
  save({ ...library, packs: [pack, ...library.packs] })
  return pack.id
}

export function updatePack(
  packId: string,
  patch: { readonly name?: string; readonly folderId?: string | null },
): void {
  update((library) => ({
    ...library,
    packs: library.packs.map((pack) => {
      if (pack.id !== packId) return pack
      const folderId =
        patch.folderId === undefined
          ? pack.folderId
          : patch.folderId !== null &&
              library.folders.some((folder) => folder.id === patch.folderId)
            ? patch.folderId
            : null
      return {
        ...pack,
        ...(patch.name === undefined
          ? {}
          : { name: cleanName(patch.name, pack.name) }),
        folderId,
        updatedAt: Date.now(),
      }
    }),
  }))
}

export function deletePack(packId: string): void {
  update((library) => ({
    ...library,
    packs: library.packs.filter((pack) => pack.id !== packId),
  }))
}

export interface AddWordsResult {
  readonly added: number
  readonly repeats: number
  readonly overLimit: number
}

export function addWordsToPack(
  packId: string,
  words: readonly {
    readonly term: string
    readonly definition?: string | null
    readonly difficulty?: WordDifficulty | null
  }[],
): AddWordsResult {
  const library = readWordPackLibrary()
  const pack = library.packs.find((entry) => entry.id === packId)
  if (pack === undefined) return { added: 0, repeats: 0, overLimit: 0 }
  const seen = createSameWordSet()
  for (const word of pack.words) seen.add(word.term)
  const next = [...pack.words]
  let added = 0
  let repeats = 0
  let overLimit = 0
  for (const raw of words) {
    const word = cleanPackWord(raw)
    if (word === null) continue
    if (seen.has(word.term)) {
      repeats += 1
      continue
    }
    if (next.length >= WORD_PACK_LIMITS.maxWordsPerPack) {
      overLimit += 1
      continue
    }
    seen.add(word.term)
    next.push(word)
    added += 1
  }
  if (added > 0) {
    save({
      ...library,
      packs: library.packs.map((entry) =>
        entry.id === packId
          ? { ...entry, words: next, updatedAt: Date.now() }
          : entry,
      ),
    })
  }
  return { added, repeats, overLimit }
}

export function updatePackWord(
  packId: string,
  index: number,
  patch: {
    readonly term?: string
    readonly definition?: string | null
    readonly difficulty?: WordDifficulty | null
  },
): boolean {
  const library = readWordPackLibrary()
  const pack = library.packs.find((entry) => entry.id === packId)
  const current = pack?.words[index]
  if (pack === undefined || current === undefined) return false
  const word = cleanPackWord({
    term: patch.term ?? current.term,
    definition:
      patch.definition === undefined ? current.definition : patch.definition,
    difficulty:
      patch.difficulty === undefined ? current.difficulty : patch.difficulty,
  })
  if (word === null) return false
  const words = pack.words.map((entry, at) => (at === index ? word : entry))
  save({
    ...library,
    packs: library.packs.map((entry) =>
      entry.id === packId ? { ...entry, words, updatedAt: Date.now() } : entry,
    ),
  })
  return true
}

export function removePackWord(packId: string, index: number): void {
  update((library) => ({
    ...library,
    packs: library.packs.map((pack) =>
      pack.id === packId
        ? {
            ...pack,
            words: pack.words.filter((_, at) => at !== index),
            updatedAt: Date.now(),
          }
        : pack,
    ),
  }))
}

export function packsInFolder(
  library: WordPackLibrary,
  folderId: string | null,
): readonly WordPack[] {
  return library.packs.filter((pack) => pack.folderId === folderId)
}

export function wordCountOf(packs: readonly WordPack[]): number {
  return packs.reduce((sum, pack) => sum + pack.words.length, 0)
}
