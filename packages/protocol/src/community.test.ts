import { describe, expect, it } from 'vitest'

import {
  COMMUNITY_OWNER_KEY_HEADER,
  MAX_COMMUNITY_TURNSTILE_TOKEN_LENGTH,
  WRITES_PAUSED_CODE,
  WRITES_PAUSED_MESSAGE,
  communityReportSchema,
  communityReportedPackSchema,
  communityShareRequestSchema,
} from './community'

const draft = {
  title: 'Kitchen things',
  description: '',
  topics: ['fun'],
  kidFriendly: true,
  showName: false,
  words: [{ term: 'kettle', definition: null }],
}

const summary = {
  id: 'pack_0123',
  title: 'Kitchen things',
  description: '',
  topics: [],
  kidFriendly: false,
  hasDefinitions: false,
  maker: null,
  wordCount: 5,
  plays: 0,
  likes: 0,
  playsThisWeek: 0,
  createdAt: 1,
  updatedAt: 1,
}

describe('community word packs contract', () => {
  it('lets a share and a report carry a Turnstile token, and only a sensible one', () => {
    expect(communityShareRequestSchema.safeParse({ draft }).success).toBe(true)
    expect(
      communityShareRequestSchema.safeParse({ draft, turnstileToken: 'tok' })
        .success,
    ).toBe(true)
    expect(
      communityShareRequestSchema.safeParse({ draft, turnstileToken: '' })
        .success,
    ).toBe(false)
    expect(
      communityReportSchema.safeParse({ reason: 'spam', turnstileToken: 'tok' })
        .success,
    ).toBe(true)
    expect(
      communityReportSchema.safeParse({
        reason: 'spam',
        turnstileToken: 'x'.repeat(MAX_COMMUNITY_TURNSTILE_TOKEN_LENGTH + 1),
      }).success,
    ).toBe(false)
    expect(
      communityReportSchema.safeParse({ reason: 'spam', turnstileToken: 7 })
        .success,
    ).toBe(false)
  })

  it('still refuses unknown fields on a report', () => {
    expect(
      communityReportSchema.safeParse({ reason: 'spam', device: 'abc' })
        .success,
    ).toBe(false)
  })

  it('tells the developer when a restored pack was edited', () => {
    const reported = {
      pack: summary,
      hidden: false,
      editedAfterRestore: true,
      reports: [],
      reportCount: 0,
    }
    expect(communityReportedPackSchema.parse(reported).editedAfterRestore).toBe(
      true,
    )
    const { editedAfterRestore: _left, ...without } = reported
    expect(communityReportedPackSchema.safeParse(without).success).toBe(false)
  })

  it('says how many reports a pack has in all, beside the newest ones it lists', () => {
    const report = { reason: 'spam', note: '', at: 1 } as const
    const reported = {
      pack: summary,
      hidden: true,
      editedAfterRestore: false,
      reports: [report],
      reportCount: 25,
    }
    expect(communityReportedPackSchema.parse(reported).reportCount).toBe(25)
    const { reportCount: _left, ...without } = reported
    expect(communityReportedPackSchema.safeParse(without).success).toBe(false)
    expect(
      communityReportedPackSchema.safeParse({ ...reported, reportCount: -1 })
        .success,
    ).toBe(false)
  })

  it('names the owner-key header and the pause answer in one place', () => {
    expect(COMMUNITY_OWNER_KEY_HEADER).toBe('X-Owner-Key')
    expect(WRITES_PAUSED_CODE).toBe('WRITES_PAUSED')
    expect(WRITES_PAUSED_MESSAGE).toBe(
      'Posting, likes and reports are paused for a few minutes. Playing still works.',
    )
  })
})
