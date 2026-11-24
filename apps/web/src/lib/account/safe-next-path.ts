const SENTINEL_ORIGIN = 'http://local.invalid'

const UNSAFE_CHARACTERS = /[\u0000-\u001F\u007F\s\\]/u
const ENCODED_SEPARATOR = /%(?:2f|5c)/iu

export function safeNextPath(
  value: string | readonly string[] | undefined | null,
): string | null {
  const next = typeof value === 'string' ? value : value?.[0]
  if (!next || !next.startsWith('/') || next.startsWith('//')) return null
  if (UNSAFE_CHARACTERS.test(next) || ENCODED_SEPARATOR.test(next)) return null

  let url: URL
  try {
    url = new URL(next, SENTINEL_ORIGIN)
  } catch {
    return null
  }
  if (url.origin !== SENTINEL_ORIGIN) return null

  const path = `${url.pathname}${url.search}${url.hash}`
  if (!path.startsWith('/') || path.startsWith('//')) return null
  if (url.pathname.startsWith('/account')) return null
  return path
}
