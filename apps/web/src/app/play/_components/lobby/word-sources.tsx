'use client'

import { useId, useState, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'

import {
  CUSTOM_WORD_LIMITS,
  formatCustomWords,
  formatWithSkipped,
  parseCustomWords,
  sameWordList,
  type SkippedCustomWord,
} from '../../_lib/custom-words'
import { plural } from '../../_lib/format'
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
import { PackPicker } from './pack-picker'
import { SettingsSection } from './settings-section'

/**
 * Word packs, how many words are new to this group, and the host's own
 * words; `difficulty` (the word difficulty setting) sits above the packs.
 */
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

  // Why the last tap on a pack or category did nothing (switching off the
  // last packs on), shown until the packs on change.
  const [refusal, setRefusal] = useState<{
    readonly message: string
    readonly packIds: readonly string[]
  } | null>(null)
  const packRefusal =
    refusal !== null && sameList(refusal.packIds, settings.packIds)
      ? refusal.message
      : null
  const packsHintId = useId()

  const applyPacks = (result: PackToggle) => {
    if ('refused' in result) {
      setRefusal({ message: result.refused, packIds: settings.packIds })
      return
    }
    setRefusal(null)
    draft.update({ packIds: result.packIds })
  }
  const togglePack = (packId: string) =>
    applyPacks(togglePackIds(settings, packId))
  const setCategory = (packIds: readonly string[], on: boolean) =>
    applyPacks(setPacksEnabled(settings, packIds, on))

  const repeats = lobby !== null && lobby.repeatsFromRound !== null
  // Words someone here has drawn, guessed or skipped lately.
  const seenCount = lobby === null ? 0 : lobby.poolSize - lobby.freshWordCount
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
                {seenCount > 0 ? (
                  <>
                    {' · '}
                    <span className="whitespace-nowrap font-semibold text-[#9a5b00]">
                      <span aria-hidden="true">⚠ </span>
                      {seenCount} already seen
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
    >
      {lobby && !repeats ? (
        <p className="text-sm leading-6 text-black/60">
          {seenCount > 0
            ? `Already seen: drawn, guessed or skipped by someone here. Those ${plural(seenCount, 'word')} come up last. `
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
  // The host's own text, exactly as typed (skipped entries included), or
  // null to show the room's list one word per line.
  const [text, setText] = useState<string | null>(null)
  const [focused, setFocused] = useState(false)
  const [importing, setImporting] = useState(false)
  const typed = text === null ? null : parseCustomWords(text)
  // After blur the text stays, so a mistyped entry and the "skipped" note
  // are still there to fix, for as long as it still describes the saved
  // list. A change from elsewhere (another tab, a refused edit) replaces it.
  const keepText =
    typed !== null && (focused || sameWordList(typed.words, saved))
  if (text !== null && !keepText) setText(null)
  const shown = keepText && text !== null ? text : formatCustomWords(saved)
  const parsed = keepText && typed !== null ? typed : parseCustomWords(shown)
  const count = keepText ? parsed.words.length : saved.length
  const needed = minimumCustomWordsForOnly(settings.wordChoiceCount)
  const onlyCustom = settings.customWordsMode === 'only'

  if (!editable) {
    // The room never sends other players the host's words, only how many.
    const hidden = view.settings.customWordCount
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
      <textarea
        id={`${id}-words`}
        value={shown}
        rows={4}
        onChange={(event) => {
          setText(event.target.value)
          draft.update({
            customWords: parseCustomWords(event.target.value).words,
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
          // Keep any entries the host still has to fix below the new list.
          setText(
            parsed.skipped.length > 0
              ? formatWithSkipped(words, parsed.skipped)
              : null,
          )
          draft.update({ customWords: words })
        }}
      />
    </div>
  )
}

/** `: “tree house|mediun”, “x”` for the note (at most three, then "…"). */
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
