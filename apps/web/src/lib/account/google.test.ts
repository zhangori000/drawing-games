import { beforeEach, describe, expect, test } from 'vitest'

import { ManualTimers } from '../testing/manual-timers'
import {
  installMemoryStorage,
  type MemoryStorage,
} from '../testing/memory-storage'
import {
  GOOGLE_BUTTON_ELSEWHERE,
  GOOGLE_BUTTON_MAX_WIDTH,
  GOOGLE_BUTTON_MIN_WIDTH,
  GOOGLE_LOAD_TIMEOUT_MS,
  GOOGLE_PRIVACY_LINE,
  GOOGLE_SCRIPT_URL,
  GOOGLE_UNAVAILABLE,
  createGoogleButtonRegistry,
  createGoogleLoader,
  currentGoogleNonce,
  forgetGoogleNonce,
  googleButtonWidth,
  googleClientId,
  googleNonceHash,
  newGoogleNonce,
  type GoogleHost,
  type GoogleIdApi,
  type GoogleScript,
} from './google'

describe('the Google client id', () => {
  test('is off while the variable is unset or blank', () => {
    expect(googleClientId(undefined)).toBeNull()
    expect(googleClientId('')).toBeNull()
    expect(googleClientId('   ')).toBeNull()
  })

  test('is the trimmed id once the owner sets it', () => {
    expect(googleClientId(' abc.apps.googleusercontent.com\n')).toBe(
      'abc.apps.googleusercontent.com',
    )
  })
})

describe('the nonce', () => {
  let session: MemoryStorage

  beforeEach(() => {
    session = installMemoryStorage().session
  })

  test('is 32 random bytes in base64url', () => {
    const nonce = newGoogleNonce()
    expect(nonce).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(newGoogleNonce()).not.toBe(nonce)
    expect(newGoogleNonce((bytes) => bytes.fill(255))).toBe(
      `${'_'.repeat(42)}8`,
    )
  })

  test('reaches Google only as its SHA-256, the way the server checks it', async () => {
    // SHA-256 of "abc", a published test vector, in base64url.
    expect(await googleNonceHash('abc')).toBe(
      'ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0',
    )
  })

  test('stays the same in this tab until a sign-in uses it', () => {
    const first = currentGoogleNonce()
    expect(session.getItem('dual-draw:google-nonce')).toBe(first)
    expect(currentGoogleNonce()).toBe(first)

    forgetGoogleNonce()
    const second = currentGoogleNonce()
    expect(second).not.toBe(first)
    expect(session.getItem('dual-draw:google-nonce')).toBe(second)
  })

  test('replaces a kept value that is not a nonce', () => {
    session.setItem('dual-draw:google-nonce', 'short')
    expect(currentGoogleNonce(() => 'n'.repeat(43))).toBe('n'.repeat(43))
  })
})

describe('Google’s button', () => {
  test('fits the space it has, within the widths Google draws', () => {
    expect(googleButtonWidth(120)).toBe(GOOGLE_BUTTON_MIN_WIDTH)
    expect(googleButtonWidth(320.4)).toBe(320)
    expect(googleButtonWidth(900)).toBe(GOOGLE_BUTTON_MAX_WIDTH)
    expect(googleButtonWidth(Number.NaN)).toBe(GOOGLE_BUTTON_MAX_WIDTH)
  })

  test('says in one plain line what Google shares and what is kept', () => {
    expect(GOOGLE_PRIVACY_LINE).toBe(
      'Google only tells us it’s you. We keep Google’s account number, not your email.',
    )
  })

  test('tells the player to reload when Google’s script could not load, since nothing tries again', () => {
    expect(GOOGLE_UNAVAILABLE).toBe(
      'Couldn’t load Sign in with Google. Reload the page to try again.',
    )
  })
})

