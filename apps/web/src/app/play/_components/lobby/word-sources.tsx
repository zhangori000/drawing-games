'use client'

import { useId, useState, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'
import { plural } from '@/lib/plural'
import { useWordPackLibrary } from '@/lib/use-word-packs'
import type { WordPackLibrary } from '@/lib/word-packs'

import {
  CUSTOM_WORD_LIMITS,
  customWordDefinitions,
  formatCustomWords,
  formatWordsKeepingSkippedInput,
  parseCustomWords,
  sameWordList,
  withKnownDefinitions,
  type SkippedCustomWord,
} from '../../_lib/custom-words'
import {
  minimumCustomWordsForOnly,
  setPacksEnabled,
  togglePackIds,
  type PackToggle,
} from '../../_lib/settings-options'
import type { SettingsDraft } from '../../_lib/use-settings-draft'
import { useRoomSession } from '../room-session'
import { Toggle } from '../shared/controls'
import { LibraryImport } from './library-import'
import { MyWordPacks } from './my-word-packs'
import { NewCategoriesNote, PackPicker } from './pack-picker'
import { SettingsSection } from './settings-section'

export function WordSources({
  draft,
  editable,
  difficulty,
}: {
  readonly draft: SettingsDraft
  readonly editable: boolean
  readonly difficulty?: ReactNode
}) {
  const { packs, view } = useRoomSession()
  const settings = draft.settings
  const enabled = new Set(settings.packIds)
  const lobby = view.lobby
  const onlyCustom = settings.customWordsMode === 'only'

  const [rejectedPackToggle, setRejectedPackToggle] = useState<{
    readonly message: string
    readonly packIds: readonly string[]
  } | null>(null)
  const packRefusal =
    rejectedPackToggle !== null &&
    sameList(rejectedPackToggle.packIds, settings.packIds)
      ? rejectedPackToggle.message
      : null
  const packsHintId = useId()

  const applyPacks = (result: PackToggle) => {
    if ('refused' in result) {
      setRejectedPackToggle({
        message: result.refused,
        packIds: settings.packIds,
      })
      return
    }
    setRejectedPackToggle(null)
    draft.update({ packIds: result.packIds })
  }
  const packSettings = {
    ...settings,
    customWordCountWhenListIsHidden: view.settings.customWordCount,
  }
  const togglePack = (packId: string) =>
    applyPacks(togglePackIds(packSettings, packId))
  const setCategory = (packIds: readonly string[], on: boolean) =>
    applyPacks(setPacksEnabled(packSettings, packIds, on))

  const repeats = lobby !== null && lobby.repeatsFromRound !== null
  const previouslyEncounteredPoolWordCount =
    lobby === null ? 0 : lobby.poolSize - lobby.freshWordCount
  const runningLow =
    lobby !== null &&
    lobby.freshWordCount < settings.rounds * settings.wordChoiceCount * 2

  return (
    <SettingsSection
      title="Words"
      testId="word-settings"
      className="grid gap-3"
      summary={
        lobby ? (
          <span
            data-testid="fresh-words"
            className={cx(
              (repeats || runningLow) && 'font-semibold text-[#c2361b]',
            )}
          >
            {repeats ? (
              'Words will repeat in this match'
            ) : (
              <>
                {plural(lobby.poolSize, 'word')}
                {previouslyEncounteredPoolWordCount > 0 ? (
                  <>
                    {' · '}
                    <span className="whitespace-nowrap font-semibold text-[#9a5b00]">
                      <span aria-hidden="true">⚠ </span>
                      {previouslyEncounteredPoolWordCount} already seen
                    </span>
                  </>
                ) : null}
              </>
            )}
          </span>
        ) : (
          plural(settings.packIds.length, 'pack')
        )
      }
      summaryExtra={<NewCategoriesNote packs={packs} />}
    >
      {lobby && !repeats ? (
        <p className="text-sm leading-6 text-black/60">
          {previouslyEncounteredPoolWordCount > 0
            ? `Already seen: drawn, guessed or skipped by someone here. Those ${plural(previouslyEncounteredPoolWordCount, 'word')} come up last. `
            : null}
          A word drawn in this room is not used again.
        </p>
      ) : null}
      {lobby && lobby.repeatsFromRound !== null ? (
        <p
          role="status"
          data-testid="repeat-warning"
          className="rounded-xl border border-black/10 bg-[#ffd9cf] px-4 py-3 text-sm leading-6"
        >
          <strong className="font-bold">Words will repeat.</strong> This room
          has {plural(lobby.unusedWordCount, 'word')} it hasn’t drawn yet, so{' '}
          {lobby.repeatsFromRound === 1
            ? 'from the first round'
            : `from round ${lobby.repeatsFromRound}`}{' '}
          some cards may be words already drawn here (the drawer sees them
          marked).{' '}
          {onlyCustom
            ? 'Add more custom words, mix them with packs, or play fewer rounds.'
            : 'Turn on more packs, add custom words, or play fewer rounds.'}
        </p>
      ) : null}

      {difficulty}

      <fieldset
        className={cx('grid gap-2', onlyCustom && 'opacity-60')}
        aria-describedby={packsHintId}
      >
        <legend className="mb-2 text-sm font-bold">
          Word packs
          {onlyCustom ? (
            <span className="font-semibold text-black/55">
              {' '}
              (off: only custom words)
            </span>
          ) : null}
        </legend>
        <PackPicker
          packs={packs}
          enabled={enabled}
          editable={editable}
          onToggle={togglePack}
          onSetCategory={setCategory}
        />
        <p
          id={packsHintId}
          role="status"
          data-testid="packs-hint"
          className={cx(
            packRefusal &&
              'mt-1 rounded-xl bg-[#ffd9cf] px-3 py-1.5 text-sm font-semibold leading-6',
          )}
        >
          {packRefusal}
        </p>
      </fieldset>

      <CustomWords draft={draft} editable={editable} />
    </SettingsSection>
  )
}

function sameList(left: readonly string[], right: readonly string[]): boolean {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  )
}

