'use client'

import type { CommunityReportedPack } from '@drawing-games/protocol'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'

import { AdminKeyTooShort } from '@/app/admin/_components/admin-key-too-short'
import { AdminLinks } from '@/app/admin/_components/admin-links'
import { Button } from '@/components/ui/button'
import {
  forgetAdminKey,
  isAdminKeyTooShort,
  saveAdminKey,
  savedAdminKeyProblem,
  type AdminKeyProblem,
} from '@/lib/admin-key'
import {
  CommunityError,
  listReportedPacks,
  reviewCommunityPack,
} from '@/lib/community/api'
import { makerLabel, shortDate } from '@/lib/community/topics'
import { plural } from '@/lib/plural'

type Load =
  | { readonly state: 'loading' }
  | { readonly state: 'locked'; readonly problem: AdminKeyProblem | null }
  | { readonly state: 'error'; readonly message: string }
  | {
      readonly state: 'ready'
      readonly packs: readonly CommunityReportedPack[]
    }

const REASONS: Readonly<Record<string, string>> = {
  unkind: 'Unkind words',
  'not-for-kids': 'Not for kids',
  spam: 'Spam',
  other: 'Something else',
}

/** The developer's list of shared packs that players reported. */
export function CommunityReportsClient() {
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      setLoad({ state: 'ready', packs: await listReportedPacks() })
    } catch (caught) {
      setLoad(
        caught instanceof CommunityError && caught.status === 404
          ? { state: 'locked', problem: savedAdminKeyProblem() }
          : {
              state: 'error',
              message:
                caught instanceof CommunityError
                  ? caught.message
                  : 'Could not load reports.',
            },
      )
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0)
    return () => window.clearTimeout(timer)
  }, [refresh])

  const decide = async (
    packId: string,
    action: 'hide' | 'restore' | 'remove',
    updatedAt: number,
  ) => {
    setBusy(packId)
    setProblem(null)
    try {
      // Sends the version shown here, so a pack changed since is not
      // restored unseen.
      await reviewCommunityPack(packId, action, updatedAt)
    } catch (caught) {
      setProblem(
        caught instanceof CommunityError
          ? caught.message
          : 'That did not work. Try again.',
      )
    } finally {
      await refresh()
      setBusy(null)
    }
  }

  const forget = () => {
    forgetAdminKey()
    setKey('')
    setLoad({ state: 'locked', problem: null })
  }

  return (
    <main className="min-h-dvh bg-paper text-ink">
      <div className="mx-auto w-full max-w-xl px-4 pb-16 pt-3">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center text-[15px] font-semibold"
          >
            ‹ Home
          </Link>
          {load.state === 'ready' || load.state === 'error' ? (
            <button
              type="button"
              onClick={forget}
              className="min-h-11 rounded-lg px-1 text-sm font-semibold text-ink/70 underline decoration-ink/30 underline-offset-2 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35"
            >
              Forget key
            </button>
          ) : null}
        </div>
        <AdminLinks current="community" />
        <h1 className="mt-2 text-[28px] font-bold tracking-[-0.03em]">
          Reported word packs
        </h1>
        <p className="mt-1 text-sm leading-6 text-ink/70">
          Only you see this. A pack reported on three different internet
          connections is hidden until you decide. A pack changed after you said
          it was fine comes back here too. Open a pack to read its words, hidden
          ones included, before you decide.
        </p>
        {problem ? (
          <p role="alert" className="mt-3 text-sm font-semibold text-bad-ink">
            {problem}
          </p>
        ) : null}

        {load.state === 'loading' ? (
          <p className="mt-6 text-sm text-ink/70">Loading…</p>
        ) : load.state === 'locked' ? (
          <form
            className="mt-6 grid gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              if (isAdminKeyTooShort(key)) {
                setLoad({ state: 'locked', problem: 'too-short' })
                return
              }
              saveAdminKey(key)
              setLoad({ state: 'loading' })
              void refresh()
            }}
          >
            <label className="grid gap-1 text-sm font-semibold text-ink/70">
              Developer key
              <input
                type="password"
                value={key}
                onChange={(event) => setKey(event.target.value)}
                autoComplete="off"
                className="min-h-12 rounded-xl border border-ink/15 bg-surface px-3 text-base text-ink outline-none focus:ring-4 focus:ring-accent/25"
              />
            </label>
            <Button type="submit">Open</Button>
            {load.problem === 'too-short' ? (
              <AdminKeyTooShort />
            ) : load.problem === 'wrong' ? (
              <p role="alert" className="text-sm font-semibold text-bad-ink">
                That key did not work.
              </p>
            ) : null}
          </form>
        ) : load.state === 'error' ? (
          <p role="alert" className="mt-6 text-sm font-semibold text-bad-ink">
            {load.message}
          </p>
        ) : load.packs.length === 0 ? (
          <p className="mt-6 text-sm text-ink/70">Nothing to check.</p>
        ) : (
          <ul className="mt-4 grid gap-3">
            {load.packs.map(
              ({ pack, hidden, reports, reportCount, editedAfterRestore }) => (
                <li
                  key={pack.id}
                  className="rounded-[14px] border border-ink/[0.08] bg-surface px-3.5 py-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/words/community/${pack.id}`}
                      className="text-base font-semibold underline underline-offset-2 [overflow-wrap:anywhere]"
                    >
                      {pack.title}
                    </Link>
                    {hidden ? (
                      <span className="rounded-full bg-bad-soft px-2 py-0.5 text-xs font-semibold text-bad-ink">
                        Hidden
                      </span>
                    ) : null}
                    {editedAfterRestore ? (
                      <span className="rounded-full bg-note px-2 py-0.5 text-xs font-semibold text-ink">
                        Edited after you restored it
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[13px] text-ink/70">
                    {makerLabel(pack.maker)} · {plural(pack.wordCount, 'word')}{' '}
                    · {plural(reportCount, 'report')}
                  </p>
                  {reportCount > reports.length ? (
                    <p className="text-[13px] text-ink/70">
                      Showing the newest {reports.length}.
                    </p>
                  ) : null}
                  <ul className="mt-1 grid gap-0.5 text-sm leading-5">
                    {reports.map((report, index) => (
                      <li key={index} className="[overflow-wrap:anywhere]">
                        {shortDate(report.at)} ·{' '}
                        {REASONS[report.reason] ?? report.reason}
                        {report.note ? `: ${report.note}` : ''}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy === pack.id}
                      onClick={() => decide(pack.id, 'restore', pack.updatedAt)}
                    >
                      It is fine
                    </Button>
                    {hidden ? null : (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy === pack.id}
                        onClick={() => decide(pack.id, 'hide', pack.updatedAt)}
                      >
                        Hide
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="dark"
                      disabled={busy === pack.id}
                      onClick={() => decide(pack.id, 'remove', pack.updatedAt)}
                    >
                      Remove
                    </Button>
                  </div>
                </li>
              ),
            )}
          </ul>
        )}
      </div>
    </main>
  )
}
