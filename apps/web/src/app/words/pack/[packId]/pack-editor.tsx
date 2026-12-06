'use client'

import {
  WORD_DIFFICULTIES,
  createSameWordSet,
  type WordDifficulty,
} from '@drawing-games/word-bank'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

import { Button, buttonClassName } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'
import { DIFFICULTY_LABELS } from '@/lib/difficulty-labels'
import {
  WORD_PACK_LIMITS,
  addWordsToPack,
  cleanPackWord,
  deletePack,
  removePackWord,
  updatePack,
  updatePackWord,
  type AddWordsResult,
  type PackWord,
  type WordFolder,
  type WordPack,
} from '@/lib/word-packs'

import { useWordPackLibrary } from '@/lib/use-word-packs'
import { EditableTitle } from '../../_components/editable-title'
import {
  ClipboardIcon,
  ListBox,
  PlusIcon,
  SectionLabel,
  WordsShell,
  plural,
} from '../../_components/words-ui'
import { NewFolderModal } from '../../my-words-client'
import { PasteWordsSheet } from './paste-words-sheet'
import { navigateFromOverlay } from '@/lib/navigation/back-button'

const TAG_STYLES: Readonly<Record<WordDifficulty, string>> = {
  easy: 'bg-good-soft text-good-ink',
  medium: 'bg-note text-alert-ink',
  hard: 'bg-bad-soft text-bad-ink',
}

/** The folder menu's last choice, which makes a folder and moves the pack. */
const NEW_FOLDER = '__new-folder__'

const FIELD_CLASS =
  'w-full rounded-xl border border-ink/15 bg-surface px-3 text-base outline-none focus:ring-4 focus:ring-accent/25'

function addedNotice(result: AddWordsResult): string {
  const parts: string[] = []
  parts.push(
    result.added === 0
      ? 'No new words added.'
      : `Added ${plural(result.added, 'word')}.`,
  )
  if (result.repeats > 0) {
    parts.push(
      result.repeats === 1
        ? '1 was already in this pack.'
        : `${result.repeats} were already in this pack.`,
    )
  }
  if (result.overLimit > 0) {
    parts.push(
      `${plural(result.overLimit, 'word')} did not fit: a pack holds ${WORD_PACK_LIMITS.maxWordsPerPack}.`,
    )
  }
  return parts.join(' ')
}

