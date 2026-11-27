'use client'

import { useState } from 'react'

import type { SettingsDraft } from '../../_lib/use-settings-draft'
import { LibraryImport } from './library-import'
import { MyWordPacks } from './my-word-packs'

/**
 * The host's My words packs, saved in this browser, as switches that put a
 * pack's words and definitions into this room's words. The older Word Library
 * is reached only through its import sheet.
 */
export function MyPacks({
  draft,
  editable,
}: {
  readonly draft: SettingsDraft
  readonly editable: boolean
}) {
  const [importing, setImporting] = useState(false)
  const saved = draft.settings.customWords

  if (!editable) {
    return (
      <p className="text-sm leading-6 text-ink/60">
        The host can turn on word packs they made in My words.
      </p>
    )
  }

  const save = (words: readonly string[]) => {
    draft.update({ customWords: words })
    void draft.flush()
  }

  return (
    <div className="grid gap-2">
      <MyWordPacks saved={saved} onChange={save} />
      <button
        type="button"
        onClick={() => setImporting(true)}
        className="inline-flex min-h-11 items-center justify-self-start rounded-lg px-2 text-sm font-bold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35"
      >
        Import from Word Library
      </button>
      <LibraryImport
        open={importing}
        onClose={() => setImporting(false)}
        existing={saved}
        onImport={save}
      />
    </div>
  )
}
