'use client'

import {
  DEFAULT_FRENZY_SECONDS,
  DEFAULT_ROOM_SETTINGS,
  effectiveHintUnlockSeconds,
  ownWordCluesAllowed,
  roundModesOf,
  type RoomSettings,
  type RoundMode,
} from '@drawing-games/game-core'
import type { ReactNode } from 'react'

import { plural } from '@/lib/plural'

import { formatSeconds } from '../../_lib/format'
import {
  CLUES_OFF_WITH_CARDS,
  DIFFICULTY_MIX_CHOICES,
  DRAWING_SECONDS_CHOICES,
  HINT_COST_STEPPER,
  HINT_UNLOCK_STEPPER,
  REPLACEMENT_CHOICES,
  RESULTS_STEPPER,
  ROUND_CHOICES,
  SHOWDOWN_SECONDS_CHOICES,
  VISIBILITY_CHOICES,
  WORD_CHOICE_COUNT_CHOICES,
  WORD_DRAFT_STEPPER,
  WORD_LENGTH_CHOICES,
  type Choice,
} from '../../_lib/settings-options'
import type { SettingsDraft } from '../../_lib/use-settings-draft'
import { ChoiceGroup, Stepper, Toggle } from '../shared/controls'
import { SettingsSection } from './settings-section'
import { SharedWordSettings } from './shared-word-settings'
import { WordSources } from './word-sources'

function numberChoices(
  values: readonly number[],
  label: (value: number) => string = String,
): Choice<number>[] {
  return values.map((value) => ({ value, label: label(value) }))
}

const ROUNDS = numberChoices(ROUND_CHOICES)
const DRAWING_SECONDS = numberChoices(
  DRAWING_SECONDS_CHOICES,
  (value) => `${value}s`,
)
const WORD_CHOICES = numberChoices(WORD_CHOICE_COUNT_CHOICES)
const REPLACEMENTS = numberChoices(REPLACEMENT_CHOICES)
const SHOWDOWN_SECONDS = numberChoices(SHOWDOWN_SECONDS_CHOICES, formatSeconds)
const FRENZY_SECONDS = numberChoices(
  [15, 30, 45, 60, 75, 90, 120],
  (value) => `${value}s`,
)

export type ModeChoice = 'normal' | 'frenzy' | 'mix'

export const MODE_CHOICES: Choice<ModeChoice>[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'frenzy', label: 'Frenzy' },
  { value: 'mix', label: 'Mix' },
]

const MODE_NAMES: Readonly<Record<RoundMode, string>> = {
  normal: 'Normal',
  frenzy: 'Frenzy',
}

/** What tapping Mix turns on when the room is on a single mode. */
const DEFAULT_MIX: readonly RoundMode[] = ['normal', 'frenzy']

/** The roundModes setting a tap on a mode choice sends. */
export function modesForChoice(
  choice: ModeChoice,
  settings: RoomSettings,
): readonly RoundMode[] {
  if (choice !== 'mix') return [choice]
  const current = roundModesOf(settings)
  return current.length > 1 ? current : DEFAULT_MIX
}

const SINGLE_MODE_HINTS: Readonly<Record<RoundMode, string>> = {
  normal: 'One word per team. Guess fast for more points.',
  frenzy:
    "Three boards each, easy words, 100 per word. Teams can't see each other.",
}

export function modeHint(settings: RoomSettings): string {
  const modes = roundModesOf(settings)
  if (modes.length === 1) return SINGLE_MODE_HINTS[modes[0] ?? 'normal']
  const names = modes.map((mode) => MODE_NAMES[mode])
  const list =
    names.length === 2
      ? names.join(' or ')
      : `${names.slice(0, -1).join(', ')} or ${names.at(-1) ?? ''}`
  return `A mouse picks ${list} before each round, at random.`
}

export function modeChoice(settings: RoomSettings): ModeChoice {
  const modes = roundModesOf(settings)
  if (modes.length > 1) return 'mix'
  return modes[0] ?? 'normal'
}

const ADVANCED_SETTING_KEYS = [
  'showdown',
  'showdownSeconds',
  'sharedWord',
  'sharedWordPicker',
  'wordDraftSeconds',
  'wordChoiceCount',
  'replacementsPerDrawer',
  'opponentDraftVisibility',
  'wordLengthMode',
  'hintUnlockSeconds',
  'hintCost',
  'categoryHint',
  'roundResultsSeconds',
] as const satisfies readonly (keyof RoomSettings)[]

