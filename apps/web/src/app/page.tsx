import Link from 'next/link'

import { AccountChip } from '@/components/home/account-chip'
import { FreePlanNote } from '@/components/home/free-plan-note'
import { HomeActions } from '@/components/home/home-actions'

const FOOTER_LINK_CLASS =
  'inline-flex min-h-11 items-center underline-offset-4 hover:text-[#181713] hover:underline'

export default function Home() {
  return (
    <main className="flex min-h-dvh flex-col bg-[#f5f0e8] text-[#181713]">
      <header className="mx-auto flex w-full max-w-xl items-center justify-between gap-3 px-4 py-3">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-3 text-sm font-bold tracking-[-0.03em]"
        >
          <span
            aria-hidden="true"
            className="grid size-9 place-items-center rounded-xl bg-[#181713] text-lg text-[#fbf3cf]"
          >
            D
          </span>
          <span>drawing.games</span>
        </Link>
        <AccountChip />
      </header>

      <section className="mx-auto w-full max-w-xl flex-1 px-4 pb-10 pt-6 sm:pt-16">
        <h1 className="text-4xl font-bold tracking-[-0.04em]">Dual Draw</h1>
        <p className="mt-2 text-base leading-7 text-black/65">
          A drawing game for two teams.
        </p>
        <div className="mt-6">
          <HomeActions />
        </div>
        <FreePlanNote />
      </section>

      <footer className="mx-auto w-full max-w-xl px-4 pb-4 text-sm text-black/60">
        <nav aria-label="Tools" className="flex flex-wrap gap-x-5">
          <Link href="/words" className={FOOTER_LINK_CLASS}>
            My words
          </Link>
          <Link href="/me" className={FOOTER_LINK_CLASS}>
            Your stats
          </Link>
          <Link href="/admin/words" className={FOOTER_LINK_CLASS}>
            Word library
          </Link>
          <Link href="/games/dual-draw/lab" className={FOOTER_LINK_CLASS}>
            Canvas lab
          </Link>
        </nav>
      </footer>
    </main>
  )
}
