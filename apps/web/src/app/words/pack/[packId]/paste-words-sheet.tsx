'use client'

import { parsePastedWords, type PasteResult } from '@drawing-games/word-bank'
import { useId, useMemo, useState } from 'react'

import { Button } from '@/components/ui/button'
import { CopyButton } from '@/components/ui/copy-button'
import { Modal } from '@/components/ui/modal'
import { addWordsToPack, type AddWordsResult } from '@/lib/word-packs'

import { plural } from '../../_components/words-ui'

const AI_PROMPT =
  'Give me 30 fun, drawable words about [your topic], one per line, as: word — short definition'

const FORMATS: readonly { readonly name: string; readonly example: string }[] =
  [
    { name: 'One word per line', example: 'pizza' },
    {
      name: 'Word and definition (tab, dash, colon or comma between)',
      example: 'heap — a tree where parents outrank children',
    },
    { name: 'Several words on one line', example: 'cat, dog, taco' },
    {
      name: 'Quizlet, spreadsheets, bullets, numbers',
      example: 'copy the rows as they are',
    },
    { name: 'Optional difficulty', example: 'heap | hard' },
  ]

const SEPARATOR_NAMES: Readonly<Record<PasteResult['separator'], string>> = {
  tab: 'word, tab, definition',
  dash: 'word — definition',
  colon: 'word: definition',
  comma: 'words split by commas',
  none: 'one word per line',
}

function readAs(result: PasteResult): string {
  const style =
    result.listStyle === 'numbered'
      ? 'numbered list · '
      : result.listStyle === 'bulleted'
        ? 'bulleted list · '
        : ''
  return `Read as ${style}${SEPARATOR_NAMES[result.separator]}`
}

function skippedNotes(result: PasteResult): string[] {
  const notes: string[] = []
  const count = (reason: string) =>
    result.skipped.filter((skip) => skip.reason === reason).length
  if (count('heading') > 0) {
    notes.push(`Skipped ${plural(count('heading'), 'heading line')}`)
  }
  if (count('repeat') > 0) {
    notes.push(`Skipped ${plural(count('repeat'), 'repeat')}`)
  }
  if (count('too-long') > 0) {
    notes.push(
      `Skipped ${plural(count('too-long'), 'line')} over 32 letters (often a sentence)`,
    )
  }
  if (count('too-short') > 0) {
    notes.push(`Skipped ${plural(count('too-short'), 'line')} under 2 letters`)
  }
  return notes
}

export function PasteWordsSheet({
  packId,
  open,
  onClose,
  onAdded,
}: {
  readonly packId: string
  readonly open: boolean
  readonly onClose: () => void
  readonly onAdded: (result: AddWordsResult) => void
}) {
  const textId = useId()
  const [text, setText] = useState('')
  const result = useMemo(() => parsePastedWords(text), [text])
  const hasText = text.trim().length > 0
  const preview = result.words.slice(0, 4)

  const add = () => {
    const outcome = addWordsToPack(packId, result.words)
    setText('')
    onAdded(outcome)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Paste words"
      description="Paste from anywhere: notes, a spreadsheet, Quizlet, or an AI chat. We work out the format."
      className="w-[min(100%-1rem,32rem)]"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={add} disabled={result.words.length === 0}>
            {result.words.length === 0
              ? 'Add words'
              : `Add ${plural(result.words.length, 'word')}`}
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <label htmlFor={textId} className="sr-only">
          Words to add
        </label>
        <textarea
          id={textId}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Paste your words here"
          rows={hasText ? 7 : 3}
          autoCapitalize="off"
          spellCheck={false}
          className="w-full resize-y rounded-xl border border-black/15 bg-white px-3 py-2.5 font-mono text-[13px] leading-6 outline-none focus:ring-4 focus:ring-[#5c4cf2]/25"
        />

        {hasText ? (
          <div className="grid gap-2">
            <p className="inline-flex w-fit items-center rounded-full bg-[#d8f3e7] px-3 py-1 text-[13px] font-semibold text-[#0d5c41]">
              {readAs(result)}
            </p>
            <div className="overflow-hidden rounded-xl border border-black/[0.08] bg-[#fffdf7]">
              <p className="flex items-baseline justify-between border-b border-black/[0.07] px-3 py-2">
                <span className="text-[15px] font-bold">
                  {plural(result.words.length, 'word')}
                </span>
                <span className="text-[13px] text-[#5e5a53]">
                  {result.withDefinitions === 0
                    ? 'no definitions'
                    : result.withDefinitions === result.words.length
                      ? 'all with definitions'
                      : `${result.withDefinitions} with definitions`}
                </span>
              </p>
              <ul className="divide-y divide-black/[0.07]">
                {preview.map((word) => (
                  <li key={word.term} className="grid gap-0.5 px-3 py-2">
                    <span className="text-sm font-semibold">{word.term}</span>
                    {word.definition ? (
                      <span className="line-clamp-2 text-[13px] text-[#5e5a53]">
                        {word.definition}
                      </span>
                    ) : null}
                  </li>
                ))}
                {result.words.length > preview.length ? (
                  <li className="px-3 py-2 text-[13px] font-semibold text-[#3b2fc2]">
                    and {result.words.length - preview.length} more
                  </li>
                ) : null}
              </ul>
              {skippedNotes(result).length > 0 ? (
                <ul className="grid gap-1 border-t border-black/[0.07] px-3 py-2 text-[13px] text-[#5e5a53]">
                  {skippedNotes(result).map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              ) : null}
            </div>
            <p className="text-[13px] text-[#5e5a53]">
              Words come in untagged unless you add a tag like “heap | hard”.
            </p>
          </div>
        ) : (
          <>
            <section
              aria-labelledby={`${textId}-formats`}
              className="grid gap-1.5"
            >
              <h3 id={`${textId}-formats`} className="text-sm font-bold">
                Formats we read
              </h3>
              <ul className="divide-y divide-black/[0.07] rounded-xl border border-black/[0.08] bg-[#fffdf7]">
                {FORMATS.map((format) => (
                  <li key={format.name} className="grid px-3 py-1">
                    <span className="text-[13px] font-semibold">
                      {format.name}
                    </span>
                    <code className="font-mono text-xs text-[#4f4b45]">
                      {format.example}
                    </code>
                  </li>
                ))}
              </ul>
            </section>
            <section className="grid gap-2 rounded-xl bg-[#ece9ff] p-3 text-[#2a1f99]">
              <h3 className="text-sm font-bold">
                No list yet? Ask any AI chat
              </h3>
              <p className="rounded-lg bg-white px-3 py-2 font-mono text-xs leading-5 text-[#181713]">
                {AI_PROMPT}
              </p>
              <CopyButton
                text={AI_PROMPT}
                label="Copy prompt"
                variant="primary"
                className="w-fit"
              />
            </section>
          </>
        )}
      </div>
    </Modal>
  )
}
