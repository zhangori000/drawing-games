import type {
  AccountSecurityView,
  AccountSignInMethods,
} from '@drawing-games/protocol'
import { describe, expect, it } from 'vitest'

import {
  afterSigningInAgain,
  canOfferPasswordRemoval,
  canOfferRemovingEveryPasskey,
  canOfferRemovingOnePasskey,
  googleIsOnlyWayIn,
  neededWayIn,
  otherWaysInText,
  passkeyIsOnlyWayIn,
  removeOtherWaysInLabel,
  removePasswordQuestion,
  signInAgainLayout,
  signInAgainWays,
  signedInRecentlyFor,
} from './sign-in-methods'

function methods(
  overrides: Partial<AccountSignInMethods>,
): AccountSignInMethods {
  return { password: true, passkeys: 0, google: false, ...overrides }
}

describe('the only way in', () => {
  it('is one passkey once the password is gone and there is no Google', () => {
    expect(
      passkeyIsOnlyWayIn(methods({ password: false, passkeys: 1 }), true),
    ).toBe(true)
    expect(
      passkeyIsOnlyWayIn(methods({ password: false, passkeys: 2 }), true),
    ).toBe(false)
    expect(
      passkeyIsOnlyWayIn(methods({ password: true, passkeys: 1 }), true),
    ).toBe(false)
    expect(
      passkeyIsOnlyWayIn(
        methods({ password: false, passkeys: 1, google: true }),
        true,
      ),
    ).toBe(false)
  })

  it('counts a linked Google account only where this site shows Google’s button', () => {
    expect(
      passkeyIsOnlyWayIn(
        methods({ password: false, passkeys: 1, google: true }),
        false,
      ),
    ).toBe(true)
  })
})

describe('Google as the only way in', () => {
  it('is Google once the password is gone and there are no passkeys', () => {
    expect(googleIsOnlyWayIn(methods({ password: false, google: true }))).toBe(
      true,
    )
    expect(googleIsOnlyWayIn(methods({ password: true, google: true }))).toBe(
      false,
    )
    expect(
      googleIsOnlyWayIn(
        methods({ password: false, passkeys: 1, google: true }),
      ),
    ).toBe(false)
    expect(googleIsOnlyWayIn(methods({ password: false, passkeys: 0 }))).toBe(
      false,
    )
  })
})

describe('offering to remove the password', () => {
  it('needs a passkey that works in this browser, or Google', () => {
    expect(canOfferPasswordRemoval(methods({ passkeys: 1 }), true, false)).toBe(
      true,
    )
    expect(canOfferPasswordRemoval(methods({ passkeys: 0 }), true, true)).toBe(
      false,
    )
    expect(
      canOfferPasswordRemoval(
        methods({ passkeys: 0, google: true }),
        false,
        true,
      ),
    ).toBe(true)
  })

  it('is not offered where this browser cannot use passkeys', () => {
    expect(
      canOfferPasswordRemoval(methods({ passkeys: 3 }), false, false),
    ).toBe(false)
  })

  it('does not count Google where this site shows no Google button', () => {
    expect(
      canOfferPasswordRemoval(
        methods({ passkeys: 0, google: true }),
        true,
        false,
      ),
    ).toBe(false)
  })

  it('is not offered once there is no password', () => {
    expect(
      canOfferPasswordRemoval(
        methods({ password: false, passkeys: 2, google: true }),
        true,
        true,
      ),
    ).toBe(false)
  })
})

describe('the remove-password question', () => {
  it('warns when one passkey would be the only way in', () => {
    const text = removePasswordQuestion(methods({ passkeys: 1 }))
    expect(text).toContain('only one passkey')
    expect(text).toContain('Add a second one first')
  })

  it('stays short when another way in is left', () => {
    expect(removePasswordQuestion(methods({ passkeys: 2 }))).toBe(
      'Remove your password? You’ll sign in with a passkey from then on.',
    )
    expect(removePasswordQuestion(methods({ passkeys: 1, google: true }))).toBe(
      'Remove your password? You’ll sign in with Google or a passkey from then on.',
    )
    expect(removePasswordQuestion(methods({ google: true }))).toBe(
      'Remove your password? You’ll sign in with Google from then on.',
    )
  })

  it('names what is left without the password', () => {
    expect(otherWaysInText(methods({ passkeys: 2 }))).toBe('a passkey')
    expect(otherWaysInText(methods({ google: true }))).toBe('Google')
    expect(otherWaysInText(methods({ passkeys: 1, google: true }))).toBe(
      'Google or a passkey',
    )
  })
})

function view(
  overrides: Omit<Partial<AccountSecurityView>, 'methods'> & {
    readonly methods?: Partial<AccountSignInMethods>
  },
): AccountSecurityView {
  const { methods: methodOverrides, ...rest } = overrides
  return {
    sessionCount: 1,
    freshSignIn: true,
    masterKeySignIn: true,
    ...rest,
    methods: methods(methodOverrides ?? {}),
  }
}

