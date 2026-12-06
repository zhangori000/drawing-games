import type { PasswordWarning } from '@drawing-games/protocol'
import Link from 'next/link'

import {
  passwordWarningShortText,
  SECURITY_SECTION_HREF,
} from '@/lib/account/account-text'

/**
 * One short line on /me while the password from this sign-in is short or
 * leaked, linking to the Security block on /account. Nothing otherwise.
 */
export function PasswordWarningLine({
  warning,
}: {
  readonly warning: PasswordWarning | null
}) {
  if (!warning) return null
  return (
    <p className="mt-4 text-sm">
      <Link
        href={SECURITY_SECTION_HREF}
        className="font-bold underline underline-offset-4"
      >
        {passwordWarningShortText(warning)}
      </Link>
    </p>
  )
}
