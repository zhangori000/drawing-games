'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useId, useState } from 'react'

import { Button } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'
import { Modal } from '@/components/ui/modal'
import {
  FOLDER_COLORS,
  createFolder,
  createPack,
  packsInFolder,
  wordCountOf,
  type FolderColor,
  type WordPack,
  type WordPackLibrary,
} from '@/lib/word-packs'

import { useWordPackLibrary } from '@/lib/use-word-packs'
import {
  ChevronRightIcon,
  ClipboardIcon,
  FOLDER_COLOR_STYLES,
  FolderMark,
  ListBox,
  NewFolderIcon,
  PlusIcon,
  SearchIcon,
  SectionLabel,
  WordsShell,
  plural,
} from './_components/words-ui'

const LOOSE_PACKS_SHOWN = 4

export function MyWordsClient() {
  const library = useWordPackLibrary()
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [folderOpen, setFolderOpen] = useState(false)
  const [showAllLoose, setShowAllLoose] = useState(false)
  const searchId = useId()

  const newPack = (paste = false) => {
    const packId = createPack('New pack')
    if (packId !== null) {
      router.push(`/words/pack/${packId}${paste ? '?paste=1' : ''}`)
    }
  }

  return (
    <WordsShell back={{ href: '/', label: 'Home' }}>
      <div className="mt-1 flex items-center justify-between gap-3">
        <h1 className="text-[32px] font-bold tracking-[-0.03em]">My words</h1>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            aria-label="New folder"
            onClick={() => setFolderOpen(true)}
            className="grid size-11 place-items-center rounded-xl border border-ink/10 bg-surface text-ink hover:bg-ink/[0.03] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35"
          >
            <NewFolderIcon className="size-5" />
          </button>
          <Button size="sm" onClick={() => newPack()}>
            <PlusIcon className="size-[18px]" />
            New pack
          </Button>
        </div>
      </div>
      <p className="mt-1 text-sm leading-6 text-ink/70">
        Your own word packs. Add definitions if you want them.
      </p>
      <Link
        href="/words/community"
        className="mt-3 flex min-h-[56px] items-center gap-3 rounded-[14px] border border-ink/[0.08] bg-surface px-3.5 hover:bg-ink/[0.02] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35"
      >
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-[9px] bg-accent/10 text-lg"
        >
          🌍
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-base font-semibold">Community word packs</span>
          <span className="text-[13px] text-ink/70">
            Packs other players shared
          </span>
        </span>
        <ChevronRightIcon className="size-4 text-ink/50" />
      </Link>

      {library === null ? (
        <p className="mt-8 text-sm text-ink/70">Loading your words…</p>
      ) : library.packs.length === 0 && library.folders.length === 0 ? (
        <EmptyState onNewPack={() => newPack()} onPaste={() => newPack(true)} />
      ) : (
        <>
          <div className="mt-4">
            <label htmlFor={searchId} className="sr-only">
              Search packs and words
            </label>
            <div className="flex h-11 items-center gap-2 rounded-xl bg-ink/[0.06] px-3">
              <SearchIcon className="size-[18px] text-ink/70" />
              <input
                id={searchId}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search packs and words"
                className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-ink/45"
              />
            </div>
          </div>

          {query.trim() !== '' ? (
            <SearchResults library={library} query={query} />
          ) : (
            <>
              {library.folders.length > 0 ? (
                <section className="mt-5">
                  <SectionLabel>Folders</SectionLabel>
                  <ListBox>
                    {library.folders.map((folder) => {
                      const packs = packsInFolder(library, folder.id)
                      return (
                        <Link
                          key={folder.id}
                          href={`/words/folder/${folder.id}`}
                          className="flex min-h-[60px] items-center gap-3 px-3.5 hover:bg-ink/[0.02]"
                        >
                          <FolderMark color={folder.color} />
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate text-base font-semibold">
                              {folder.name}
                            </span>
                            <span className="text-[13px] text-ink/70">
                              {plural(packs.length, 'pack')} ·{' '}
                              {plural(wordCountOf(packs), 'word')}
                            </span>
                          </span>
                          <ChevronRightIcon className="size-4 text-ink/50" />
                        </Link>
                      )
                    })}
                  </ListBox>
                </section>
              ) : null}

              <LoosePacks
                packs={packsInFolder(library, null)}
                showAll={showAllLoose}
                onShowAll={() => setShowAllLoose(true)}
              />
            </>
          )}

          <p className="mt-6 text-[13px] leading-5 text-ink/70">
            Saved in this browser. Keeping them on every device with your
            account is coming next.
          </p>
        </>
      )}

      <NewFolderModal
        open={folderOpen}
        onClose={() => setFolderOpen(false)}
        onCreated={(folderId) => {
          setFolderOpen(false)
          router.push(`/words/folder/${folderId}`)
        }}
      />
    </WordsShell>
  )
}

