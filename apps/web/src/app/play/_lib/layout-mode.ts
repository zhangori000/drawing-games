export type PlayLayoutMode = 'stacked' | 'wide' | 'wide-short'

export const LANDSCAPE_PHONE_MAX_HEIGHT_PX = 559

export function playLayoutMode(
  width: number,
  height: number,
  coarsePointer: boolean,
): PlayLayoutMode {
  const wide =
    width >= 1024 || (coarsePointer && width >= 560 && width * 3 >= height * 4)
  if (!wide) return 'stacked'
  return height <= LANDSCAPE_PHONE_MAX_HEIGHT_PX ? 'wide-short' : 'wide'
}
