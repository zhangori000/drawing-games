/**
 * Security headers sent with every page, set from next.config.ts.
 *
 * Why the script policy still allows inline scripts: Next.js writes small
 * inline scripts into every page (the data React needs to start up), and the
 * root layout has one more that sets the colour theme before first paint. The
 * strict alternative is a nonce, a fresh random value per request, but Next.js
 * can only add a nonce while rendering a page on request, so every page would
 * become dynamic: no static pages, no CDN caching, slower first loads. Hashes
 * do not help either, because a hash in script-src makes browsers ignore
 * 'unsafe-inline' and Next's inline scripts change from page to page.
 *
 * So this policy keeps static rendering and accepts 'unsafe-inline' for
 * scripts. The rest is locked down so an injected script has little to work
 * with: scripts load only from this site, Cloudflare Turnstile and Google
 * sign-in; network calls go only to this site, the game server and those two
 * services; no plugins, no <base> tricks, forms post only here, and no other
 * site may frame these pages. React escapes player text, so no known bug lets
 * a script in today.
 */

export interface SecurityHeaderOptions {
  /** True under `next dev`, which needs eval and a hot-reload WebSocket. */
  readonly development: boolean
  /** NEXT_PUBLIC_REALTIME_URL, the game server's address. */
  readonly realtimeUrl: string | undefined
}

export interface HeaderEntry {
  readonly key: string
  readonly value: string
}

const TURNSTILE = 'https://challenges.cloudflare.com'
const GOOGLE_SIGN_IN = 'https://accounts.google.com/gsi/'

/**
 * Without NEXT_PUBLIC_REALTIME_URL the browser talks to port 8787 on whatever
 * host served the page (see realtimeBaseUrl), so a phone on the same Wi-Fi
 * works in development. The policy has to allow the same thing.
 */
const LOCAL_REALTIME_FALLBACK = [
  'http://*:8787',
  'https://*:8787',
  'ws://*:8787',
  'wss://*:8787',
]

/** The game server's HTTP origin and its WebSocket twin. */
export function realtimeOrigins(realtimeUrl: string | undefined): string[] {
  const configured = realtimeUrl?.trim()
  if (!configured) return [...LOCAL_REALTIME_FALLBACK]
  let url: URL
  try {
    url = new URL(configured)
  } catch {
    throw new Error(
      `NEXT_PUBLIC_REALTIME_URL is not a valid address: ${configured}`,
    )
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(
      `NEXT_PUBLIC_REALTIME_URL must start with https:// or http://: ${configured}`,
    )
  }
  const socketScheme = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return [url.origin, `${socketScheme}//${url.host}`]
}

export function contentSecurityPolicy(options: SecurityHeaderOptions): string {
  const { development } = options
  const directives: Record<string, readonly string[]> = {
    'default-src': ["'self'"],
    'script-src': [
      "'self'",
      "'unsafe-inline'",
      // React uses eval in development only, to show server error stacks.
      ...(development ? ["'unsafe-eval'"] : []),
      TURNSTILE,
      GOOGLE_SIGN_IN,
    ],
    'style-src': ["'self'", "'unsafe-inline'", GOOGLE_SIGN_IN],
    'img-src': ["'self'", 'data:', 'blob:'],
    'font-src': ["'self'"],
    'connect-src': [
      "'self'",
      ...realtimeOrigins(options.realtimeUrl),
      TURNSTILE,
      GOOGLE_SIGN_IN,
      // Hot reload uses a WebSocket back to the dev server, which may be
      // opened by its LAN address from a phone. Some browsers do not count
      // ws:// as 'self', so development allows WebSockets broadly.
      ...(development ? ['ws:', 'wss:'] : []),
    ],
    'frame-src': [TURNSTILE, GOOGLE_SIGN_IN],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  }
  return Object.entries(directives)
    .map(([name, sources]) => `${name} ${sources.join(' ')}`)
    .join('; ')
}

/** Camera, microphone and location stay off; passkeys work on this site. */
export const PERMISSIONS_POLICY = [
  'camera=()',
  'microphone=()',
  'geolocation=()',
  'publickey-credentials-create=(self)',
  'publickey-credentials-get=(self)',
].join(', ')

export function securityHeaders(options: SecurityHeaderOptions): HeaderEntry[] {
  return [
    { key: 'Content-Security-Policy', value: contentSecurityPolicy(options) },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    // Older browsers ignore frame-ancestors; this says the same to them.
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Permissions-Policy', value: PERMISSIONS_POLICY },
  ]
}
