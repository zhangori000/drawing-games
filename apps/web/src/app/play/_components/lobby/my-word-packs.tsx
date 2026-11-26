'use client'

import Link from 'next/link'
import { useState } from 'react'

import { cx } from '@/components/ui/cx'
import { plural } from '@/lib/plural'
import { useWordPackLibrary } from '@/lib/use-word-packs'
import {
  packsInFolder,
  type WordPack,
  type WordPackLibrary,
} from '@/lib/word-packs'

import { CUSTOM_WORD_LIMITS } from '../../_lib/custom-words'
import {
  addPackToList,
  customWordKeys,
  packInList,
  removePackFromList,
} from '../../_lib/word-pack-toggle'

interface PackGroup {
  readonly id: string
  readonly name: string | null
  readonly packs: readonly WordPack[]
}

function groupsOf(library: WordPackLibrary): PackGroup[] {
  const withWords = (packs: readonly WordPack[]) =>
    packs.filter((pack) => pack.words.length > 0)
  const groups: PackGroup[] = library.folders.map((folder) => ({
    id: folder.id,
    name: folder.name,
    packs: withWords(packsInFolder(library, folder.id)),
  }))
  groups.push({
    id: 'not-in-a-folder',
    name: library.folders.length > 0 ? 'Not in a folder' : null,
    packs: withWords(packsInFolder(library, null)),
  })
  return groups.filter((group) => group.packs.length > 0)
}

/**
 * The host's own word packs, saved in this browser, as switches that put a
 * pack's words (and definitions) into the room's custom words.
 */
export function MyWordPacks({
  saved,
  onChange,
}: {
  readonly saved: readonly string[]
  readonly onChange: (words: readonly string[]) => void
}) {
  const library = useWordPackLibrary()
  const [note, setNote] = useState<string | null>(null)
  if (library === null) return null

  const keys = customWordKeys(saved)
  const groups = groupsOf(library)
  const allPacks = groups.flatMap((group) => group.packs)

  const toggle = (pack: WordPack) => {
    const { state } = packInList(pack, keys)
    if (state === 'on') {
      const stillOn = allPacks.filter(
        (other) =>
          other.id !== pack.id && packInList(other, keys).state === 'on',
      )
      onChange(removePackFromList(saved, pack, stillOn))
      setNote(`Took out “${pack.name}”.`)
      return
    }
    const result = addPackToList(saved, pack)
    onChange(result.words)
    setNote(
      [
        `Added ${plural(result.added, 'word')} from “${pack.name}”.`,
        result.notAdded > 0
          ? `${plural(result.notAdded, 'word')} did not fit: a room holds ${CUSTOM_WORD_LIMITS.maxCount} custom words.`
          : null,
        result.shortened
          ? 'Some definitions were shortened so the list fits.'
          : null,
      ]
        .filter(Boolean)
        .join(' '),
    )
  }

  return (
    <div className="grid gap-2" data-testid="my-word-packs">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold">My words</h3>
        <Link
          href="/words"
          target="_blank"
          rel="noopener"
          className="text-sm font-semibold text-[#3b2fc2] underline-offset-2 hover:underline"
        >
          {groups.length === 0 ? 'Make a word pack' : 'Edit packs'}
          <span className="sr-only"> (opens in a new tab)</span>
        </Link>
      </div>
      {groups.length === 0 ? (
        <p className="text-sm leading-6 text-black/60">
          Make your own word packs, with definitions if you like, and turn them
          on here.
        </p>
      ) : (
        groups.map((group) => (
          <div key={group.id} className="grid gap-1.5">
            {group.name ? (
              <p className="text-xs font-semibold text-black/55">
                {group.name}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-1.5">
              {group.packs.map((pack) => {
                const { state, present } = packInList(pack, keys)
                return (
                  <button
                    key={pack.id}
                    type="button"
                    aria-pressed={state === 'on'}
                    onClick={() => toggle(pack)}
                    className={cx(
                      'inline-flex min-h-10 max-w-full items-center gap-1.5 rounded-full border px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#5c4cf2]/35',
                      state === 'on'
                        ? 'border-[#181713] bg-[#181713] text-white'
                        : state === 'some'
                          ? 'border-[#181713] bg-white text-[#181713]'
                          : 'border-black/15 bg-white text-[#181713] hover:bg-black/[0.03]',
                    )}
                  >
                    {state === 'on' ? <span aria-hidden="true">✓</span> : null}
                    <span className="min-w-0 truncate">{pack.name}</span>
                    <span className="shrink-0 tabular-nums opacity-70">
                      {state === 'some'
                        ? `${present}/${pack.words.length}`
                        : pack.words.length}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        ))
      )}
      <p aria-live="polite" className="text-xs leading-5 text-black/60">
        {note}
      </p>
    </div>
  )
}
