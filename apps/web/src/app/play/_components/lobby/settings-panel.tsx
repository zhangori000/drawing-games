'use client'

import {
  DEFAULT_ROOM_SETTINGS,
  effectiveHintUnlockSeconds,
  ownWordCluesAllowed,
  type RoomSettings,
} from '@drawing-games/game-core'
import type { ReactNode } from 'react'

import { formatSeconds, plural } from '../../_lib/format'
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
import { Card, Eyebrow } from '../shared/layout'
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

/** The settings under "Advanced settings" (counted when changed). */
const ADVANCED_KEYS = [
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

/**
 * Every room setting, most important first: which words, then the match
 * (rounds, drawing time, showdown), then the rest under a collapsed
 * "Advanced settings". The host edits (debounced into patches); everyone
 * else sees the same values read-only, so nobody is surprised at Start.
 */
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
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2 px-1">
        <div>
          <Eyebrow>Room settings</Eyebrow>
          <h2 className="text-2xl font-black tracking-[-0.03em]">
            How you’ll play
          </h2>
        </div>
        <p className="text-sm font-semibold text-black/55" aria-live="polite">
          {editable
            ? draft.saving
              ? 'Saving…'
              : 'Changes save automatically.'
            : 'Only the host can change these.'}
        </p>
      </div>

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

      <SharedWordSettings draft={draft} editable={editable} />

      <Section title="Match">
        <div className="grid gap-5 lg:grid-cols-2">
          <ChoiceGroup
            label="Rounds"
            value={settings.rounds}
            choices={ROUNDS}
            readOnly={readOnly}
            onChange={(value) => set('rounds', value)}
            hint={`Both teams draw at the same time, ${settings.rounds} words each.`}
          />
          <ChoiceGroup
            label="Drawing time"
            value={settings.drawingSeconds}
            choices={DRAWING_SECONDS}
            readOnly={readOnly}
            onChange={(value) => set('drawingSeconds', value)}
            hint="How long each round lasts. Guess faster for more points."
          />
          <Toggle
            label="Showdown finale"
            description="After the last round, each team redraws its words as a relay. +10 per word, +20 for the team that finishes first."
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
        </div>
      </Section>

      <AdvancedSettings settings={settings}>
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
  )
}

/** Hints for guessers (word length, the letter vote, the category). */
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
  // Kept as chosen, but not used while the other team sees the words.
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
          className="rounded-2xl bg-[#ffd9cf] px-3 py-2 text-sm font-semibold leading-6"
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

/**
 * The less important settings, collapsed by default (for everyone, so
 * players can still read them). The summary says how many differ from the
 * defaults, so a changed rule is never a surprise at Start.
 */
function AdvancedSettings({
  settings,
  children,
}: {
  readonly settings: RoomSettings
  readonly children: ReactNode
}) {
  const changed = ADVANCED_KEYS.filter(
    (key) => settings[key] !== DEFAULT_ROOM_SETTINGS[key],
  ).length
  return (
    <details
      data-testid="advanced-settings"
      className="group rounded-3xl border border-black/10 bg-[#fffdf7]"
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-3xl px-4 py-3 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#5c4cf2]/35 sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="grid gap-0.5">
          <span className="text-lg font-black tracking-[-0.02em]">
            Advanced settings
          </span>
          <span className="text-sm text-black/55">
            Picking a word, hints for guessers, and time between rounds
            {changed > 0 ? ` · ${plural(changed, 'change')}` : ''}
          </span>
        </span>
        <span
          aria-hidden="true"
          className="text-xl text-black/45 transition-transform group-open:rotate-180"
        >
          ⌄
        </span>
      </summary>
      <div className="grid gap-6 border-t border-black/10 px-4 py-5 sm:px-5 md:grid-cols-2 xl:grid-cols-3">
        {children}
      </div>
    </details>
  )
}

function Group({
  title,
  description,
  children,
}: {
  readonly title: string
  readonly description?: string
  readonly children: ReactNode
}) {
  const id = `settings-${title.toLowerCase().replace(/\s+/g, '-')}`
  return (
    <section aria-labelledby={id} className="grid content-start gap-5">
      <div className="grid gap-1">
        <h3 id={id} className="text-base font-black">
          {title}
        </h3>
        {description ? (
          <p className="text-sm leading-6 text-black/55">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  )
}

function Section({
  title,
  children,
}: {
  readonly title: string
  readonly children: ReactNode
}) {
  const id = `settings-${title.toLowerCase().replace(/\s+/g, '-')}`
  return (
    <Card labelledBy={id} className="grid content-start gap-5">
      <h3 id={id} className="text-lg font-black tracking-[-0.02em]">
        {title}
      </h3>
      {children}
    </Card>
  )
}
