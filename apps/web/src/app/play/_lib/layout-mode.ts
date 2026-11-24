export type PlayLayoutMode = 'stacked' | 'wide' | 'wide-short'

export const SHORT_LAYOUT_MAX_HEIGHT = 559

export function playLayoutMode(
  width: number,
  height: number,
  coarsePointer: boolean,
): PlayLayoutMode {
  const wide =
    width >= 1024 || (coarsePointer && width >= 560 && width * 3 >= height * 4)
  if (!wide) return 'stacked'
  return height <= SHORT_LAYOUT_MAX_HEIGHT ? 'wide-short' : 'wide'
}
