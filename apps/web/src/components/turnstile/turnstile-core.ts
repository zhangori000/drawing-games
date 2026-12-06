/**
 * Cloudflare Turnstile, the check that tells people from bots, without React.
 * Kept free of the DOM's globals so the loading and widget rules can be tested
 * in Node; use-turnstile.tsx connects it to the page.
 */

/** Loaded from Cloudflare directly: a proxied or cached copy breaks on updates. */
export const TURNSTILE_SCRIPT_URL =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

export const TURNSTILE_LOAD_TIMEOUT_MS = 15_000

/** Cloudflare's rule for the action label sent back to the server. */
const ACTION_PATTERN = /^[A-Za-z0-9_-]{1,32}$/

export type TurnstileWidgetId = string

export interface TurnstileRenderOptions {
  readonly sitekey: string
  readonly action: string
  readonly appearance: 'always' | 'execute' | 'interaction-only'
  readonly execution: 'render' | 'execute'
  readonly size: 'normal' | 'flexible' | 'compact'
  readonly theme: 'auto' | 'light' | 'dark'
  readonly 'refresh-expired': 'auto' | 'manual' | 'never'
  readonly 'response-field': boolean
  readonly callback: (token: string) => void
  readonly 'error-callback': (code: string) => void
  readonly 'expired-callback': () => void
  readonly 'timeout-callback': () => void
  readonly 'unsupported-callback': () => void
}

/** The part of window.turnstile this app uses. */
export interface TurnstileApi {
  render(
    container: HTMLElement,
    options: TurnstileRenderOptions,
  ): TurnstileWidgetId | undefined
  reset(widgetId: TurnstileWidgetId): void
  remove(widgetId: TurnstileWidgetId): void
}

/** The site key, or null while the owner has not created Turnstile keys. */
export function turnstileSiteKey(
  raw: string | undefined = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
): string | null {
  const key = raw?.trim()
  return key ? key : null
}

export function assertTurnstileAction(action: string): void {
  if (!ACTION_PATTERN.test(action)) {
    throw new Error(
      `A Turnstile action is 1 to 32 letters, digits, "_" or "-": "${action}"`,
    )
  }
}

export interface TurnstileScript {
  src: string
  async: boolean
  defer: boolean
  addEventListener(type: 'load' | 'error', listener: () => void): void
  remove(): void
}

/** What the loader needs from the browser, so tests can pass a fake. */
export interface TurnstileHost {
  currentApi(): TurnstileApi | undefined
  createScript(): TurnstileScript
  appendScript(script: TurnstileScript): void
  setTimeout(callback: () => void, ms: number): unknown
  clearTimeout(handle: unknown): void
}

/**
 * Returns a function that adds Cloudflare's script to the page once and
 * resolves with its API. Callers share one load; a failed or slow load is
 * removed so the next call can try again.
 */
export function createTurnstileLoader(
  host: TurnstileHost,
  timeoutMs: number = TURNSTILE_LOAD_TIMEOUT_MS,
): () => Promise<TurnstileApi> {
  let pending: Promise<TurnstileApi> | null = null

  return function load() {
    const ready = host.currentApi()
    if (ready) return Promise.resolve(ready)
    if (pending) return pending

    pending = new Promise<TurnstileApi>((resolve, reject) => {
      const script = host.createScript()
      let settled = false
      let timer: unknown = null

      const finish = (problem: string | null) => {
        if (settled) return
        settled = true
        host.clearTimeout(timer)
        const api = problem === null ? host.currentApi() : undefined
        if (api) {
          resolve(api)
          return
        }
        script.remove()
        pending = null
        reject(new Error(problem ?? 'Turnstile loaded without its API.'))
      }

      timer = host.setTimeout(
        () => finish('Turnstile took too long to load.'),
        timeoutMs,
      )
      script.addEventListener('load', () => finish(null))
      script.addEventListener('error', () =>
        finish('Turnstile could not load.'),
      )
      script.src = TURNSTILE_SCRIPT_URL
      script.async = true
      script.defer = true
      host.appendScript(script)
    })
    return pending
  }
}

export interface TurnstileWidgetSettings {
  readonly siteKey: string
  readonly action: string
  /** A fresh token, or null when the last one expired or was used. */
  readonly onToken: (token: string | null) => void
  readonly onError: () => void
}

export interface TurnstileHandle {
  /** Drops the current token and starts a new check. */
  reset(): void
  /** Takes the widget off the page; its callbacks stop. */
  remove(): void
}

/**
 * Draws one widget. "interaction-only" keeps it invisible unless Cloudflare
 * needs the person to click, so most people never see it.
 */
export function renderTurnstile(
  api: TurnstileApi,
  container: HTMLElement,
  settings: TurnstileWidgetSettings,
): TurnstileHandle {
  assertTurnstileAction(settings.action)
  let removed = false
  const tell = (token: string | null) => {
    if (!removed) settings.onToken(token)
  }
  const fail = () => {
    if (removed) return
    settings.onToken(null)
    settings.onError()
  }

  const widgetId = api.render(container, {
    sitekey: settings.siteKey,
    action: settings.action,
    appearance: 'interaction-only',
    execution: 'render',
    size: 'flexible',
    theme: 'auto',
    'refresh-expired': 'auto',
    // Tokens go in JSON bodies, not a hidden form field.
    'response-field': false,
    callback: (token) => tell(token),
    'error-callback': fail,
    'expired-callback': () => tell(null),
    'timeout-callback': () => tell(null),
    'unsupported-callback': fail,
  })

  return {
    reset() {
      if (removed) return
      tell(null)
      if (widgetId !== undefined) api.reset(widgetId)
    },
    remove() {
      if (removed) return
      removed = true
      if (widgetId !== undefined) api.remove(widgetId)
    },
  }
}

type TurnstileWindow = Window & { turnstile?: TurnstileApi }

function browserHost(): TurnstileHost {
  return {
    currentApi: () => (window as TurnstileWindow).turnstile,
    createScript: () => document.createElement('script'),
    appendScript: (script) => {
      document.head.append(script as HTMLScriptElement)
    },
    setTimeout: (callback, ms) => window.setTimeout(callback, ms),
    clearTimeout: (handle) => {
      if (typeof handle === 'number') window.clearTimeout(handle)
    },
  }
}

let browserLoader: (() => Promise<TurnstileApi>) | null = null

/** Loads Turnstile once per page, in the browser only. */
export function loadTurnstile(): Promise<TurnstileApi> {
  browserLoader ??= createTurnstileLoader(browserHost())
  return browserLoader()
}
