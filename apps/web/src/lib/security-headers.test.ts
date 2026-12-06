import { describe, expect, test } from 'vitest'

import {
  PERMISSIONS_POLICY,
  contentSecurityPolicy,
  realtimeOrigins,
  securityHeaders,
} from './security-headers'

function directives(policy: string): Map<string, string[]> {
  const parsed = new Map<string, string[]>()
  for (const part of policy.split(';')) {
    const [name, ...sources] = part.trim().split(/\s+/)
    if (name) parsed.set(name, sources)
  }
  return parsed
}

const PRODUCTION = {
  development: false,
  realtimeUrl: 'https://rt.example.test/',
}

describe('the production policy', () => {
  const policy = directives(contentSecurityPolicy(PRODUCTION))

  test('lets the page reach this site and the game server over https and wss only', () => {
    const connect = policy.get('connect-src') ?? []
    expect(connect).toContain("'self'")
    expect(connect).toContain('https://rt.example.test')
    expect(connect).toContain('wss://rt.example.test')
    expect(connect).not.toContain('ws:')
    expect(connect).not.toContain('wss:')
    expect(connect.some((source) => source.includes('8787'))).toBe(false)
  })

  test('allows Turnstile and Google sign-in where each needs it', () => {
    for (const name of ['script-src', 'frame-src', 'connect-src']) {
      expect(policy.get(name)).toContain('https://challenges.cloudflare.com')
      expect(policy.get(name)).toContain('https://accounts.google.com/gsi/')
    }
    expect(policy.get('style-src')).toContain(
      'https://accounts.google.com/gsi/',
    )
  })

  test('has no eval and locks down plugins, base, forms and framing', () => {
    expect(policy.get('script-src')).not.toContain("'unsafe-eval'")
    expect(policy.get('default-src')).toEqual(["'self'"])
    expect(policy.get('object-src')).toEqual(["'none'"])
    expect(policy.get('base-uri')).toEqual(["'self'"])
    expect(policy.get('form-action')).toEqual(["'self'"])
    expect(policy.get('frame-ancestors')).toEqual(["'none'"])
    expect(policy.get('img-src')).toEqual(["'self'", 'data:', 'blob:'])
  })
})

describe('the development policy', () => {
  const policy = directives(
    contentSecurityPolicy({
      development: true,
      realtimeUrl: 'http://127.0.0.1:8788',
    }),
  )

  test('allows eval and the hot-reload WebSocket', () => {
    expect(policy.get('script-src')).toContain("'unsafe-eval'")
    expect(policy.get('connect-src')).toContain('ws:')
  })

  test('follows an http game server with ws, as the end-to-end tests use', () => {
    expect(policy.get('connect-src')).toContain('http://127.0.0.1:8788')
    expect(policy.get('connect-src')).toContain('ws://127.0.0.1:8788')
  })
})

describe('the game server address', () => {
  test('without one, port 8787 on any host is allowed, like the browser fallback', () => {
    expect(realtimeOrigins(undefined)).toEqual([
      'http://*:8787',
      'https://*:8787',
      'ws://*:8787',
      'wss://*:8787',
    ])
    expect(realtimeOrigins('   ')).toHaveLength(4)
  })

  test('keeps a non-default port and drops any path', () => {
    expect(realtimeOrigins(' https://rt.example.test:8443/base/ ')).toEqual([
      'https://rt.example.test:8443',
      'wss://rt.example.test:8443',
    ])
  })

  test('refuses an address the browser could not use', () => {
    expect(() => realtimeOrigins('rt.example.test')).toThrow(/valid address/)
    expect(() => realtimeOrigins('ftp://rt.example.test')).toThrow(/https/)
  })
})

test('every page gets the full set of headers', () => {
  const headers = new Map(
    securityHeaders(PRODUCTION).map(({ key, value }) => [key, value]),
  )
  expect([...headers.keys()]).toEqual([
    'Content-Security-Policy',
    'X-Content-Type-Options',
    'Referrer-Policy',
    'X-Frame-Options',
    'Permissions-Policy',
  ])
  expect(headers.get('X-Content-Type-Options')).toBe('nosniff')
  expect(headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin')
  expect(headers.get('X-Frame-Options')).toBe('DENY')
})

test('passkeys are allowed for this site while camera, microphone and location are off', () => {
  expect(PERMISSIONS_POLICY).toBe(
    'camera=(), microphone=(), geolocation=(), publickey-credentials-create=(self), publickey-credentials-get=(self)',
  )
})