function CustomWords({
  draft,
  editable,
}: {
  readonly draft: SettingsDraft
  readonly editable: boolean
}) {
  const id = useId()
  const { view } = useRoomSession()
  const settings = draft.settings
  const saved = settings.customWords
  const [rawCustomWordInput, setRawCustomWordInput] = useState<string | null>(
    null,
  )
  const [focused, setFocused] = useState(false)
  const [importing, setImporting] = useState(false)
  const library = useWordPackLibrary()
  const knownDefinitions = customWordDefinitions(
    saved,
    packDefinitions(library),
  )
  const readTyped = (text: string) => {
    const result = parseCustomWords(text)
    return {
      ...result,
      words: withKnownDefinitions(result.words, knownDefinitions),
    }
  }
  const typed =
    rawCustomWordInput === null ? null : readTyped(rawCustomWordInput)
  const shouldPreserveRawCustomWordInput =
    typed !== null && (focused || sameWordList(typed.words, saved))
  if (rawCustomWordInput !== null && !shouldPreserveRawCustomWordInput) {
    setRawCustomWordInput(null)
  }
  const shown =
    shouldPreserveRawCustomWordInput && rawCustomWordInput !== null
      ? rawCustomWordInput
      : formatCustomWords(saved)
  const parsed =
    shouldPreserveRawCustomWordInput && typed !== null
      ? typed
      : parseCustomWords(shown)
  const count = shouldPreserveRawCustomWordInput
    ? parsed.words.length
    : saved.length
  const needed = minimumCustomWordsForOnly(settings.wordChoiceCount)
  const onlyCustom = settings.customWordsMode === 'only'
  const roomCustomWordCount = view.settings.customWordCount
  const wordsFromAnotherHostAreHidden =
    editable && saved.length === 0 && roomCustomWordCount > 0 && !draft.saving

  if (!editable) {
    const hidden = roomCustomWordCount
    return (
      <div className="grid gap-1 rounded-xl bg-black/[0.04] px-4 py-3 text-sm">
        <p className="font-bold" data-testid="custom-word-count">
          {hidden > 0 ? plural(hidden, 'custom word') : 'No custom words'}
          {hidden > 0 && onlyCustom ? ' · only these words are used' : ''}
        </p>
        {hidden > 0 ? (
          <p className="text-black/55">
            The host’s words stay hidden so they’re still a surprise.
          </p>
        ) : null}
      </div>
    )
  }

  const notes: string[] = []
  if (parsed.invalid > 0) {
    notes.push(
      `${plural(parsed.invalid, 'entry', 'entries')} skipped (${CUSTOM_WORD_LIMITS.minLength}–${CUSTOM_WORD_LIMITS.maxLength} characters${skippedList(parsed.skipped, 'length')})`,
    )
  }
  if (parsed.badTags > 0) {
    notes.push(
      `${plural(parsed.badTags, 'entry', 'entries')} skipped (tag with |easy, |medium or |hard${skippedList(parsed.skipped, 'tag')})`,
    )
  }
  if (parsed.duplicates > 0)
    notes.push(`${plural(parsed.duplicates, 'repeat')} removed`)
  if (parsed.overLimit > 0) {
    notes.push(`only the first ${CUSTOM_WORD_LIMITS.maxCount} are kept`)
  }

  return (
    <div className="grid gap-3">
      <MyWordPacks
        saved={saved}
        onChange={(words) => {
          setRawCustomWordInput(null)
          draft.update({ customWords: words })
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={`${id}-words`} className="text-sm font-bold">
          Custom words
        </label>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => setImporting(true)}
        >
          Import from Word Library
        </Button>
      </div>
      {wordsFromAnotherHostAreHidden ? (
        <p
          data-testid="custom-words-hidden-from-new-host"
          className="rounded-xl bg-[#fbf3cf] px-3 py-2 text-sm leading-6"
        >
          {plural(roomCustomWordCount, 'custom word')} from the previous host{' '}
          {roomCustomWordCount === 1 ? 'is' : 'are'} in use and stay hidden.
          Adding words here replaces them.
        </p>
      ) : null}
      <textarea
        id={`${id}-words`}
        value={shown}
        rows={4}
        onChange={(event) => {
          setRawCustomWordInput(event.target.value)
          draft.update({
            customWords: readTyped(event.target.value).words,
          })
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false)
          void draft.flush()
        }}
        placeholder="Comma or one per line: grandma’s car, pizza night|easy, Mr. Whiskers|hard"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-describedby={`${id}-count ${id}-tags`}
        className="min-h-28 w-full resize-y rounded-xl border border-black/10 bg-white px-4 py-3 text-base leading-6 outline-none placeholder:text-black/35 focus:ring-4 focus:ring-[#5c4cf2]/25"
      />
      <p
        id={`${id}-count`}
        data-testid="custom-words-note"
        className={cx(
          'text-xs leading-5',
          parsed.skipped.length > 0
            ? 'rounded-xl bg-[#ffd9cf] px-3 py-1.5 text-[#181713]'
            : 'text-black/55',
        )}
        aria-live="polite"
      >
        <strong className="text-[#181713]">{plural(count, 'word')}</strong> · up
        to {CUSTOM_WORD_LIMITS.maxCount}
        {notes.length > 0 ? ` · ${notes.join(' · ')}` : ''}
      </p>
      <p id={`${id}-tags`} className="-mt-2 text-xs leading-5 text-black/55">
        Add <code className="font-mono font-bold">|easy</code>,{' '}
        <code className="font-mono font-bold">|medium</code> or{' '}
        <code className="font-mono font-bold">|hard</code> after a word to set
        its bonus, so drafts mix easy and hard cards. Words without one show as
        “Custom” and score like medium (+200).
      </p>
      <Toggle
        label="Use only my words"
        description={
          count >= needed || onlyCustom
            ? 'Skip the packs and draft only from your list.'
            : `Add at least ${needed} words (two drafts’ worth) to use only yours.`
        }
        checked={onlyCustom}
        readOnly={!onlyCustom && count < needed}
        onChange={(value) =>
          draft.update({ customWordsMode: value ? 'only' : 'mix' })
        }
      />
      <LibraryImport
        open={importing}
        onClose={() => setImporting(false)}
        existing={settings.customWords}
        onImport={(words) => {
          setRawCustomWordInput(
            parsed.skipped.length > 0
              ? formatWordsKeepingSkippedInput(words, parsed.skipped)
              : null,
          )
          draft.update({ customWords: words })
        }}
      />
    </div>
  )
}

/** Definitions from the host's word packs, so editing the list does not lose them. */
function packDefinitions(library: WordPackLibrary | null): Map<string, string> {
  const definitions = new Map<string, string>()
  for (const pack of library?.packs ?? []) {
    for (const word of pack.words) {
      if (word.definition) {
        definitions.set(word.term.toLowerCase(), word.definition)
      }
    }
  }
  return definitions
}

function skippedList(
  skipped: readonly SkippedCustomWord[],
  reason: SkippedCustomWord['reason'],
): string {
  const entries = skipped
    .filter((item) => item.reason === reason)
    .map((item) => item.entry)
  if (entries.length === 0) return ''
  const shown = entries.slice(0, 3).map((entry) => `“${entry}”`)
  return `: ${shown.join(', ')}${entries.length > 3 ? ', …' : ''}`
}
