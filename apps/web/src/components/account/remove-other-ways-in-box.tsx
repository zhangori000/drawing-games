'use client'

import { useId } from 'react'

import { ONLY_WAY_IN_AFTER_BOX_TEXT } from '@/lib/account/security-text'

/**
 * The password change's box (ADR 0015, decision t). While it is ticked, one
 * line under it says the new password will be the only way in, with no
 * reset, so a player checks what they typed first (master-key review,
 * MK-UX-1).
 */
export function RemoveOtherWaysInBox({
  label,
  checked,
  onChange,
}: {
  readonly label: string
  readonly checked: boolean
  readonly onChange: (checked: boolean) => void
}) {
  const noteId = useId()
  return (
    <div className="grid gap-1">
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          aria-describedby={checked ? noteId : undefined}
          className="size-5 shrink-0 accent-[var(--ink)]"
        />
        {label}
      </label>
      {checked ? (
        <p id={noteId} className="pl-8 text-xs font-bold leading-5">
          {ONLY_WAY_IN_AFTER_BOX_TEXT}
        </p>
      ) : null}
    </div>
  )
}
