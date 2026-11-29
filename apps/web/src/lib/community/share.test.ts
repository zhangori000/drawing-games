import type { CommunityPack } from '@drawing-games/protocol'
import { describe, expect, it } from 'vitest'

import type { WordPack } from '../word-packs'
import {
  shareDraft,
  shareProblem,
  startingShareForm,
  toggleTopic,
  wordsChangedSinceShared,
} from './share'

function pack(terms: readonly string[], name = 'Kitchen'): WordPack {
  return {
    id: 'p1',
    name,
    folderId: null,
    createdAt: 0,
    updatedAt: 0,
    words: terms.map((term) => ({
      term,
      definition: null,
      difficulty: 'hard' as const,
    })),
  }
}

const FIVE = ['kettle', 'toaster', 'whisk', 'ladle', 'sieve']

describe('sharing a word pack', () => {
  it('starts with the pack name as the title, but not the placeholder name', () => {
    expect(startingShareForm(pack(FIVE)).title).toBe('Kitchen')
    expect(startingShareForm(pack(FIVE, 'New pack')).title).toBe('')
  })

  it('needs enough words and a title', () => {
    const form = startingShareForm(pack(FIVE))
    expect(shareProblem(form, pack(FIVE.slice(0, 4)))).toMatch(/at least 5/)
    expect(shareProblem({ ...form, title: ' a ' }, pack(FIVE))).toMatch(/title/)
    expect(shareProblem(form, pack(FIVE))).toBeNull()
  })

  it('picks at most three topics and un-picks on a second tap', () => {
    let topics = toggleTopic([], 'school')
    topics = toggleTopic(topics, 'books')
    topics = toggleTopic(topics, 'fun')
    expect(toggleTopic(topics, 'languages')).toEqual(['school', 'books', 'fun'])
    expect(toggleTopic(topics, 'books')).toEqual(['school', 'fun'])
  })

  it('sends words and definitions but never the difficulty tags', () => {
    const draft = shareDraft(
      { ...startingShareForm(pack(FIVE)), title: '  Kitchen  ' },
      pack(FIVE),
    )
    expect(draft.title).toBe('Kitchen')
    expect(draft.words[0]).toEqual({ term: 'kettle', definition: null })
  })

  it('notices when the local words differ from the shared ones', () => {
    const shared = {
      words: FIVE.map((term) => ({ term, definition: null })),
    } as unknown as CommunityPack
    expect(wordsChangedSinceShared(pack(FIVE), shared)).toBe(false)
    expect(wordsChangedSinceShared(pack([...FIVE, 'spoon']), shared)).toBe(true)
    expect(
      wordsChangedSinceShared(
        pack(['kettle', 'toaster', 'whisk', 'ladle', 'spoon']),
        shared,
      ),
    ).toBe(true)
  })
})
