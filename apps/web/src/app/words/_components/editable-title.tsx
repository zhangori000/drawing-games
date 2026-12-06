'use client'

import { useId, useRef, useState } from 'react'

import { PencilIcon } from './words-ui'

/**
 * A page title that is also its rename field, used the same way for word
 * packs and folders. The dashed underline and the pencil say it can be
 * changed; a tap on either starts editing, and leaving the field saves.
 */
export function EditableTitle({
  value,
  label,
  maxLength,
  selectAllWhen,
  onSave,
}: {
  readonly value: string
  readonly label: string
  readonly maxLength: number
  /** Select the whole name on focus while it is still this placeholder. */
  readonly selectAllWhen?: string
  readonly onSave: (name: string) => void
}) {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState(value)

  const save = () => {
    const trimmed = text.trim()
    if (trimmed === '') {
      setText(value)
      return
    }
    setText(trimmed)
    if (trimmed !== value) onSave(trimmed)
  }

  return (
    <div className="mt-2 flex items-center gap-1">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        ref={inputRef}
        id={id}
        value={text}
        maxLength={maxLength}
        onChange={(event) => setText(event.target.value)}
        onFocus={(event) => {
          if (selectAllWhen !== undefined && value === selectAllWhen) {
            event.currentTarget.select()
          }
        }}
        onBlur={save}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
          if (event.key === 'Escape') {
            setText(value)
            event.currentTarget.blur()
          }
        }}
        enterKeyHint="done"
        className="min-w-0 flex-1 border-b-2 border-dashed border-ink/15 bg-transparent py-1 text-[28px] font-bold leading-tight tracking-[-0.03em] outline-none hover:border-ink/30 focus:border-solid focus:border-accent"
      />
      <button
        type="button"
        aria-label={`Rename: ${value}`}
        onClick={() => {
          inputRef.current?.focus()
          inputRef.current?.select()
        }}
        className="grid size-11 shrink-0 place-items-center rounded-xl text-ink/55 hover:bg-ink/5 hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35"
      >
        <PencilIcon className="size-5" />
      </button>
    </div>
  )
}