export function SettingsPanel({
  draft,
  editable,
}: {
  readonly draft: SettingsDraft
  readonly editable: boolean
}) {
  const settings = draft.settings
  const readOnly = !editable
  const set = <K extends keyof RoomSettings>(key: K, value: RoomSettings[K]) =>
    draft.update({ [key]: value } as Pick<RoomSettings, K>)

  return (
    <div className="grid gap-6 px-4 py-4">
      <p
        className="-mb-4 min-h-4 text-xs font-semibold text-ink/55"
        aria-live="polite"
      >
        {editable && draft.saving ? 'Saving…' : null}
      </p>

      <section className="grid gap-3" data-testid="match-settings">
        <ChoiceGroup
          label="Rounds"
          value={settings.rounds}
          choices={ROUNDS}
          readOnly={readOnly}
          onChange={(value) => set('rounds', value)}
          hint={`Both teams draw at the same time, ${settings.rounds} words each.`}
        />
        {roundModesOf(settings).every((mode) => mode === 'frenzy') ? null : (
          <ChoiceGroup
            label="Drawing time"
            value={settings.drawingSeconds}
            choices={DRAWING_SECONDS}
            readOnly={readOnly}
            onChange={(value) => set('drawingSeconds', value)}
            hint="How long each round lasts. Guess faster for more points."
          />
        )}
      </section>

      <WordSources
        draft={draft}
        editable={editable}
        difficulty={
          <ChoiceGroup
            label="Word difficulty"
            value={settings.difficultyMix}
            choices={DIFFICULTY_MIX_CHOICES}
            readOnly={readOnly}
            onChange={(value) => set('difficultyMix', value)}
          />
        }
      />

      <div className="overflow-hidden rounded-xl border border-ink/10 bg-surface">
        <AdvancedSettings settings={settings}>
          <Group title="Round types" testId="mode-settings">
            <ChoiceGroup
              label="Game mode"
              value={modeChoice(settings)}
              choices={MODE_CHOICES}
              readOnly={readOnly}
              onChange={(value) =>
                set('roundModes', modesForChoice(value, settings))
              }
              hint={modeHint(settings)}
            />
            {!roundModesOf(settings).includes('frenzy') ? null : (
              <ChoiceGroup
                label="Frenzy round time"
                value={settings.frenzySeconds ?? 60}
                choices={FRENZY_SECONDS}
                readOnly={readOnly}
                onChange={(value) => set('frenzySeconds', value)}
                hint="Draw and guess as many easy words as you can."
              />
            )}
          </Group>

          <Group title="Showdown finale">
            <Toggle
              label="Showdown finale"
              description="After the last round, each team redraws its words as a relay. +100 per word, +200 for the team that finishes first."
              checked={settings.showdown}
              readOnly={readOnly}
              onChange={(value) => set('showdown', value)}
            />
            {settings.showdown ? (
              <ChoiceGroup
                label="Showdown time"
                value={settings.showdownSeconds}
                choices={SHOWDOWN_SECONDS}
                readOnly={readOnly}
                onChange={(value) => set('showdownSeconds', value)}
              />
            ) : null}
          </Group>

          <Group title="One word or two">
            <SharedWordSettings draft={draft} editable={editable} />
          </Group>

          <Group
            title="Picking a word"
            description="Before each round, every drawer picks the word their team will guess."
          >
            <Stepper
              label="Time to pick a word"
              value={settings.wordDraftSeconds}
              spec={WORD_DRAFT_STEPPER}
              readOnly={readOnly}
              format={(value) => `${value}s`}
              onChange={(value) => set('wordDraftSeconds', value)}
              description="When time runs out, a word is picked for them."
            />
            <ChoiceGroup
              label="Words to choose from"
              value={settings.wordChoiceCount}
              choices={WORD_CHOICES}
              readOnly={readOnly}
              onChange={(value) => set('wordChoiceCount', value)}
              hint="How many words each drawer is offered."
            />
            <ChoiceGroup
              label="Word swaps per turn"
              value={settings.replacementsPerDrawer}
              choices={REPLACEMENTS}
              readOnly={readOnly}
              onChange={(value) => set('replacementsPerDrawer', value)}
              hint="A drawer can swap a word they’ve drawn before or don’t know. They can read what it means first."
            />
            <ChoiceGroup
              label="What the other team sees while you pick"
              value={settings.opponentDraftVisibility}
              choices={VISIBILITY_CHOICES}
              readOnly={readOnly}
              onChange={(value) => set('opponentDraftVisibility', value)}
            />
          </Group>

          <HintsGroup settings={settings} readOnly={readOnly} set={set} />

          <Group title="Between rounds">
            <Stepper
              label="Results screen time"
              value={settings.roundResultsSeconds}
              spec={RESULTS_STEPPER}
              readOnly={readOnly}
              format={(value) => `${value}s`}
              onChange={(value) => set('roundResultsSeconds', value)}
              description="How long each round’s results stay up before the next round. The host can skip ahead."
            />
          </Group>
        </AdvancedSettings>
      </div>
    </div>
  )
}

