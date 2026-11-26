import { afterEach, describe, expect, test, vi } from 'vitest'

import { donationUrl } from './donation'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('donationUrl', () => {
  test('is null when the URL is unset', () => {
    expect(donationUrl(undefined)).toBeNull()
  })

  test.each(['', '   ', '\n\t'])('is null for the blank value %j', (raw) => {
    expect(donationUrl(raw)).toBeNull()
  })

  test.each([
    'http://example.test/coffee',
    'javascript:alert(1)',
    'data:text/html,hi',
    'mailto:me@example.test',
    '//example.test/coffee',
    'example.test/coffee',
    'not a url',
  ])('is null for %j, which is not an https URL', (raw) => {
    expect(donationUrl(raw)).toBeNull()
  })

  test('returns a trimmed https URL', () => {
    expect(donationUrl('  https://example.test/coffee  ')).toBe(
      'https://example.test/coffee',
    )
  })

  test('returns the normalized href', () => {
    expect(donationUrl('HTTPS://Example.TEST')).toBe('https://example.test/')
  })

  test('reads NEXT_PUBLIC_DONATION_URL by default', () => {
    vi.stubEnv('NEXT_PUBLIC_DONATION_URL', ' https://example.test/tip ')
    expect(donationUrl()).toBe('https://example.test/tip')

    vi.stubEnv('NEXT_PUBLIC_DONATION_URL', '')
    expect(donationUrl()).toBeNull()

    vi.stubEnv('NEXT_PUBLIC_DONATION_URL', undefined)
    expect(donationUrl()).toBeNull()
  })
})
