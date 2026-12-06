'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { ReactNode } from 'react'

import { previousPath } from '@/lib/navigation/previous-path'

/**
 * A "‹ Parent page" link. When the parent is the page the person came from,
 * it goes back instead of pushing the parent again, so the browser's Back
 * afterwards does not return them to the page they just left.
 */
export function BackLink({
  href,
  className,
  children,
}: {
  readonly href: string
  readonly className?: string
  readonly children: ReactNode
}) {
  const router = useRouter()
  return (
    <Link
      href={href}
      className={className}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) {
          return
        }
        const target = new URL(href, window.location.href).pathname
        if (previousPath() === target && window.history.length > 1) {
          event.preventDefault()
          router.back()
        }
      }}
    >
      {children}
    </Link>
  )
}
