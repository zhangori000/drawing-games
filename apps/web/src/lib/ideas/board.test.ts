import type { IdeaComment } from '@drawing-games/protocol'
import { describe, expect, it } from 'vitest'

import {
  BOARD_VIEWS,
  appendUnique,
  authorLabel,
  boardView,
  canAskForSimilar,
  commentIsReady,
  draftProblem,
  ideaDate,
  latestNote,
  likesNote,
  needsMore,
  withLikeToggled,
  withNewComment,
} from './board'

function comment(id: string, developer = false): IdeaComment {
  return {
    id,
    text: id,
    author: null,
    developer,
    createdAt: 1,
    mine: false,
    hidden: false,
  }
}

describe('idea board rules', () => {
  it('shows planned and building ideas together under Planned', () => {
    expect(boardView('planned').statuses).toEqual(['planned', 'building'])
    expect(boardView('top')).toBe(BOARD_VIEWS[0])
    expect(boardView('top').statuses).toEqual([])
  })

  it('names a poster without a username an anonymous player', () => {
    expect(authorLabel(null)).toBe('Anonymous player')
    expect(authorLabel('mira.k')).toBe('mira.k')
  })

  it('writes dates short, with the year only for other years', () => {
    const now = new Date(2026, 10, 29).getTime()
    expect(ideaDate(new Date(2026, 9, 30).getTime(), now)).toBe('Oct 30')
    expect(ideaDate(new Date(2025, 0, 2).getTime(), now)).toBe('Jan 2, 2025')
  })

  it('offers "more" only for text that will not fit on two lines', () => {
    expect(needsMore('Coloring in a big shape takes forever.')).toBe(false)
    expect(needsMore('a'.repeat(77))).toBe(true)
    expect(needsMore('one\ntwo')).toBe(true)
  })

  it('takes the note from the newest step', () => {
    expect(latestNote([])).toBe('')
    expect(
      latestNote([
        { status: 'posted', at: 1, note: '' },
        { status: 'planned', at: 2, note: 'Next month.' },
        { status: 'shipped', at: 3, note: 'Out now.' },
      ]),
    ).toBe('Out now.')
  })

  it('explains the like total only when ideas were merged in', () => {
    expect(likesNote(12, 12, 0)).toBeNull()
    expect(likesNote(248, 148, 3)).toBe(
      '148 on this idea, 248 counting 3 merged ideas',
    )
    expect(likesNote(5, 3, 1)).toBe('3 on this idea, 5 counting 1 merged idea')
  })

  it('checks a draft the way the server will', () => {
    expect(draftProblem('  ab ', '')).toBe('title-short')
    expect(draftProblem('a'.repeat(81), '')).toBe('title-long')
    expect(draftProblem('A fill bucket', 'a'.repeat(601))).toBe('details-long')
    expect(draftProblem('A  fill   bucket', '')).toBeNull()
    expect(commentIsReady(' a ')).toBe(false)
    expect(commentIsReady('Plus one.')).toBe(true)
    expect(canAskForSimilar(' a ')).toBe(false)
    expect(canAskForSimilar('fill')).toBe(true)
  })

  it('toggles a like once, and never below zero', () => {
    const idea = { likes: 0, likedByMe: false }
    expect(withLikeToggled(idea, true)).toEqual({ likes: 1, likedByMe: true })
    expect(withLikeToggled(idea, false)).toBe(idea)
    expect(withLikeToggled({ likes: 0, likedByMe: true }, false)).toEqual({
      likes: 0,
      likedByMe: false,
    })
  })

  it('adds the next page without repeating a row', () => {
    const shown = [{ id: 'a' }, { id: 'b' }]
    expect(appendUnique(shown, [{ id: 'b' }, { id: 'c' }])).toEqual([
      { id: 'a' },
      { id: 'b' },
      { id: 'c' },
    ])
  })

  it('puts a new comment under the developer replies, and a developer reply on top', () => {
    const shown = [comment('dev', true), comment('old')]
    expect(withNewComment(shown, comment('new')).map((c) => c.id)).toEqual([
      'dev',
      'new',
      'old',
    ])
    expect(
      withNewComment(shown, comment('reply', true)).map((c) => c.id),
    ).toEqual(['reply', 'dev', 'old'])
    expect(withNewComment(shown, comment('old')).map((c) => c.id)).toEqual([
      'dev',
      'old',
    ])
  })
})
