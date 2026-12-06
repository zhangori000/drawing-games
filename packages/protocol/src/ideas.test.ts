import { describe, expect, it } from 'vitest'

import {
  IDEA_ERROR_CODES,
  IDEA_LIMITS,
  cleanIdeaText,
  cleanIdeaTitle,
  ideaCommentDraftSchema,
  ideaDraftSchema,
  ideaLookupSchema,
  ideaSchema,
} from './ideas'

const id = 'idea_0123456789'

const idea = {
  id,
  title: 'A fill bucket',
  details: 'Coloring in a big shape takes forever with the pen.',
  topic: 'drawing',
  status: 'posted',
  author: null,
  likes: 3,
  comments: 1,
  createdAt: 1,
  likedByMe: false,
  mine: true,
  hidden: false,
}

describe('idea board contract', () => {
  it('accepts a draft and refuses unknown topics, extra fields and short ids', () => {
    const draft = {
      id,
      title: 'A fill bucket',
      details: '',
      topic: 'drawing',
      showName: false,
    }
    expect(ideaDraftSchema.safeParse(draft).success).toBe(true)
    expect(ideaDraftSchema.safeParse({ ...draft, topic: 'pets' }).success).toBe(
      false,
    )
    expect(
      ideaDraftSchema.safeParse({ ...draft, author: 'someone' }).success,
    ).toBe(false)
    expect(ideaDraftSchema.safeParse({ ...draft, id: 'short' }).success).toBe(
      false,
    )
  })

  it('lets an idea post carry a Turnstile token, and only a sensible one', () => {
    const draft = {
      id,
      title: 'A fill bucket',
      details: '',
      topic: 'drawing',
      showName: false,
    }
    expect(
      ideaDraftSchema.safeParse({ ...draft, turnstileToken: 'tok' }).success,
    ).toBe(true)
    expect(
      ideaDraftSchema.safeParse({ ...draft, turnstileToken: '' }).success,
    ).toBe(false)
    expect(
      ideaDraftSchema.safeParse({ ...draft, turnstileToken: 'x'.repeat(2049) })
        .success,
    ).toBe(false)
  })

  it('names the answers for a missing person check and paused posting', () => {
    expect(IDEA_ERROR_CODES).toContain('TURNSTILE_REQUIRED')
    expect(IDEA_ERROR_CODES).toContain('WRITES_PAUSED')
    expect(IDEA_LIMITS.maxIdeasPerNetworkPerDay).toBeGreaterThan(
      IDEA_LIMITS.maxIdeasPerBrowserPerDay,
    )
  })

  it('caps raw text well before it reaches storage', () => {
    const tooLong = 'a'.repeat(IDEA_LIMITS.maxCommentLength * 4 + 1)
    expect(
      ideaCommentDraftSchema.safeParse({ id, text: tooLong, showName: false })
        .success,
    ).toBe(false)
  })

  it('tells an idea page from an idea that moved', () => {
    const page = {
      idea,
      ownLikes: 3,
      history: [{ status: 'posted', at: 1, note: '' }],
      merged: [],
      comments: { comments: [], total: 0, nextOffset: null },
    }
    expect(ideaLookupSchema.parse(page)).toEqual(page)
    expect(ideaLookupSchema.parse({ movedTo: id })).toEqual({ movedTo: id })
    expect(ideaSchema.safeParse({ ...idea, status: 'merged' }).success).toBe(
      false,
    )
  })

  it('tidies titles onto one line and keeps paragraphs in details', () => {
    expect(cleanIdeaTitle('  Team \n voice\tchat ')).toBe('Team voice chat')
    expect(cleanIdeaText(' one  two \r\n\r\n\r\n\r\n three ')).toBe(
      'one two\n\nthree',
    )
  })
})
