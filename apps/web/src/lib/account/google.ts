/**
 * Sign in with Google (ADR 0015), without React: the client id, the nonce,
 * and loading Google's script. Kept free of the DOM's globals where it can
 * be, so the rules can be tested in Node; google-button.tsx puts it on the
 * page.
 */

import { readString, removeKey, writeString } from '../browser-storage'

/** Google Identity Services, loaded from Google directly. */
export const GOOGLE_SCRIPT_URL = 'https://accounts.google.com/gsi/client'

export const GOOGLE_LOAD_TIMEOUT_MS = 15_000

/** Under every Google button, in plain words. */
export const GOOGLE_PRIVACY_LINE =
  'Google only tells us it’s you. We keep Google’s account number, not your email.'

/** Nothing tries again by itself, so the line says what will. */
export const GOOGLE_UNAVAILABLE =
  'Couldn’t load Sign in with Google. Reload the page to try again.'

/** Where a Google button steps aside for a newer one on the same page. */
export const GOOGLE_BUTTON_ELSEWHERE =
  'To use Google here, finish or cancel the other sign-in on this page first.'

/** Google draws its button between these widths, in pixels. */
export const GOOGLE_BUTTON_MIN_WIDTH = 200
export const GOOGLE_BUTTON_MAX_WIDTH = 400

const NONCE_KEY = 'dual-draw:google-nonce'
const NONCE_BYTES = 32
const NONCE_PATTERN = /^[A-Za-z0-9_-]{22,128}$/

/**
 * The OAuth client id, or null while the owner has not set
 * NEXT_PUBLIC_GOOGLE_CLIENT_ID. Without it no Google button shows.
 */
export function googleClientId(
  raw: string | undefined = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
): string | null {
  const id = raw?.trim()
  return id ? id : null
}

/** Clamps the space a button has to the widths Google draws. */
export function googleButtonWidth(available: number): number {
  if (!Number.isFinite(available)) return GOOGLE_BUTTON_MAX_WIDTH
  return Math.round(
    Math.min(
      GOOGLE_BUTTON_MAX_WIDTH,
      Math.max(GOOGLE_BUTTON_MIN_WIDTH, available),
    ),
  )
}

function base64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** 32 random bytes, base64url: what this browser keeps and later sends to the server. */
export function newGoogleNonce(
  random: (bytes: Uint8Array) => Uint8Array = (bytes) =>
    crypto.getRandomValues(bytes),
): string {
  return base64Url(random(new Uint8Array(NONCE_BYTES)))
}

/**
 * What Google is given: the nonce's SHA-256, base64url. Google puts it in the
 * token; the server hashes the nonce the browser sends and compares, so a
 * copied token alone is not enough to sign in.
 */
export async function googleNonceHash(nonce: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(nonce),
  )
  return base64Url(new Uint8Array(digest))
}

/**
 * The nonce for this tab: the one kept in sessionStorage, or a new one kept
 * there. It stays until a sign-in uses it.
 */
export function currentGoogleNonce(
  make: () => string = newGoogleNonce,
): string {
  const kept = readString('session', NONCE_KEY)
  if (kept !== null && NONCE_PATTERN.test(kept)) return kept
  const made = make()
  writeString('session', NONCE_KEY, made)
  return made
}

/** Called once a token was handed over, so the next button gets a new nonce. */
export function forgetGoogleNonce(): void {
  removeKey('session', NONCE_KEY)
}

/**
 * Google's script keeps one sign-in callback per page: whichever button is
 * pressed, the callback of the last one set up gets the token. So only one
 * Google button is live at a time, the newest one shown. Older ones step
 * aside until it goes, and a press always reaches the form it was made in.
 */
export interface GoogleButtonRegistry {
  /** Makes this button the live one; returns the call that gives it up. */
  claim(id: string): () => void
  /** The live button's id, or null while none is shown. */
  live(): string | null
  /** For useSyncExternalStore: calls `listener` whenever the live one changes. */
  subscribe(listener: () => void): () => void
}

