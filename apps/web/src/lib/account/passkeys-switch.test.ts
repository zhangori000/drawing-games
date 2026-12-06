import { afterEach, describe, expect, it, vi } from 'vitest'

import { passkeysSupported, passkeysSwitchedOn } from './passkeys'

describe('the passkeys switch', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('keeps passkeys hidden until NEXT_PUBLIC_PASSKEYS is on, even in a browser that has them', () => {
    vi.stubGlobal('window', {
      PublicKeyCredential: function PublicKeyCredential() {},
    })
    vi.stubEnv('NEXT_PUBLIC_PASSKEYS', '')

    expect(passkeysSwitchedOn()).toBe(false)
    expect(passkeysSupported()).toBe(false)
  })

  it('shows passkeys once switched on in a browser that has them', () => {
    vi.stubGlobal('window', {
      PublicKeyCredential: function PublicKeyCredential() {},
    })
    vi.stubEnv('NEXT_PUBLIC_PASSKEYS', 'on')

    expect(passkeysSwitchedOn()).toBe(true)
    expect(passkeysSupported()).toBe(true)
  })

  it('still hides them, switched on, in a browser without passkeys', () => {
    vi.stubGlobal('window', {})
    vi.stubEnv('NEXT_PUBLIC_PASSKEYS', 'on')

    expect(passkeysSupported()).toBe(false)
  })
})