export function PackEditor({
  packId,
  openPaste,
}: {
  readonly packId: string
  readonly openPaste: boolean
}) {
  const library = useWordPackLibrary()
  const router = useRouter()
  const [pasteOpen, setPasteOpen] = useState(openPaste)
  const [editing, setEditing] = useState<number | null>(null)
  const [adding, setAdding] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [leaving, setLeaving] = useState(false)

  if (library === null || leaving) {
    return (
      <WordsShell back={{ href: '/words', label: 'My words' }}>
        <p className="mt-8 text-sm text-ink/70">Loading your words…</p>
      </WordsShell>
    )
  }

  const pack = library.packs.find((entry) => entry.id === packId) ?? null
  if (pack === null) {
    return (
      <WordsShell back={{ href: '/words', label: 'My words' }}>
        <h1 className="mt-4 text-2xl font-bold">This word pack is not here</h1>
        <p className="mt-2 text-sm leading-6 text-ink/70">
          It may have been deleted, or made in another browser.
        </p>
      </WordsShell>
    )
  }

  const folder =
    library.folders.find((entry) => entry.id === pack.folderId) ?? null
  const back = folder
    ? { href: `/words/folder/${folder.id}`, label: folder.name }
    : { href: '/words', label: 'My words' }
  const full = pack.words.length >= WORD_PACK_LIMITS.maxWordsPerPack
  const withDefinitions = pack.words.filter((word) => word.definition).length

  const closePaste = () => {
    setPasteOpen(false)
    if (openPaste) router.replace(`/words/pack/${pack.id}`, { scroll: false })
  }

  return (
    <WordsShell
      back={back}
      footer={
        adding || editing !== null ? undefined : (
          <div className="flex gap-2">
            <Button
              size="lg"
              className="flex-1"
              disabled={full}
              onClick={() => {
                setEditing(null)
                setAdding(true)
              }}
            >
              <PlusIcon className="size-[18px]" />
              {full
                ? `Full at ${WORD_PACK_LIMITS.maxWordsPerPack} words`
                : 'Add word'}
            </Button>
            <Button
              size="lg"
              variant="secondary"
              disabled={full}
              onClick={() => setPasteOpen(true)}
            >
              <ClipboardIcon className="size-[18px]" />
              Paste words
            </Button>
          </div>
        )
      }
    >
      <EditableTitle
        key={pack.id}
        value={pack.name}
        label="Pack name"
        maxLength={WORD_PACK_LIMITS.maxNameLength}
        selectAllWhen="New pack"
        onSave={(name) => updatePack(pack.id, { name })}
      />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <FolderSelect pack={pack} folders={library.folders} />
        <Link
          href={`/words/pack/${pack.id}/share`}
          className={buttonClassName('secondary', 'sm')}
        >
          {pack.shared ? (
            <>
              <span aria-hidden="true">✓</span> Shared
            </>
          ) : (
            'Share'
          )}
        </Link>
      </div>

      <p className="mt-3 text-sm text-ink/70">
        {plural(pack.words.length, 'word')}
        {pack.words.length > 0
          ? ` · ${withDefinitions === 0 ? 'no definitions yet' : `${withDefinitions} with definitions`}`
          : ''}
      </p>
      <p aria-live="polite" className="text-sm font-semibold text-good-ink">
        {notice}
      </p>

      <section className="mt-4">
        <SectionLabel>Words</SectionLabel>
        {pack.words.length === 0 && !adding ? (
          <EmptyPack />
        ) : (
          <ListBox>
            <ol className="divide-y divide-ink/[0.07]">
              {pack.words.map((word, index) => (
                <li key={`${index}:${word.term}`}>
                  {editing === index ? (
                    <EditWord
                      pack={pack}
                      index={index}
                      word={word}
                      onDone={() => setEditing(null)}
                      onDeleted={() => {
                        setEditing(null)
                        setNotice(`Removed “${word.term}”.`)
                      }}
                    />
                  ) : (
                    <WordRow
                      number={index + 1}
                      word={word}
                      onEdit={() => {
                        setAdding(false)
                        setEditing(index)
                      }}
                    />
                  )}
                </li>
              ))}
            </ol>
            {adding ? (
              <AddWord
                pack={pack}
                onClose={() => setAdding(false)}
                onAdded={(term) => setNotice(`Added “${term}”.`)}
              />
            ) : null}
          </ListBox>
        )}
      </section>

      <DeletePack
        pack={pack}
        onDelete={() => {
          setLeaving(true)
          deletePack(pack.id)
          // Replace, so Back does not return to the deleted pack. The
          // confirm dialog's history entry goes to the replace too.
          navigateFromOverlay()
          router.replace(back.href)
        }}
      />

      <PasteWordsSheet
        packId={pack.id}
        open={pasteOpen}
        onClose={closePaste}
        onAdded={(result) => {
          closePaste()
          setNotice(addedNotice(result))
        }}
      />
    </WordsShell>
  )
}

function FolderSelect({
  pack,
  folders,
}: {
  readonly pack: WordPack
  readonly folders: readonly WordFolder[]
}) {
  const selectId = useId()
  const [creating, setCreating] = useState(false)
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <label htmlFor={selectId} className="text-sm font-semibold text-ink/70">
        Folder
      </label>
      <select
        id={selectId}
        value={pack.folderId ?? ''}
        onChange={(event) => {
          if (event.target.value === NEW_FOLDER) {
            setCreating(true)
            return
          }
          updatePack(pack.id, {
            folderId: event.target.value === '' ? null : event.target.value,
          })
        }}
        className="h-11 min-w-0 flex-1 rounded-lg border border-ink/15 bg-surface px-2 text-[15px] outline-none focus:ring-4 focus:ring-accent/25"
      >
        <option value="">Not in a folder</option>
        {folders.map((folder) => (
          <option key={folder.id} value={folder.id}>
            {folder.name}
          </option>
        ))}
        <option value={NEW_FOLDER}>+ New folder…</option>
      </select>
      <NewFolderModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(folderId) => {
          setCreating(false)
          updatePack(pack.id, { folderId })
        }}
      />
    </div>
  )
}

function EmptyPack() {
  return (
    <div className="rounded-[14px] border border-dashed border-ink/15 bg-surface px-4 py-6 text-center">
      <p className="text-[15px] font-semibold">No words yet</p>
      <p className="mx-auto mt-1 max-w-xs text-sm leading-6 text-ink/70">
        Add them one at a time, or paste a whole list from notes, a spreadsheet,
        or an AI chat. Both buttons are at the bottom.
      </p>
    </div>
  )
}

