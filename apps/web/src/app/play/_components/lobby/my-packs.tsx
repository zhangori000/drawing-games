'use client'

import Link from 'next/link'
import { useState } from 'react'

import { plural } from '@/lib/plural'

import { mergeCustomWords } from '../../_lib/custom-words'
import type { SettingsDraft } from '../../_lib/use-settings-draft'
import {
  readWordLibrary,
  type LibraryCollection,
} from '../../_lib/word-library'

/**
 * Packs this player made in the Word Library. They live in this browser for
 * now; adding one copies its words into this room's words.
 */
export function MyPacks({
  draft,
  editable,
}: {
  readonly draft: SettingsDraft
  readonly editable: boolean
}) {
  // Only rendered inside the settings sheet, which mounts on the client.
  const [library] = useState<LibraryCollection[] | null>(readWordLibrary)
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set())
  const packs = (library ?? []).filter(
    (collection) => collection.terms.length > 0,
  )

  if (!editable) {
    return (
      <p className="text-sm leading-6 text-ink/60">
        The host can add packs they made. Make your own in the Word Library to
        bring them to rooms you host.
      </p>
    )
  }

  return (
    <div className="grid gap-2">
      {packs.length === 0 ? (
        <p className="text-sm leading-6 text-ink/60">
          You haven’t made a pack yet. Make one in the Word Library, then add it
          here.
        </p>
      ) : (
        <ul className="grid gap-1">
          {packs.map((pack) => {
            const merged = mergeCustomWords(
              draft.settings.customWords,
              pack.terms,
            )
            const done = added.has(pack.id) || merged.addedCount === 0
            return (
              <li
                key={pack.id}
                className="flex min-h-12 items-center gap-3 rounded-lg px-2"
              >
                <span className="min-w-0 flex-1">
                  <span className="block [overflow-wrap:anywhere] text-sm font-bold">
                    {pack.kind === 'master'
                      ? 'Everything in my library'
                      : pack.name}
                  </span>
                  <span className="block text-xs text-ink/55">
                    {plural(pack.terms.length, 'word')} · saved in this browser
                  </span>
                </span>
                {done ? (
                  <span className="shrink-0 text-sm font-bold text-good-ink">
                    Added ✓
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      draft.update({ customWords: merged.words })
                      void draft.flush()
                      setAdded((current) => new Set([...current, pack.id]))
                    }}
                    className="min-h-10 shrink-0 rounded-lg border border-ink/15 bg-surface px-3 text-sm font-bold hover:border-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35"
                  >
                    Add {merged.addedCount}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <Link
        href="/admin/words"
        target="_blank"
        className="inline-flex min-h-11 items-center justify-self-start rounded-lg px-2 text-sm font-bold underline underline-offset-4"
      >
        Make a new pack
      </Link>
    </div>
  )
}