describe('the master key (ADR 0015, decision t)', () => {
  it('is what a change that needs it asks for: the password, else Google, else any recent sign-in', () => {
    expect(
      neededWayIn(methods({ passkeys: 1, google: true }), 'master-key'),
    ).toBe('password')
    expect(
      neededWayIn(
        methods({ password: false, passkeys: 1, google: true }),
        'master-key',
      ),
    ).toBe('google')
    expect(
      neededWayIn(methods({ password: false, passkeys: 2 }), 'master-key'),
    ).toBeNull()
    expect(neededWayIn(methods({}), 'fresh')).toBeNull()
  })

  it('needs a sign-in with the master key, not just a recent one, where there is a master key', () => {
    const passkeyThief = view({
      methods: { passkeys: 1 },
      freshSignIn: true,
      masterKeySignIn: false,
    })
    expect(signedInRecentlyFor(passkeyThief, 'master-key')).toBe(false)
    // Adding a passkey or linking Google still takes any recent sign-in.
    expect(signedInRecentlyFor(passkeyThief, 'fresh')).toBe(true)
    // An account with only passkeys has no master key: any recent sign-in.
    const onlyPasskeys = view({
      methods: { password: false, passkeys: 2 },
      masterKeySignIn: false,
    })
    expect(signedInRecentlyFor(onlyPasskeys, 'master-key')).toBe(true)
    expect(
      signedInRecentlyFor(
        { ...onlyPasskeys, freshSignIn: false },
        'master-key',
      ),
    ).toBe(false)
  })

  it('asks to sign in again with only the master key when the change needs it', () => {
    expect(
      signInAgainWays(methods({ passkeys: 1, google: true }), 'master-key'),
    ).toEqual({ hasPassword: true, hasPasskey: false, hasGoogle: false })
    expect(
      signInAgainWays(
        methods({ password: false, passkeys: 1, google: true }),
        'master-key',
      ),
    ).toEqual({ hasPassword: false, hasPasskey: false, hasGoogle: true })
    expect(
      signInAgainWays(methods({ passkeys: 1, google: true }), 'fresh'),
    ).toEqual({ hasPassword: true, hasPasskey: true, hasGoogle: true })
    expect(
      signInAgainWays(methods({ password: false, passkeys: 1 }), 'master-key'),
    ).toEqual({ hasPassword: false, hasPasskey: true, hasGoogle: false })
    // Still loading: the password, as before.
    expect(signInAgainWays(undefined, 'master-key')).toEqual({
      hasPassword: true,
      hasPasskey: false,
      hasGoogle: false,
    })
  })

  it('counts a sign-in again as the master key only when that is the way used', () => {
    const stale = view({
      methods: { passkeys: 1 },
      freshSignIn: false,
      masterKeySignIn: false,
    })
    expect(afterSigningInAgain(stale, 'password')).toMatchObject({
      freshSignIn: true,
      masterKeySignIn: true,
    })
    expect(afterSigningInAgain(stale, 'passkey')).toMatchObject({
      freshSignIn: true,
      masterKeySignIn: false,
    })
    const googleMaster = view({
      methods: { password: false, passkeys: 1, google: true },
      masterKeySignIn: true,
    })
    expect(afterSigningInAgain(googleMaster, 'passkey').masterKeySignIn).toBe(
      false,
    )
    expect(afterSigningInAgain(googleMaster, 'google').masterKeySignIn).toBe(
      true,
    )
  })

  it('offers Remove every passkey only where Google is the master key and works here', () => {
    const googleMaster = methods({ password: false, passkeys: 2, google: true })
    expect(canOfferRemovingEveryPasskey(googleMaster, true)).toBe(true)
    expect(canOfferRemovingEveryPasskey(googleMaster, false)).toBe(false)
    expect(
      canOfferRemovingEveryPasskey({ ...googleMaster, passkeys: 0 }, true),
    ).toBe(false)
    // With one passkey, its own Remove already does this (MK-UX-4).
    const onePasskey = { ...googleMaster, passkeys: 1 }
    expect(canOfferRemovingEveryPasskey(onePasskey, true)).toBe(false)
    expect(canOfferRemovingOnePasskey(onePasskey, true)).toBe(true)
    // With a password, the password change's box does it instead.
    expect(
      canOfferRemovingEveryPasskey(
        methods({ passkeys: 2, google: true }),
        true,
      ),
    ).toBe(false)
  })

  it('names only what the password change’s box would remove', () => {
    expect(removeOtherWaysInLabel(methods({ passkeys: 2, google: true }))).toBe(
      'Also remove every passkey and Google link',
    )
    expect(removeOtherWaysInLabel(methods({ passkeys: 1 }))).toBe(
      'Also remove every passkey',
    )
    expect(removeOtherWaysInLabel(methods({ google: true }))).toBe(
      'Also remove the Google link',
    )
    expect(removeOtherWaysInLabel(methods({}))).toBeNull()
  })
})

describe('the master-key review', () => {
  it('hides a passkey’s Remove until the account’s ways in have loaded, and for the only way in (X2)', () => {
    // A Google account whose security view has not loaded (or failed to):
    // the prompt could only guess a password it does not have.
    expect(canOfferRemovingOnePasskey(undefined, true)).toBe(false)
    expect(
      canOfferRemovingOnePasskey(
        methods({ password: false, passkeys: 2, google: true }),
        true,
      ),
    ).toBe(true)
    expect(
      canOfferRemovingOnePasskey(
        methods({ password: false, passkeys: 1 }),
        true,
      ),
    ).toBe(false)
    expect(canOfferRemovingOnePasskey(methods({ passkeys: 1 }), false)).toBe(
      true,
    )
  })

  it('focuses the prompt’s first real way in, and puts Cancel after Google when there is no password field (X6)', () => {
    expect(signInAgainLayout(true, true)).toEqual({
      focus: 'password',
      cancelLast: false,
    })
    expect(signInAgainLayout(false, true)).toEqual({
      focus: 'passkey',
      cancelLast: true,
    })
    // Only Google: its button lives in Google's frame, so the reason takes focus.
    expect(signInAgainLayout(false, false)).toEqual({
      focus: 'reason',
      cancelLast: true,
    })
  })
})
