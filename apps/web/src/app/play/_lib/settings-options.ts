import {
  ROOM_SETTINGS_LIMITS,
  type CustomWordsMode,
  type DifficultyMix,
  type OpponentDraftVisibility,
  type RoomSettings,
  type WordLengthMode,
} from '@drawing-games/game-core'

/** Choices and copy for every lobby setting, derived from the room limits. */

export interface Choice<T> {
  readonly value: T
  readonly label: string
  readonly description?: string
}

export interface StepperSpec {
  readonly min: number
  readonly max: number
  readonly step: number
}

function range(min: number, max: number, step = 1): number[] {
  const values: number[] = []
  for (let value = min; value <= max; value += step) values.push(value)
  return values
}

const limits = ROOM_SETTINGS_LIMITS

export const ROUND_CHOICES = range(
  limits.rounds.min,
  limits.rounds.max,
  limits.rounds.step,
)
export const DRAWING_SECONDS_CHOICES: readonly number[] = limits.drawingSeconds
export const WORD_CHOICE_COUNT_CHOICES = range(
  limits.wordChoiceCount.min,
  limits.wordChoiceCount.max,
)
export const REPLACEMENT_CHOICES = range(
  limits.replacementsPerDrawer.min,
  limits.replacementsPerDrawer.max,
)
export const SHOWDOWN_SECONDS_CHOICES: readonly number[] =
  limits.showdownSeconds

export const WORD_DRAFT_STEPPER: StepperSpec = {
  ...limits.wordDraftSeconds,
  step: 5,
}
export const RESULTS_STEPPER: StepperSpec = {
  ...limits.roundResultsSeconds,
  step: 2,
}
export const HINT_UNLOCK_STEPPER: StepperSpec = {
  ...limits.hintUnlockSeconds,
  step: 10,
}
export const HINT_COST_STEPPER: StepperSpec = { ...limits.hintCost, step: 50 }

export const DIFFICULTY_MIX_CHOICES: readonly Choice<DifficultyMix>[] = [
  {
    value: 'balanced',
    label: 'Balanced',
    description: 'The drawer chooses from an easy, a medium and a hard word.',
  },
  {
    value: 'easy',
    label: 'Easy',
    description: 'Mostly easy words. Great for kids and warm-ups.',
  },
  {
    value: 'mixed',
    label: 'Mixed',
    description: 'Words of any difficulty, picked at random.',
  },
  {
    value: 'hard',
    label: 'Hard',
    description: 'Mostly hard words, which score bigger bonuses.',
  },
]

export const WORD_LENGTH_CHOICES: readonly Choice<WordLengthMode>[] = [
  {
    value: 'hidden-vote',
    label: 'After a team vote',
    description:
      'Guessers can vote to see a blank for each letter. It costs their team points.',
  },
  {
    value: 'shown',
    label: 'From the start',
    description: 'Guessers see a blank for each letter right away, for free.',
  },
  {
    value: 'hidden',
    label: 'Never',
    description: 'Guessers never see how many letters the word has.',
  },
]

export const VISIBILITY_CHOICES: readonly Choice<OpponentDraftVisibility>[] = [
  {
    value: 'actions-only',
    label: 'Only swaps',
    description: 'The other team only sees when a word is swapped, and why.',
  },
  {
    value: 'options-and-actions',
    label: 'Words and swaps',
    description:
      'The other team also sees the words on offer, but never which one is picked. This turns off hints for guessers.',
  },
  {
    value: 'hidden',
    label: 'Nothing',
    description: 'The other team sees nothing until drawing starts.',
  },
]

/**
 * Why the hints for guessers are off while the other team sees the words on
 * offer (game-core's `ownWordCluesAllowed` is the rule).
 */
export const CLUES_OFF_WITH_CARDS =
  'Hints are off because the other team can see the words on offer: one hint plus that list would give the word away.'

export const CUSTOM_MODE_LABELS: Readonly<Record<CustomWordsMode, string>> = {
  mix: 'Mixed into the packs',
  only: 'Only my words',
}

/** Moves one step, snapping to the grid and staying within the limits. */
export function stepValue(
  value: number,
  spec: StepperSpec,
  direction: -1 | 1,
): number {
  const snapped =
    direction > 0
      ? Math.floor(value / spec.step) * spec.step + spec.step
      : Math.ceil(value / spec.step) * spec.step - spec.step
  return Math.min(spec.max, Math.max(spec.min, snapped))
}

/** "Use only my words" needs two full drafts' worth of custom words. */
export function minimumCustomWordsForOnly(wordChoiceCount: number): number {
  return wordChoiceCount * 2
}

export type PackToggle =
  { readonly packIds: readonly string[] } | { readonly refused: string }

/**
 * The packs after the host taps one, or why the tap is refused. The room
 * needs a pack on unless it plays only custom words and has two drafts'
 * worth (game-core's settings rule), so switching off the last pack is
 * refused here rather than sent: quick taps go out as one patch, and a
 * refused patch would undo every tap in it.
 */
export function togglePackIds(
  settings: PackSettings,
  packId: string,
): PackToggle {
  return setPacksEnabled(settings, [packId], !settings.packIds.includes(packId))
}

type PackSettings = Pick<
  RoomSettings,
  'packIds' | 'customWords' | 'customWordsMode' | 'wordChoiceCount'
>

/**
 * The packs after the host switches a whole category (every one of
 * `packIds`) on or off, or why that is refused: the same last-pack rule as
 * `togglePackIds`. Packs already in the wanted state keep their place.
 */
export function setPacksEnabled(
  settings: PackSettings,
  packIds: readonly string[],
  on: boolean,
): PackToggle {
  if (on) {
    const added = packIds.filter((id) => !settings.packIds.includes(id))
    return { packIds: [...settings.packIds, ...added] }
  }
  const remaining = settings.packIds.filter((id) => !packIds.includes(id))
  const needed = minimumCustomWordsForOnly(settings.wordChoiceCount)
  const customOnlyIsEnough =
    settings.customWordsMode === 'only' && settings.customWords.length >= needed
  if (remaining.length === 0 && !customOnlyIsEnough) {
    return {
      refused: `Keep at least one word pack on, or use only your own words (at least ${needed}).`,
    }
  }
  return { packIds: remaining }
}
