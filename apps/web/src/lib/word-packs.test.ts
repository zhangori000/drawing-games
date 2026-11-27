import { beforeEach, describe, expect, it } from 'vitest'

import { installMemoryStorage } from './testing/memory-storage'
import {
  WORD_PACKS_KEY,
  WORD_PACK_LIMITS,
  addWordsToPack,
  createFolder,
  createPack,
  deleteFolder,
  deletePack,
  packsInFolder,
  parseWordPackLibrary,
  readWordPackLibrary,
  removePackWord,
  updatePack,
  updatePackWord,
  wordCountOf,
} from './word-packs'

beforeEach(() => {
  installMemoryStorage()
})

describe('word packs on this device', () => {
  it('start empty, then keep folders and packs across reads', () => {
    expect(readWordPackLibrary()).toEqual({ folders: [], packs: [] })
    const folderId = createFolder('  CS 201  ', 'blue')!
    const packId = createPack('Week 3: Trees', folderId)!
    const library = readWordPackLibrary()
    expect(library.folders).toMatchObject([
      { id: folderId, name: 'CS 201', color: 'blue' },
    ])
    expect(library.packs).toMatchObject([
      { id: packId, name: 'Week 3: Trees', folderId, words: [] },
    ])
    expect(packsInFolder(library, folderId)).toHaveLength(1)
    expect(packsInFolder(library, null)).toHaveLength(0)
  })

  it('add words once each, cleaning them and keeping definitions and tags', () => {
    const packId = createPack('Trees')!
    const result = addWordsToPack(packId, [
      {
        term: ' binary  tree ',
        definition: 'Every node has at most two children.',
      },
      { term: 'heap', difficulty: 'hard' },
      { term: 'heaps' },
      { term: 'x' },
      { term: 'a|pipe', definition: 'no pipes in words' },
    ])
    expect(result).toEqual({ added: 3, repeats: 1, overLimit: 0 })
    expect(readWordPackLibrary().packs[0]?.words).toEqual([
      {
        term: 'binary tree',
        definition: 'Every node has at most two children.',
        difficulty: null,
      },
      { term: 'heap', definition: null, difficulty: 'hard' },
      { term: 'a pipe', definition: 'no pipes in words', difficulty: null },
    ])
  })

  it(`hold at most ${WORD_PACK_LIMITS.maxWordsPerPack} words in a pack`, () => {
    const packId = createPack('Big')!
    const words = Array.from(
      { length: WORD_PACK_LIMITS.maxWordsPerPack + 5 },
      (_, at) => ({
        term: `word number ${at}`,
      }),
    )
    expect(addWordsToPack(packId, words)).toMatchObject({
      added: WORD_PACK_LIMITS.maxWordsPerPack,
      overLimit: 5,
    })
  })

  it('edit and remove single words', () => {
    const packId = createPack('Trees')!
    addWordsToPack(packId, [{ term: 'root' }, { term: 'leaf' }])
    expect(
      updatePackWord(packId, 0, {
        definition: 'The top node.',
        difficulty: 'easy',
      }),
    ).toBe(true)
    expect(updatePackWord(packId, 1, { term: 'y' })).toBe(false)
    removePackWord(packId, 1)
    expect(readWordPackLibrary().packs[0]?.words).toEqual([
      { term: 'root', definition: 'The top node.', difficulty: 'easy' },
    ])
  })

  it('move packs between folders, and keep a folder’s packs when it is deleted', () => {
    const folderId = createFolder('Game nights')!
    const packId = createPack('Friday')!
    updatePack(packId, { folderId, name: 'Friday night' })
    expect(readWordPackLibrary().packs[0]).toMatchObject({
      folderId,
      name: 'Friday night',
    })
    updatePack(packId, { folderId: 'missing' })
    expect(readWordPackLibrary().packs[0]?.folderId).toBeNull()
    updatePack(packId, { folderId })
    deleteFolder(folderId)
    expect(readWordPackLibrary()).toMatchObject({
      folders: [],
      packs: [{ id: packId, folderId: null }],
    })
    deletePack(packId)
    expect(readWordPackLibrary().packs).toEqual([])
  })

  it('count words across packs', () => {
    const a = createPack('A')!
    const b = createPack('B')!
    addWordsToPack(a, [{ term: 'cat' }, { term: 'dog' }])
    addWordsToPack(b, [{ term: 'kite' }])
    expect(wordCountOf(readWordPackLibrary().packs)).toBe(3)
  })

  it('read a damaged or foreign record as empty, and drop bad entries', () => {
    const { local } = installMemoryStorage()
    local.setItem(WORD_PACKS_KEY, '{not json')
    expect(readWordPackLibrary()).toEqual({ folders: [], packs: [] })
    expect(
      parseWordPackLibrary({
        version: 1,
        folders: [{ id: 'f1', name: '', color: 'neon' }],
        packs: [
          {
            id: 'p1',
            name: 'Ok',
            folderId: 'f1',
            words: [{ term: 'cat' }, { term: 3 }],
          },
          { id: 'p2', folderId: 'gone', words: 'nope' },
          { name: 'no id' },
        ],
      }),
    ).toMatchObject({
      folders: [{ id: 'f1', name: 'Folder', color: 'blue' }],
      packs: [
        { id: 'p1', folderId: 'f1', words: [{ term: 'cat' }] },
        { id: 'p2', name: 'Word pack', folderId: null, words: [] },
      ],
    })
    expect(parseWordPackLibrary({ version: 2 })).toEqual({
      folders: [],
      packs: [],
    })
  })
})
