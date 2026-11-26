'use client'

import { useRouter } from 'next/navigation'
import { useId, useState } from 'react'

import { Button } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'
import { Modal } from '@/components/ui/modal'
import {
  FOLDER_COLORS,
  createPack,
  deleteFolder,
  packsInFolder,
  updateFolder,
  wordCountOf,
  type WordFolder,
} from '@/lib/word-packs'

import { useWordPackLibrary } from '@/lib/use-word-packs'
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

export function FolderClient({ folderId }: { readonly folderId: string }) {
  const library = useWordPackLibrary()
  const router = useRouter()
  const [settingsOpen, setSettingsOpen] = useState(false)

  const folder = library?.folders.find((entry) => entry.id === folderId) ?? null

  if (library === null) {
    return (
      <WordsShell back={{ href: '/words', label: 'My words' }}>
        <p className="mt-8 text-sm text-[#5e5a53]">Loading your words…</p>
      </WordsShell>
    )
  }

  if (folder === null) {
    return (
      <WordsShell back={{ href: '/words', label: 'My words' }}>
        <h1 className="mt-4 text-2xl font-bold">This folder is not here</h1>
        <p className="mt-2 text-sm leading-6 text-[#5e5a53]">
          It may have been deleted, or made in another browser.
        </p>
      </WordsShell>
    )
  }

  const packs = packsInFolder(library, folder.id)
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
          aria-label="Folder settings"
          onClick={() => setSettingsOpen(true)}
          className="grid size-11 place-items-center rounded-xl border border-black/10 bg-[#fffdf7] hover:bg-black/[0.03] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#5c4cf2]/35"
        >
          <MoreIcon className="size-5" />
        </button>
      </div>
      <h1 className="mt-3 text-[28px] font-bold leading-tight tracking-[-0.03em]">
        {folder.name}
      </h1>
      <p className="mt-1 text-sm text-[#5e5a53]">
        {plural(packs.length, 'word pack')} ·{' '}
        {plural(wordCountOf(packs), 'word')}
      </p>

      <div className="mt-4">
        <Button block onClick={newPack}>
          <PlusIcon className="size-[18px]" />
          New pack in this folder
        </Button>
      </div>

      <section className="mt-5">
        <SectionLabel>Word packs</SectionLabel>
        {packs.length === 0 ? (
          <p className="text-sm leading-6 text-[#5e5a53]">
            No packs here yet. Make one, or move a pack here from its page.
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
        onDeleted={() => router.push('/words')}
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
  const nameId = useId()
  const [name, setName] = useState(folder.name)
  const [confirming, setConfirming] = useState(false)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Folder settings"
      footer={
        <Button
          onClick={() => {
            updateFolder(folder.id, { name })
            onClose()
          }}
        >
          Done
        </Button>
      }
    >
      <div className="grid gap-4">
        <div className="grid gap-1">
          <label
            htmlFor={nameId}
            className="text-[13px] font-semibold text-[#5e5a53]"
          >
            Name
          </label>
          <input
            id={nameId}
            value={name}
            maxLength={60}
            onChange={(event) => setName(event.target.value)}
            className="h-12 rounded-xl border border-black/15 bg-white px-3 text-base outline-none focus:ring-4 focus:ring-[#5c4cf2]/25"
          />
        </div>
        <fieldset className="grid gap-2">
          <legend className="text-[13px] font-semibold text-[#5e5a53]">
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
                    on ? 'border-[#181713]' : 'border-transparent',
                  )}
                  style={{ background: style.bg, color: style.fg }}
                >
                  {on ? <span aria-hidden="true">✓</span> : null}
                </button>
              )
            })}
          </div>
        </fieldset>
        <div className="border-t border-black/10 pt-3">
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
              className="min-h-11 text-[15px] font-semibold text-[#8a2e12]"
            >
              Delete folder
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}
