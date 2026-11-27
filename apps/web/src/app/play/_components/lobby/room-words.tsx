'use client'

import {
  parseCustomWordEntry,
  formatCustomWordEntry,
} from '@drawing-games/word-bank'
import { useId, useState, type ClipboardEvent, type FormEvent } from 'react'

import { cx } from '@/components/ui/cx'
import { plural } from '@/lib/plural'

import {
  CUSTOM_WORD_LIMITS,
  fitCustomWordsToMessage,
  mergeCustomWords,
  parseCustomWords,
} from '../../_lib/custom-words'
import { minimumCustomWordsForOnly } from '../../_lib/settings-options'
import type { SettingsDraft } from '../../_lib/use-settings-draft'
import { useRoomSession } from '../room-session'
import { Toggle } from '../shared/controls'

type Level = 'easy' | 'medium' | 'hard'

const LEVELS: readonly { readonly value: Level; readonly label: string }[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Med' },
  { value: 'hard', label: 'Hard' },
]

/**
 * A word with no level scores like Medium and also counts in Frenzy, so
 * "Med" stores the bare word; Easy and Hard store a level with it.
 */
function levelOf(entry: string): Level {
  const parsed = parseCustomWordEntry(entry)
  return parsed?.difficulty === 'easy' || parsed?.difficulty === 'hard'
    ? parsed.difficulty
    : 'medium'
}

function termOf(entry: string): string {
  return parseCustomWordEntry(entry)?.term ?? entry
}

/** Changes the level and keeps the word's definition, if it has one. */
function withLevel(entry: string, level: Level): string {
  const parsed = parseCustomWordEntry(entry)
  return formatCustomWordEntry({
    term: parsed?.term ?? entry,
    difficulty: level === 'medium' ? null : level,
    definition: parsed?.definition ?? null,
  })
}

