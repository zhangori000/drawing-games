export function donationUrl(
  raw = process.env.NEXT_PUBLIC_DONATION_URL,
): string | null {
  const trimmed = raw?.trim()
  if (!trimmed) return null
  try {
    const url = new URL(trimmed)
    return url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}