function TagBadge({ difficulty }: { readonly difficulty: WordDifficulty }) {
  return (
    <span
      className={cx(
        'shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold',
        TAG_STYLES[difficulty],
      )}
    >
      {DIFFICULTY_LABELS[difficulty]}
    </span>
  )
}

function WordRow({
  number,
  word,
  onEdit,
}: {
  readonly number: number
  readonly word: PackWord
  readonly onEdit: () => void
}) {
  return (
    <div className="flex gap-2.5 px-3 py-2.5">
      <span className="w-6 shrink-0 pt-0.5 text-right text-[13px] tabular-nums text-ink/50">
        {number}
      </span>
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit ${word.term}`}
          className="flex min-h-7 w-full items-center gap-2 rounded-md text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35"
        >
          <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">
            {word.term}
          </span>
          {word.difficulty ? <TagBadge difficulty={word.difficulty} /> : null}
        </button>
        {word.definition ? <Definition text={word.definition} /> : null}
      </div>
    </div>
  )
}

function Definition({ text }: { readonly text: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  const [open, setOpen] = useState(false)
  const [clamped, setClamped] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (element === null) return
    const observer = new ResizeObserver(() => {
      setClamped(element.scrollHeight > element.clientHeight + 1)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [text])

  return (
    <div>
      <p
        ref={ref}
        className={cx('text-sm leading-5 text-ink/70', !open && 'line-clamp-2')}
      >
        {text}
      </p>
      {clamped || open ? (
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="min-h-7 text-[13px] font-semibold text-accent"
        >
          {open ? 'less' : 'more'}
        </button>
      ) : null}
    </div>
  )
}

interface Draft {
  readonly term: string
  readonly definition: string
  readonly difficulty: WordDifficulty | null
}

function draftOf(word: PackWord | null): Draft {
  return {
    term: word?.term ?? '',
    definition: word?.definition ?? '',
    difficulty: word?.difficulty ?? null,
  }
}

function draftProblem(
  draft: Draft,
  others: readonly PackWord[],
): string | null {
  const word = cleanPackWord({ term: draft.term })
  if (word === null) {
    return draft.term.trim().length < WORD_PACK_LIMITS.minTermLength
      ? `A word needs at least ${WORD_PACK_LIMITS.minTermLength} letters.`
      : `Keep words to ${WORD_PACK_LIMITS.maxTermLength} letters or fewer.`
  }
  const seen = createSameWordSet()
  for (const other of others) seen.add(other.term)
  return seen.has(word.term) ? 'That word is already in this pack.' : null
}

function WordFields({
  draft,
  onChange,
  problem,
  onSubmit,
  autoFocus,
}: {
  readonly draft: Draft
  readonly onChange: (draft: Draft) => void
  readonly problem: string | null
  readonly onSubmit: () => void
  readonly autoFocus?: boolean
}) {
  const termId = useId()
  const definitionId = useId()
  const termRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!autoFocus) return
    termRef.current?.focus()
    termRef.current?.scrollIntoView({ block: 'center' })
  }, [autoFocus])

  return (
    <div className="grid gap-3">
      <div className="grid gap-1">
        <label
          htmlFor={termId}
          className="text-[13px] font-semibold text-ink/70"
        >
          Word
        </label>
        <input
          ref={termRef}
          id={termId}
          value={draft.term}
          maxLength={WORD_PACK_LIMITS.maxTermLength + 8}
          autoCapitalize="off"
          enterKeyHint="done"
          aria-invalid={problem !== null}
          aria-describedby={problem ? `${termId}-problem` : undefined}
          onChange={(event) => onChange({ ...draft, term: event.target.value })}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              onSubmit()
            }
          }}
          className={cx(FIELD_CLASS, 'h-11')}
        />
        {problem ? (
          <p
            id={`${termId}-problem`}
            className="text-[13px] font-semibold text-bad-ink"
          >
            {problem}
          </p>
        ) : null}
      </div>
      <div className="grid gap-1">
        <label
          htmlFor={definitionId}
          className="flex items-baseline justify-between text-[13px] font-semibold text-ink/70"
        >
          <span>Definition (optional)</span>
          {draft.definition.length > 100 ? (
            <span className="font-normal tabular-nums">
              {Array.from(draft.definition).length}/140
            </span>
          ) : null}
        </label>
        <textarea
          id={definitionId}
          value={draft.definition}
          rows={2}
          maxLength={160}
          onChange={(event) =>
            onChange({ ...draft, definition: event.target.value })
          }
          className={cx(FIELD_CLASS, 'resize-y py-2 text-[15px] leading-6')}
        />
      </div>
      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 text-[13px] font-semibold text-ink/70">
          Difficulty
        </legend>
        <div className="flex flex-wrap gap-1.5">
          {[null, ...WORD_DIFFICULTIES].map((option) => {
            const on = draft.difficulty === option
            return (
              <button
                key={option ?? 'none'}
                type="button"
                aria-pressed={on}
                onClick={() => onChange({ ...draft, difficulty: option })}
                className={cx(
                  'min-h-9 rounded-full border px-3 text-sm font-semibold',
                  on
                    ? 'border-ink bg-ink text-paper'
                    : 'border-ink/15 bg-surface text-ink hover:bg-ink/[0.03]',
                )}
              >
                {option === null ? 'No tag' : DIFFICULTY_LABELS[option]}
              </button>
            )
          })}
        </div>
      </fieldset>
    </div>
  )
}

function FormBox({ children }: { readonly children: ReactNode }) {
  return <div className="bg-accent/5 px-3 py-3">{children}</div>
}

function EditWord({
  pack,
  index,
  word,
  onDone,
  onDeleted,
}: {
  readonly pack: WordPack
  readonly index: number
  readonly word: PackWord
  readonly onDone: () => void
  readonly onDeleted: () => void
}) {
  const [draft, setDraft] = useState(() => draftOf(word))
  const [problem, setProblem] = useState<string | null>(null)
  const others = pack.words.filter((_, at) => at !== index)

  const save = () => {
    const issue = draftProblem(draft, others)
    if (issue !== null) {
      setProblem(issue)
      return
    }
    updatePackWord(pack.id, index, {
      term: draft.term,
      definition: draft.definition,
      difficulty: draft.difficulty,
    })
    onDone()
  }

  return (
    <FormBox>
      <WordFields
        draft={draft}
        onChange={(next) => {
          setDraft(next)
          setProblem(null)
        }}
        problem={problem}
        onSubmit={save}
        autoFocus
      />
      <div className="mt-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            removePackWord(pack.id, index)
            onDeleted()
          }}
          className="min-h-11 text-[15px] font-semibold text-bad-ink"
        >
          Delete word
        </button>
        <Button onClick={save}>Done</Button>
      </div>
    </FormBox>
  )
}

function AddWord({
  pack,
  onClose,
  onAdded,
}: {
  readonly pack: WordPack
  readonly onClose: () => void
  readonly onAdded: (term: string) => void
}) {
  const [draft, setDraft] = useState(() => draftOf(null))
  const [problem, setProblem] = useState<string | null>(null)
  const [round, setRound] = useState(0)

  const add = () => {
    const issue = draftProblem(draft, pack.words)
    if (issue !== null) {
      setProblem(issue)
      return
    }
    const result = addWordsToPack(pack.id, [draft])
    if (result.overLimit > 0) {
      setProblem(
        `This pack is full at ${WORD_PACK_LIMITS.maxWordsPerPack} words.`,
      )
      return
    }
    onAdded(draft.term.trim())
    setDraft(draftOf(null))
    setRound((value) => value + 1)
  }

  return (
    <FormBox>
      <p className="mb-2 text-[15px] font-bold">New word</p>
      <WordFields
        key={round}
        draft={draft}
        onChange={(next) => {
          setDraft(next)
          setProblem(null)
        }}
        problem={problem}
        onSubmit={add}
        autoFocus
      />
      <div className="mt-3 flex items-center justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
        <Button onClick={add}>Add word</Button>
      </div>
    </FormBox>
  )
}

function DeletePack({
  pack,
  onDelete,
}: {
  readonly pack: WordPack
  readonly onDelete: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="mt-8 border-t border-ink/10 pt-3">
      {confirming ? (
        <div className="grid gap-2">
          <p className="text-sm leading-6">
            Delete “{pack.name}” and its {plural(pack.words.length, 'word')}?
            This cannot be undone.
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              Keep it
            </Button>
            <Button variant="dark" onClick={onDelete}>
              Delete pack
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="min-h-11 text-[15px] font-semibold text-bad-ink"
        >
          Delete pack
        </button>
      )}
    </div>
  )
}
