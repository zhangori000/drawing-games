'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'
import { Modal } from '@/components/ui/modal'
import {
  FOLDER_COLORS,
  createPack,
  deleteFolder,
  packsInFolder,
  updateFolder,
  updatePack,
  wordCountOf,
  type WordFolder,
  type WordPackLibrary,
} from '@/lib/word-packs'

import { useWordPackLibrary } from '@/lib/use-word-packs'
import { EditableTitle } from '../../_components/editable-title'
import {
  FOLDER_COLOR_STYLES,
  FolderMark,
  ListBox,
  MoreIcon,
  PlusIcon,
  SectionLabel,
  WordsShell,
  plural,
} from '../../_components/words-ui'
import { PackRow } from '../../my-words-client'
import { navigateFromOverlay } from '@/lib/navigation/back-button'

export function FolderClient({ folderId }: { readonly folderId: string }) {
  const library = useWordPackLibrary()
  const router = useRouter()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [moveOpen, setMoveOpen] = useState(false)

  const folder = library?.folders.find((entry) => entry.id === folderId) ?? null

  if (library === null) {
    return (
      <WordsShell back={{ href: '/words', label: 'My words' }}>
        <p className="mt-8 text-sm text-ink/70">Loading your words…</p>
      </WordsShell>
    )
  }

  if (folder === null) {
    return (
      <WordsShell back={{ href: '/words', label: 'My words' }}>
        <h1 className="mt-4 text-2xl font-bold">This folder is not here</h1>
        <p className="mt-2 text-sm leading-6 text-ink/70">
          It may have been deleted, or made in another browser.
        </p>
      </WordsShell>
    )
  }

  const packs = packsInFolder(library, folder.id)
  const elsewhere = library.packs.filter((pack) => pack.folderId !== folder.id)
  const newPack = () => {
    const packId = createPack('New pack', folder.id)
    if (packId !== null) router.push(`/words/pack/${packId}`)
  }

  return (
    <WordsShell back={{ href: '/words', label: 'My words' }}>
      <div className="mt-2 flex items-start justify-between gap-3">
        <FolderMark color={folder.color} size="lg" />
        <button
          type="button"
          aria-label="Folder color and delete"
          onClick={() => setSettingsOpen(true)}
          className="grid size-11 place-items-center rounded-xl border border-ink/10 bg-surface hover:bg-ink/[0.03] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35"
        >
          <MoreIcon className="size-5" />
        </button>
      </div>
      <h1 className="sr-only">{folder.name}</h1>
      <EditableTitle
        key={folder.id}
        value={folder.name}
        label="Folder name"
        maxLength={60}
        onSave={(name) => updateFolder(folder.id, { name })}
      />
      <p className="mt-1 text-sm text-ink/70">
        {plural(packs.length, 'word pack')} ·{' '}
        {plural(wordCountOf(packs), 'word')}
      </p>

      <div className="mt-4 flex gap-2">
        <Button className="flex-1" onClick={newPack}>
          <PlusIcon className="size-[18px]" />
          New pack
        </Button>
        {elsewhere.length > 0 ? (
          <Button variant="secondary" onClick={() => setMoveOpen(true)}>
            Move packs here
          </Button>
        ) : null}
      </div>

      <section className="mt-5">
        <SectionLabel>Word packs</SectionLabel>
        {packs.length === 0 ? (
          <p className="text-sm leading-6 text-ink/70">
            {elsewhere.length > 0
              ? 'No packs here yet. Make one, or move packs you already have.'
              : 'No packs here yet.'}
          </p>
        ) : (
          <ListBox>
            {packs.map((pack) => (
              <PackRow key={pack.id} pack={pack} />
            ))}
          </ListBox>
        )}
      </section>

      <FolderSettings
        folder={folder}
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onDeleted={() => {
          navigateFromOverlay()
          router.replace('/words')
        }}
      />
      <MovePacksHere
        folder={folder}
        library={library}
        open={moveOpen}
        onClose={() => setMoveOpen(false)}
      />
    </WordsShell>
  )
}

function FolderSettings({
  folder,
  open,
  onClose,
  onDeleted,
}: {
  readonly folder: WordFolder
  readonly open: boolean
  readonly onClose: () => void
  readonly onDeleted: () => void
}) {
  const [confirming, setConfirming] = useState(false)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Folder settings"
      description="To rename the folder, tap its name."
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <div className="grid gap-4">
        <fieldset className="grid gap-2">
          <legend className="text-[13px] font-semibold text-ink/70">
            Color
          </legend>
          <div className="flex flex-wrap gap-2">
            {FOLDER_COLORS.map((option) => {
              const style = FOLDER_COLOR_STYLES[option]
              const on = option === folder.color
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={on}
                  aria-label={style.label}
                  onClick={() => updateFolder(folder.id, { color: option })}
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
        <div className="border-t border-ink/10 pt-3">
          {confirming ? (
            <div className="grid gap-2">
              <p className="text-sm leading-6">
                Delete this folder? Its packs stay in My words, outside any
                folder.
              </p>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  onClick={() => setConfirming(false)}
                >
                  Keep it
                </Button>
                <Button
                  variant="dark"
                  onClick={() => {
                    deleteFolder(folder.id)
                    onClose()
                    onDeleted()
                  }}
                >
                  Delete folder
                </Button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="min-h-11 text-[15px] font-semibold text-bad-ink"
            >
              Delete folder
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}

function MovePacksHere({
  folder,
  library,
  open,
  onClose,
}: {
  readonly folder: WordFolder
  readonly library: WordPackLibrary
  readonly open: boolean
  readonly onClose: () => void
}) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const folderName = (folderId: string | null) =>
    library.folders.find((entry) => entry.id === folderId)?.name ??
    'Not in a folder'
  // Packs with no folder come first: they are the ones most often looking
  // for a home.
  const candidates = library.packs
    .filter((pack) => pack.folderId !== folder.id)
    .sort(
      (left, right) =>
        Number(left.folderId !== null) - Number(right.folderId !== null),
    )
  const close = () => {
    setPicked(new Set())
    onClose()
  }
  const toggle = (packId: string) =>
    setPicked((current) => {
      const next = new Set(current)
      if (next.has(packId)) next.delete(packId)
      else next.add(packId)
      return next
    })

  return (
    <Modal
      open={open}
      onClose={close}
      title={`Move packs to ${folder.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button
            disabled={picked.size === 0}
            onClick={() => {
              for (const packId of picked) {
                updatePack(packId, { folderId: folder.id })
              }
              close()
            }}
          >
            {picked.size === 0 ? 'Move' : `Move ${plural(picked.size, 'pack')}`}
          </Button>
        </>
      }
    >
      <ul className="divide-y divide-ink/[0.07] rounded-xl border border-ink/[0.08] bg-surface">
        {candidates.map((pack) => {
          const on = picked.has(pack.id)
          return (
            <li key={pack.id}>
              <label className="flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => toggle(pack.id)}
                  className="size-5 shrink-0 accent-[var(--ink)]"
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-base font-semibold">
                    {pack.name}
                  </span>
                  <span className="text-[13px] text-ink/70">
                    {plural(pack.words.length, 'word')} ·{' '}
                    {folderName(pack.folderId)}
                  </span>
                </span>
              </label>
            </li>
          )
        })}
      </ul>
    </Modal>
  )
}
