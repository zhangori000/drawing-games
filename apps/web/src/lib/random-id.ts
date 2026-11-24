const ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-'

export function randomId(length = 22): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(length))

  let id = ''
  for (const byte of bytes) id += ALPHABET[byte & 63]
  return id
}
