import Link from 'next/link'

import { cx } from '@/components/ui/cx'

import { ADMIN_PAGES, type AdminPage } from './admin-pages'

/**
 * The developer pages, one tap from each other. The page you are on is
 * marked, not linked.
 */
export function AdminLinks({ current }: { readonly current: AdminPage }) {
  return (
    <nav aria-label="Developer pages" className="mt-1">
      <ul className="flex flex-wrap gap-1.5">
        {ADMIN_PAGES.map((page) => (
          <li key={page.id}>
            {page.id === current ? (
              <span
                aria-current="page"
                className="inline-flex min-h-9 items-center rounded-full bg-ink px-3 text-[13px] font-semibold text-paper"
              >
                {page.label}
              </span>
            ) : (
              <Link
                href={page.href}
                className={cx(
                  'inline-flex min-h-9 items-center rounded-full border border-ink/15 px-3 text-[13px] font-semibold text-ink/80',
                  'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35',
                )}
              >
                {page.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </nav>
  )
}