describe('Google buttons on one page', () => {
  test('lets only the newest one be live, since Google calls back only the last one set up', () => {
    const buttons = createGoogleButtonRegistry()
    expect(buttons.live()).toBeNull()

    const releaseSignOut = buttons.claim('sign-out-others')
    expect(buttons.live()).toBe('sign-out-others')
    const releaseUnlink = buttons.claim('unlink-google')
    expect(buttons.live()).toBe('unlink-google')

    // Cancelling the newer form hands Google back to the one still open.
    releaseUnlink()
    expect(buttons.live()).toBe('sign-out-others')
    releaseSignOut()
    expect(buttons.live()).toBeNull()
  })

  test('hands Google back to the newest form left when an older one closes first', () => {
    const buttons = createGoogleButtonRegistry()
    const releaseFirst = buttons.claim('first')
    buttons.claim('second')
    const releaseThird = buttons.claim('third')

    releaseFirst()
    expect(buttons.live()).toBe('third')
    releaseThird()
    expect(buttons.live()).toBe('second')
    // Giving up twice changes nothing.
    releaseThird()
    expect(buttons.live()).toBe('second')
  })

  test('tells the forms that listen whenever the live button changes', () => {
    const buttons = createGoogleButtonRegistry()
    const seen: Array<string | null> = []
    const stop = buttons.subscribe(() => seen.push(buttons.live()))

    const release = buttons.claim('a')
    buttons.claim('b')
    release()
    stop()
    buttons.claim('c')

    expect(seen).toEqual(['a', 'b', 'b'])
  })

  test('says why a button stepped aside, in plain words', () => {
    expect(GOOGLE_BUTTON_ELSEWHERE).toBe(
      'To use Google here, finish or cancel the other sign-in on this page first.',
    )
  })
})

class FakeScript implements GoogleScript {
  src = ''
  async = false
  defer = false
  removed = false
  private readonly listeners = new Map<string, Array<() => void>>()

  addEventListener(type: 'load' | 'error', listener: () => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener])
  }

  remove(): void {
    this.removed = true
  }

  fire(type: 'load' | 'error'): void {
    for (const listener of this.listeners.get(type) ?? []) listener()
  }
}

const FAKE_API: GoogleIdApi = {
  initialize: () => undefined,
  renderButton: () => undefined,
  cancel: () => undefined,
}

function fakeHost() {
  const timers = new ManualTimers()
  const scripts: FakeScript[] = []
  let api: GoogleIdApi | undefined
  const host: GoogleHost = {
    currentApi: () => api,
    createScript: () => {
      const script = new FakeScript()
      scripts.push(script)
      return script
    },
    appendScript: () => undefined,
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout,
  }
  return {
    host,
    timers,
    scripts,
    provideApi: () => {
      api = FAKE_API
    },
  }
}

describe('loading Google’s script', () => {
  test('adds Google’s own script once and shares the load', async () => {
    const page = fakeHost()
    const load = createGoogleLoader(page.host)
    const first = load()
    const second = load()
    expect(page.scripts).toHaveLength(1)
    expect(page.scripts[0]?.src).toBe(GOOGLE_SCRIPT_URL)
    expect(page.scripts[0]?.async).toBe(true)

    page.provideApi()
    page.scripts[0]?.fire('load')
    expect(await first).toBe(FAKE_API)
    expect(await second).toBe(FAKE_API)
    expect(await load()).toBe(FAKE_API)
    expect(page.scripts).toHaveLength(1)
  })

  test('removes a script that failed, so the next try starts again', async () => {
    const page = fakeHost()
    const load = createGoogleLoader(page.host)
    const failed = load()
    page.scripts[0]?.fire('error')
    await expect(failed).rejects.toThrow('could not load')
    expect(page.scripts[0]?.removed).toBe(true)

    const retry = load()
    expect(page.scripts).toHaveLength(2)
    page.provideApi()
    page.scripts[1]?.fire('load')
    expect(await retry).toBe(FAKE_API)
  })

  test('gives up on a slow script, and on one that loads without the API', async () => {
    const page = fakeHost()
    const load = createGoogleLoader(page.host)
    const slow = load()
    page.timers.advance(GOOGLE_LOAD_TIMEOUT_MS)
    await expect(slow).rejects.toThrow('too long')

    const empty = load()
    page.scripts[1]?.fire('load')
    await expect(empty).rejects.toThrow('without its API')
    expect(page.scripts[1]?.removed).toBe(true)
  })
})
