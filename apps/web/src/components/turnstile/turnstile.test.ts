import { describe, expect, test, vi } from 'vitest'

import { ManualTimers } from '@/lib/testing/manual-timers'

import {
  TURNSTILE_LOAD_TIMEOUT_MS,
  TURNSTILE_SCRIPT_URL,
  assertTurnstileAction,
  createTurnstileLoader,
  renderTurnstile,
  turnstileSiteKey,
  type TurnstileApi,
  type TurnstileHost,
  type TurnstileRenderOptions,
  type TurnstileScript,
} from './turnstile-core'

class FakeScript implements TurnstileScript {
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

class FakeApi implements TurnstileApi {
  readonly rendered: TurnstileRenderOptions[] = []
  readonly resets: string[] = []
  readonly removals: string[] = []
  widgetId: string | undefined = 'widget-1'

  render(_container: HTMLElement, options: TurnstileRenderOptions) {
    this.rendered.push(options)
    return this.widgetId
  }

  reset(widgetId: string): void {
    this.resets.push(widgetId)
  }

  remove(widgetId: string): void {
    this.removals.push(widgetId)
  }

  get options(): TurnstileRenderOptions {
    const last = this.rendered.at(-1)
    if (!last) throw new Error('nothing rendered')
    return last
  }
}

function fakeHost() {
  const timers = new ManualTimers()
  const scripts: FakeScript[] = []
  const appended: FakeScript[] = []
  let api: TurnstileApi | undefined
  const host: TurnstileHost = {
    currentApi: () => api,
    createScript: () => {
      const script = new FakeScript()
      scripts.push(script)
      return script
    },
    appendScript: (script) => appended.push(script as FakeScript),
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout,
  }
  return {
    host,
    timers,
    scripts,
    appended,
    setApi: (next: TurnstileApi | undefined) => {
      api = next
    },
  }
}

const CONTAINER = {} as HTMLElement

describe('the site key', () => {
  test('is off while unset or blank', () => {
    expect(turnstileSiteKey(undefined)).toBeNull()
    expect(turnstileSiteKey('')).toBeNull()
    expect(turnstileSiteKey('   ')).toBeNull()
  })

  test('is trimmed when set', () => {
    expect(turnstileSiteKey(' 0x4AAAAAAA ')).toBe('0x4AAAAAAA')
  })
})

test('actions follow Cloudflare’s rule of 1 to 32 letters, digits, _ or -', () => {
  expect(() => assertTurnstileAction('signup')).not.toThrow()
  expect(() => assertTurnstileAction('share_pack-2')).not.toThrow()
  expect(() => assertTurnstileAction('')).toThrow()
  expect(() => assertTurnstileAction('sign up')).toThrow()
  expect(() => assertTurnstileAction('a'.repeat(33))).toThrow()
})

describe('loading the script', () => {
  test('adds one explicit-render script and resolves with the API when it loads', async () => {
    const { host, appended, setApi } = fakeHost()
    const load = createTurnstileLoader(host)

    const first = load()
    const second = load()
    expect(second).toBe(first)
    expect(appended).toHaveLength(1)
    expect(appended[0]?.src).toBe(TURNSTILE_SCRIPT_URL)
    expect(TURNSTILE_SCRIPT_URL).toContain('render=explicit')
    expect(appended[0]?.async).toBe(true)

    const api = new FakeApi()
    setApi(api)
    appended[0]?.fire('load')
    await expect(first).resolves.toBe(api)
    await expect(load()).resolves.toBe(api)
    expect(appended).toHaveLength(1)
  })

  test('uses an API that is already on the page without adding a script', async () => {
    const { host, appended, setApi } = fakeHost()
    const api = new FakeApi()
    setApi(api)
    await expect(createTurnstileLoader(host)()).resolves.toBe(api)
    expect(appended).toHaveLength(0)
  })

  test('a failed load is removed so the next try adds a new script', async () => {
    const { host, appended, setApi } = fakeHost()
    const load = createTurnstileLoader(host)

    const failed = load()
    appended[0]?.fire('error')
    await expect(failed).rejects.toThrow(/could not load/)
    expect(appended[0]?.removed).toBe(true)

    const retry = load()
    expect(appended).toHaveLength(2)
    const api = new FakeApi()
    setApi(api)
    appended[1]?.fire('load')
    await expect(retry).resolves.toBe(api)
  })

  test('a script that loads without the API counts as a failure', async () => {
    const { host, appended } = fakeHost()
    const load = createTurnstileLoader(host)
    const result = load()
    appended[0]?.fire('load')
    await expect(result).rejects.toThrow(/without its API/)
  })

  test('a load that hangs gives up after the timeout', async () => {
    const { host, appended, timers } = fakeHost()
    const load = createTurnstileLoader(host)
    const result = load()

    timers.advance(TURNSTILE_LOAD_TIMEOUT_MS - 1)
    expect(appended[0]?.removed).toBe(false)
    timers.advance(1)
    await expect(result).rejects.toThrow(/too long/)
    expect(appended[0]?.removed).toBe(true)
    expect(timers.pending).toBe(0)
  })
})

describe('the widget', () => {
  function render(api = new FakeApi()) {
    const onToken = vi.fn<(token: string | null) => void>()
    const onError = vi.fn<() => void>()
    const handle = renderTurnstile(api, CONTAINER, {
      siteKey: 'site-key',
      action: 'signup',
      onToken,
      onError,
    })
    return { api, handle, onToken, onError }
  }

  test('stays out of sight unless the person has to click', () => {
    const { api } = render()
    expect(api.options).toMatchObject({
      sitekey: 'site-key',
      action: 'signup',
      appearance: 'interaction-only',
      execution: 'render',
      'refresh-expired': 'auto',
      'response-field': false,
    })
  })

  test('passes each fresh token on and clears it when it expires or times out', () => {
    const { api, onToken } = render()
    api.options.callback('token-1')
    api.options['expired-callback']()
    api.options.callback('token-2')
    api.options['timeout-callback']()
    expect(onToken.mock.calls).toEqual([
      ['token-1'],
      [null],
      ['token-2'],
      [null],
    ])
  })

  test('an error or an unsupported browser clears the token and reports it', () => {
    const { api, onToken, onError } = render()
    api.options.callback('token-1')
    api.options['error-callback']('300030')
    api.options['unsupported-callback']()
    expect(onToken.mock.calls.at(-1)).toEqual([null])
    expect(onError).toHaveBeenCalledTimes(2)
  })

  test('reset drops the used token and asks Cloudflare for a new one', () => {
    const { api, handle, onToken } = render()
    api.options.callback('token-1')
    handle.reset()
    expect(onToken.mock.calls.at(-1)).toEqual([null])
    expect(api.resets).toEqual(['widget-1'])
  })

  test('after remove, the widget is gone and late callbacks are ignored', () => {
    const { api, handle, onToken } = render()
    handle.remove()
    handle.remove()
    api.options.callback('late-token')
    handle.reset()
    expect(api.removals).toEqual(['widget-1'])
    expect(api.resets).toEqual([])
    expect(onToken).not.toHaveBeenCalled()
  })

  test('a widget Cloudflare could not draw is never reset or removed by id', () => {
    const api = new FakeApi()
    api.widgetId = undefined
    const { handle } = render(api)
    handle.reset()
    handle.remove()
    expect(api.resets).toEqual([])
    expect(api.removals).toEqual([])
  })

  test('refuses an action the server could not match', () => {
    expect(() =>
      renderTurnstile(new FakeApi(), CONTAINER, {
        siteKey: 'site-key',
        action: 'sign up!',
        onToken: () => undefined,
        onError: () => undefined,
      }),
    ).toThrow()
  })
})