export function createGoogleButtonRegistry(): GoogleButtonRegistry {
  let shown: readonly string[] = []
  const listeners = new Set<() => void>()
  const change = (next: readonly string[]) => {
    shown = next
    for (const listener of [...listeners]) listener()
  }
  return {
    claim(id) {
      change([...shown.filter((other) => other !== id), id])
      return () => change(shown.filter((other) => other !== id))
    },
    live: () => shown[shown.length - 1] ?? null,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

/** The Google buttons on this page. */
export const googleButtons = createGoogleButtonRegistry()

/** What Google's button hands back: the ID token, and how it was chosen. */
export interface GoogleCredentialResponse {
  readonly credential?: string
  readonly select_by?: string
}

export interface GoogleIdConfiguration {
  readonly client_id: string
  readonly callback: (response: GoogleCredentialResponse) => void
  readonly nonce: string
  readonly context: 'signin' | 'signup' | 'use'
  readonly ux_mode: 'popup'
  readonly auto_select: false
}

export type GoogleButtonText = 'signin_with' | 'signup_with' | 'continue_with'

export interface GoogleButtonConfiguration {
  readonly type: 'standard'
  readonly theme: 'outline' | 'filled_black'
  readonly size: 'large'
  readonly text: GoogleButtonText
  readonly shape: 'pill'
  readonly logo_alignment: 'left'
  readonly width: number
}

/** The part of window.google.accounts.id this app uses. */
export interface GoogleIdApi {
  initialize(configuration: GoogleIdConfiguration): void
  renderButton(parent: HTMLElement, options: GoogleButtonConfiguration): void
  cancel(): void
}

export interface GoogleScript {
  src: string
  async: boolean
  defer: boolean
  addEventListener(type: 'load' | 'error', listener: () => void): void
  remove(): void
}

/** What the loader needs from the browser, so tests can pass a fake. */
export interface GoogleHost {
  currentApi(): GoogleIdApi | undefined
  createScript(): GoogleScript
  appendScript(script: GoogleScript): void
  setTimeout(callback: () => void, ms: number): unknown
  clearTimeout(handle: unknown): void
}

/**
 * Returns a function that adds Google's script to the page once and resolves
 * with its API. Callers share one load; a failed or slow load is removed so
 * the next call can try again.
 */
export function createGoogleLoader(
  host: GoogleHost,
  timeoutMs: number = GOOGLE_LOAD_TIMEOUT_MS,
): () => Promise<GoogleIdApi> {
  let pending: Promise<GoogleIdApi> | null = null

  return function load() {
    const ready = host.currentApi()
    if (ready) return Promise.resolve(ready)
    if (pending) return pending

    pending = new Promise<GoogleIdApi>((resolve, reject) => {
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
        reject(new Error(problem ?? 'Google’s script loaded without its API.'))
      }

      timer = host.setTimeout(
        () => finish('Google’s script took too long to load.'),
        timeoutMs,
      )
      script.addEventListener('load', () => finish(null))
      script.addEventListener('error', () =>
        finish('Google’s script could not load.'),
      )
      script.src = GOOGLE_SCRIPT_URL
      script.async = true
      script.defer = true
      host.appendScript(script)
    })
    return pending
  }
}

interface WindowWithGoogle {
  google?: { accounts?: { id?: GoogleIdApi } }
}

let browserLoader: (() => Promise<GoogleIdApi>) | null = null

/** Loads Google's script in this browser, once per page. */
export function loadGoogle(): Promise<GoogleIdApi> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Google sign-in runs only in a browser.'))
  }
  browserLoader ??= createGoogleLoader({
    currentApi: () => (window as WindowWithGoogle).google?.accounts?.id,
    createScript: () => document.createElement('script'),
    appendScript: (script) =>
      document.head.appendChild(script as HTMLScriptElement),
    setTimeout: (callback, ms) => window.setTimeout(callback, ms),
    clearTimeout: (handle) => window.clearTimeout(handle as number | undefined),
  })
  return browserLoader()
}
