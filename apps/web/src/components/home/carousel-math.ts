export function clampIndex(index: number, count: number): number {
  if (count <= 0 || !Number.isFinite(index)) return 0
  return Math.min(count - 1, Math.max(0, Math.round(index)))
}

export function indexFromScroll(
  scrollLeft: number,
  slideWidth: number,
  count: number,
): number {
  if (slideWidth <= 0) return 0
  return clampIndex(Math.abs(scrollLeft) / slideWidth, count)
}

export function slideLabel(index: number, count: number): string {
  return `${index + 1} of ${count}`
}

export function indexAfterKey(
  key: string,
  index: number,
  count: number,
): number | null {
  switch (key) {
    case 'ArrowLeft':
      return clampIndex(index - 1, count)
    case 'ArrowRight':
      return clampIndex(index + 1, count)
    case 'Home':
      return 0
    case 'End':
      return clampIndex(count - 1, count)
    default:
      return null
  }
}