function LoosePacks({
  packs,
  showAll,
  onShowAll,
}: {
  readonly packs: readonly WordPack[]
  readonly showAll: boolean
  readonly onShowAll: () => void
}) {
  if (packs.length === 0) return null
  const shown = showAll ? packs : packs.slice(0, LOOSE_PACKS_SHOWN)
  return (
    <section className="mt-5">
      <SectionLabel aside={plural(packs.length, 'pack')}>
        Not in a folder
      </SectionLabel>
      <ListBox>
        {shown.map((pack) => (
          <PackRow key={pack.id} pack={pack} />
        ))}
        {shown.length < packs.length ? (
          <button
            type="button"
            onClick={onShowAll}
            className="flex min-h-12 w-full items-center justify-between px-3.5 text-[15px] font-semibold text-accent hover:bg-ink/[0.02]"
          >
            Show all {packs.length}
            <ChevronRightIcon className="size-4" />
          </button>
        ) : null}
      </ListBox>
    </section>
  )
}

export function PackRow({ pack }: { readonly pack: WordPack }) {
  const withDefinitions = pack.words.filter(
    (word) => word.definition !== null,
  ).length
  return (
    <Link
      href={`/words/pack/${pack.id}`}
      className="flex min-h-[58px] items-center gap-3 px-3.5 py-2 hover:bg-ink/[0.02]"
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-base font-semibold">{pack.name}</span>
        <span className="text-[13px] text-ink/70">
          {plural(pack.words.length, 'word')}
          {withDefinitions > 0
            ? withDefinitions === pack.words.length
              ? ' · all with definitions'
              : ` · ${withDefinitions} with definitions`
            : ''}
        </span>
      </span>
      <ChevronRightIcon className="size-4 text-ink/50" />
    </Link>
  )
}

function SearchResults({
  library,
  query,
}: {
  readonly library: WordPackLibrary
  readonly query: string
}) {
  const needle = query.trim().toLowerCase()
  const matches = library.packs.filter(
    (pack) =>
      pack.name.toLowerCase().includes(needle) ||
      pack.words.some(
        (word) =>
          word.term.toLowerCase().includes(needle) ||
          (word.definition ?? '').toLowerCase().includes(needle),
      ),
  )
  return (
    <section className="mt-5">
      <SectionLabel aside={plural(matches.length, 'pack')}>
        Results
      </SectionLabel>
      {matches.length === 0 ? (
        <p className="text-sm text-ink/70">No pack has that word yet.</p>
      ) : (
        <ListBox>
          {matches.map((pack) => (
            <PackRow key={pack.id} pack={pack} />
          ))}
        </ListBox>
      )}
    </section>
  )
}

function EmptyState({
  onNewPack,
  onPaste,
}: {
  readonly onNewPack: () => void
  readonly onPaste: () => void
}) {
  return (
    <section className="mt-6 rounded-[14px] border border-ink/[0.08] bg-surface p-4">
      <h2 className="text-lg font-bold">No word packs yet</h2>
      <p className="mt-1 text-sm leading-6 text-ink/70">
        Make one for a game night, family jokes, a book club, a class you are
        studying for, anything. Then play it in any room you host.
      </p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Button onClick={onNewPack}>
          <PlusIcon className="size-[18px]" />
          Make a word pack
        </Button>
        <Button variant="secondary" onClick={onPaste}>
          <ClipboardIcon className="size-[18px]" />
          Paste words
        </Button>
      </div>
    </section>
  )
}

export function NewFolderModal({
  open,
  onClose,
  onCreated,
}: {
  readonly open: boolean
  readonly onClose: () => void
  readonly onCreated: (folderId: string) => void
}) {
  const nameId = useId()
  const [name, setName] = useState('')
  const [color, setColor] = useState<FolderColor>('blue')

  const create = () => {
    const folderId = createFolder(name, color)
    if (folderId === null) return
    setName('')
    setColor('blue')
    onCreated(folderId)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New folder"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={create}>Create folder</Button>
        </>
      }
    >
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          create()
        }}
      >
        <div className="grid gap-1">
          <label
            htmlFor={nameId}
            className="text-[13px] font-semibold text-ink/70"
          >
            Name
          </label>
          <input
            id={nameId}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Game nights, CS 201, Book club…"
            maxLength={60}
            className="h-12 rounded-xl border border-ink/15 bg-surface px-3 text-base outline-none focus:ring-4 focus:ring-accent/25"
          />
        </div>
        <fieldset className="grid gap-2">
          <legend className="text-[13px] font-semibold text-ink/70">
            Color
          </legend>
          <div className="flex flex-wrap gap-2">
            {FOLDER_COLORS.map((option) => {
              const style = FOLDER_COLOR_STYLES[option]
              const on = option === color
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={on}
                  aria-label={style.label}
                  onClick={() => setColor(option)}
                  className={cx(
                    'grid size-11 place-items-center rounded-full border-2',
                    on ? 'border-ink' : 'border-transparent',
                  )}
                  style={{ background: style.bg, color: style.fg }}
                >
                  {on ? <span aria-hidden="true">✓</span> : null}
                </button>
              )
            })}
          </div>
        </fieldset>
      </form>
    </Modal>
  )
}