function HintsGroup({
  settings,
  readOnly,
  set,
}: {
  readonly settings: RoomSettings
  readonly readOnly: boolean
  readonly set: <K extends keyof RoomSettings>(
    key: K,
    value: RoomSettings[K],
  ) => void
}) {
  const hints = ownWordCluesAllowed(settings)
  const offNote = 'Off while the other team sees the words on offer.'
  const opensAt = effectiveHintUnlockSeconds(settings)
  return (
    <Group
      title="Hints for guessers"
      description="Help the guessers on each team with their own word."
    >
      {hints ? null : (
        <p
          data-testid="clues-off"
          className="rounded-xl bg-alert-soft px-3 py-2 text-sm font-semibold leading-6"
        >
          {CLUES_OFF_WITH_CARDS} Choose “Only swaps” under Picking a word to
          turn them back on.
        </p>
      )}
      <ChoiceGroup
        label="Show how many letters"
        value={settings.wordLengthMode}
        choices={WORD_LENGTH_CHOICES}
        readOnly={readOnly || !hints}
        onChange={(value) => set('wordLengthMode', value)}
        hint={hints ? undefined : offNote}
      />
      {hints && settings.wordLengthMode === 'hidden-vote' ? (
        <>
          <Stepper
            label="Letter vote opens after"
            value={settings.hintUnlockSeconds}
            spec={HINT_UNLOCK_STEPPER}
            readOnly={readOnly}
            format={(value) => `${value}s`}
            onChange={(value) => set('hintUnlockSeconds', value)}
            description={
              opensAt < settings.hintUnlockSeconds
                ? `How far into the round guessers can vote. With ${settings.drawingSeconds}s drawing time it opens at ${opensAt}s.`
                : 'How far into the round guessers can vote.'
            }
          />
          <Stepper
            label="Revealing letters costs"
            value={settings.hintCost}
            spec={HINT_COST_STEPPER}
            readOnly={readOnly}
            format={(value) => `${value} pts`}
            onChange={(value) => set('hintCost', value)}
            description="Taken off the team’s points for that word."
          />
        </>
      ) : null}
      <Toggle
        label="Show the word’s category"
        description={
          hints
            ? 'Guessers see what kind of word it is, like “Animals”.'
            : offNote
        }
        checked={settings.categoryHint}
        readOnly={readOnly || !hints}
        onChange={(value) => set('categoryHint', value)}
      />
    </Group>
  )
}

function AdvancedSettings({
  settings,
  children,
}: {
  readonly settings: RoomSettings
  readonly children: ReactNode
}) {
  const changed =
    ADVANCED_SETTING_KEYS.filter(
      (key) => settings[key] !== DEFAULT_ROOM_SETTINGS[key],
    ).length +
    (modeChoice(settings) === modeChoice(DEFAULT_ROOM_SETTINGS) ? 0 : 1) +
    ((settings.frenzySeconds ?? DEFAULT_FRENZY_SECONDS) ===
    DEFAULT_FRENZY_SECONDS
      ? 0
      : 1)
  return (
    <SettingsSection
      title="More options"
      testId="advanced-settings"
      summary={`Round types, showdown, one word or two, picking a word, hints${
        changed > 0 ? ` · ${plural(changed, 'change')}` : ''
      }`}
      className="grid gap-5"
    >
      {children}
    </SettingsSection>
  )
}

function Group({
  title,
  description,
  testId,
  children,
}: {
  readonly title: string
  readonly description?: string
  readonly testId?: string
  readonly children: ReactNode
}) {
  const id = `settings-${title.toLowerCase().replace(/\s+/g, '-')}`
  return (
    <section
      aria-labelledby={id}
      data-testid={testId}
      className="grid content-start gap-3"
    >
      <div className="grid gap-1">
        <h3 id={id} className="text-base font-bold">
          {title}
        </h3>
        {description ? (
          <p className="text-sm leading-6 text-ink/55">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  )
}