export function RoomWords({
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
  const [text, setText] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const needed = minimumCustomWordsForOnly(settings.wordChoiceCount)
  const onlyCustom = settings.customWordsMode === 'only'
  const roomCustomWordCount = view.settings.customWordCount

  if (!editable) {
    return (
      <div className="grid gap-1 rounded-xl bg-ink/[0.04] px-4 py-3 text-sm">
        <p className="font-bold" data-testid="custom-word-count">
          {roomCustomWordCount > 0
            ? plural(roomCustomWordCount, 'custom word')
            : 'No custom words'}
          {roomCustomWordCount > 0 && onlyCustom
            ? ' · only these words are used'
            : ''}
        </p>
        {roomCustomWordCount > 0 ? (
          <p className="text-ink/55">
            The host’s words stay hidden so they’re still a surprise.
          </p>
        ) : null}
      </div>
    )
  }

  const hiddenFromPreviousHost =
    saved.length === 0 && roomCustomWordCount > 0 && !draft.saving

  const add = (raw: string) => {
    const parsed = parseCustomWords(raw)
    if (parsed.words.length === 0 && parsed.skipped.length === 0) return
    const merged = mergeCustomWords(saved, parsed.words)
    draft.update({ customWords: fitCustomWordsToMessage(merged.words) })
    void draft.flush()
    const quoted = (reason: 'length' | 'tag') => {
      const entries = parsed.skipped
        .filter((item) => item.reason === reason)
        .map((item) => `“${item.entry}”`)
      return entries.length === 0
        ? null
        : `${entries.slice(0, 3).join(', ')}${entries.length > 3 ? ', …' : ''}`
    }
    const parts: string[] = []
    if (merged.addedCount > 0) {
      parts.push(`Added ${plural(merged.addedCount, 'word')}`)
    }
    if (parsed.words.length > merged.addedCount) {
      parts.push(
        `${plural(parsed.words.length - merged.addedCount, 'repeat')} skipped`,
      )
    }
    const tooLong = quoted('length')
    if (tooLong) {
      parts.push(
        `skipped ${tooLong} (${CUSTOM_WORD_LIMITS.minLength}–${CUSTOM_WORD_LIMITS.maxLength} characters)`,
      )
    }
    const unknownLevel = quoted('tag')
    if (unknownLevel) parts.push(`skipped ${unknownLevel} (unknown level)`)
    setNote(parts.join(' · ') || null)
    setText('')
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    add(text)
  }

  // A pasted list keeps its line breaks, which a one-line field would drop.
  const paste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text')
    if (!/[\n\r,]/.test(pasted)) return
    event.preventDefault()
    add(`${text}\n${pasted}`)
  }

  const replace = (index: number, next: string | null) => {
    const words = saved.flatMap((entry, at) =>
      at === index ? (next === null ? [] : [next]) : [entry],
    )
    draft.update({ customWords: words })
    void draft.flush()
  }

  return (
    <div className="grid gap-3">
      {hiddenFromPreviousHost ? (
        <p
          data-testid="custom-words-hidden-from-new-host"
          className="rounded-xl bg-note px-3 py-2 text-sm leading-6"
        >
          {plural(roomCustomWordCount, 'custom word')} from the previous host{' '}
          {roomCustomWordCount === 1 ? 'is' : 'are'} in use and stay hidden.
          Adding words here replaces them.
        </p>
      ) : null}
      <form onSubmit={submit} className="flex gap-2">
        <label htmlFor={`${id}-add`} className="sr-only">
          Add a word
        </label>
        <input
          id={`${id}-add`}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onPaste={paste}
          placeholder="Add a word or phrase"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="done"
          className="min-h-12 min-w-0 flex-1 rounded-xl border border-ink/15 bg-surface px-3 text-base outline-none placeholder:text-ink/35 focus:ring-4 focus:ring-accent/25"
        />
        <button
          type="submit"
          disabled={text.trim().length === 0}
          className="min-h-12 shrink-0 rounded-xl bg-ink px-4 text-sm font-bold text-paper disabled:opacity-40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35"
        >
          Add
        </button>
      </form>
      <p
        data-testid="custom-words-note"
        aria-live="polite"
        className="text-xs leading-5 text-ink/55"
      >
        <strong className="text-ink">{plural(saved.length, 'word')}</strong> ·
        up to {CUSTOM_WORD_LIMITS.maxCount}
        {note ? ` · ${note}` : ''}
      </p>
      {saved.length > 0 ? (
        <ul
          aria-label="This room’s words"
          className="grid max-h-80 gap-1 overflow-y-auto overscroll-contain rounded-xl border border-ink/10 p-1"
        >
          {saved.map((entry, index) => (
            <WordRow
              key={termOf(entry).toLowerCase()}
              entry={entry}
              onLevel={(level) => replace(index, withLevel(entry, level))}
              onRemove={() => replace(index, null)}
            />
          ))}
        </ul>
      ) : null}
      <p className="text-xs leading-5 text-ink/55">
        Paste a list to add many at once: each line or comma becomes a word, set
        to Med. Tap a word’s level to change its bonus.
      </p>
      <Toggle
        label="Use only these words"
        description={
          saved.length >= needed || onlyCustom
            ? 'Skip the packs and draft only from this list.'
            : `Add at least ${needed} words (two drafts’ worth) to use only these.`
        }
        checked={onlyCustom}
        readOnly={!onlyCustom && saved.length < needed}
        onChange={(value) =>
          draft.update({ customWordsMode: value ? 'only' : 'mix' })
        }
      />
    </div>
  )
}

function WordRow({
  entry,
  onLevel,
  onRemove,
}: {
  readonly entry: string
  readonly onLevel: (level: Level) => void
  readonly onRemove: () => void
}) {
  const term = termOf(entry)
  const level = levelOf(entry)
  return (
    <li
      data-testid="room-word"
      className="flex min-h-11 items-center gap-2 rounded-lg px-2 hover:bg-ink/[0.03]"
    >
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere] text-sm font-semibold">
        {term}
      </span>
      <div
        role="radiogroup"
        aria-label={`Level for ${term}`}
        className="flex shrink-0 rounded-lg bg-ink/5 p-0.5"
      >
        {LEVELS.map((choice) => {
          const checked = choice.value === level
          return (
            <button
              key={choice.value}
              type="button"
              role="radio"
              aria-checked={checked}
              onClick={() => {
                if (!checked) onLevel(choice.value)
              }}
              className={cx(
                'min-h-9 min-w-11 rounded-md px-2 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40',
                checked
                  ? 'bg-surface text-ink shadow-[0_1px_2px_rgb(0_0_0/0.12)] dark:bg-line'
                  : 'text-ink/50 hover:text-ink',
              )}
            >
              {choice.label}
            </button>
          )
        })}
      </div>
      <button
        type="button"
        aria-label={`Remove ${term}`}
        onClick={onRemove}
        className="grid size-9 shrink-0 place-items-center rounded-lg text-lg text-ink/45 hover:bg-ink/5 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
      >
        ×
      </button>
    </li>
  )
}
