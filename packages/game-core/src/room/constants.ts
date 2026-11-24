import type { StrokeStyle } from '@drawing-games/drawing-model'

export const RECONNECT_GRACE_MS = 10_000
export const HOST_TRANSFER_AFTER_DISCONNECT_MS = 15_000
export const ABANDON_MATCH_WITHOUT_HUMANS_AFTER_MS = 60_000

export const MAX_STORED_MEMBERS_INCLUDING_LEFT = 64

export const MAX_DISPLAY_NAME_LENGTH = 24
export const FALLBACK_DISPLAY_NAME = 'Player'

export const GUESS_MAX_LENGTH = 60
export const GUESS_MIN_INTERVAL_MS = 400
export const MAX_GUESSES_PER_ROUND = 50
export const GUESS_FEED_LIMIT = 60

export const MAX_OPS_PER_BATCH = 64
export const MAX_POINTS_PER_APPEND = 128

export const USED_WORDS_CAP = 1000
export const RECENT_PACKS_CAP = 8

export const BOT_NAMES: readonly string[] = Object.freeze([
  'Maya',
  'Leo',
  'Nina',
  'Sam',
  'Zoe',
  'Omar',
  'Ivy',
  'Jack',
])

export const BOT_STROKE_STYLE: StrokeStyle = Object.freeze({
  color: '#181713',
  width: 0.012,
  opacity: 1,
})

export const SURRENDER_RULES = Object.freeze({
  enabled: true,
  minimumCompletedRounds: 0,
  minimumPointDeficit: 0,
})

export const SURRENDER_VOTE_WINDOW_MS = 15_000

export const SHOWDOWN_BOT_CARD_BUDGET_MS = 30_000
