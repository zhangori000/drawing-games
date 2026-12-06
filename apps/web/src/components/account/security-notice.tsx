import type { AccountSignInMethods } from '@drawing-games/protocol'

import { waysInLeftText } from '@/lib/account/security-text'

/**
 * The Security block's notice after a change. After a password change or
 * signing out other devices it also names the ways in that still work. That
 * line is built from the account's current methods on every render, never
 * saved as text, so removing a passkey or Google below updates it at once
 * (third review, R2-X4).
 */
export function SecurityNotice({
  notice,
  waysInLeftOf,
}: {
  readonly notice: string
  /** The account's current methods when the ways-in line should show, otherwise null. */
  readonly waysInLeftOf: AccountSignInMethods | null
}) {
  const waysInLeft = waysInLeftOf === null ? null : waysInLeftText(waysInLeftOf)
  return (
    <div role="status" className="mt-3 text-sm">
      <p className="font-bold text-good-ink">{notice}</p>
      {waysInLeft ? <p className="mt-1">{waysInLeft}</p> : null}
    </div>
  )
}
