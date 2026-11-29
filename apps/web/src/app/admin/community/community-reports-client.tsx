'use client'

import type { CommunityReportedPack } from '@drawing-games/protocol'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { readAdminKey, saveAdminKey } from '@/lib/admin-key'
import {
  CommunityError,
  listReportedPacks,
  reviewCommunityPack,
} from '@/lib/community/api'
import { makerLabel, shortDate } from '@/lib/community/topics'
import { plural } from '@/lib/plural'

type Load =
  | { readonly state: 'loading' }
  | { readonly state: 'locked' }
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

  const refresh = useCallback(async () => {
    try {
      setLoad({ state: 'ready', packs: await listReportedPacks() })
    } catch (caught) {
      setLoad(
        caught instanceof CommunityError && caught.status === 404
          ? { state: 'locked' }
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
  ) => {
    setBusy(packId)
    try {
      await reviewCommunityPack(packId, action)
      await refresh()
    } finally {
      setBusy(null)
    }
  }

  return (
    <main className="min-h-dvh bg-paper text-ink">
      <div className="mx-auto w-full max-w-xl px-4 pb-16 pt-3">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center text-[15px] font-semibold"
        >
          ‹ Home
        </Link>
        <h1 className="mt-1 text-[28px] font-bold tracking-[-0.03em]">
          Reported word packs
        </h1>
        <p className="mt-1 text-sm leading-6 text-ink/70">
          Only you see this. A pack with three reports is hidden until you
          decide.
        </p>

        {load.state === 'loading' ? (
          <p className="mt-6 text-sm text-ink/70">Loading…</p>
        ) : load.state === 'locked' ? (
          <form
            className="mt-6 grid gap-2"
            onSubmit={(event) => {
              event.preventDefault()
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
            {readAdminKey() ? (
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
          <p className="mt-6 text-sm text-ink/70">Nothing has been reported.</p>
        ) : (
          <ul className="mt-4 grid gap-3">
            {load.packs.map(({ pack, hidden, reports }) => (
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
                </div>
                <p className="text-[13px] text-ink/70">
                  {makerLabel(pack.maker)} · {plural(pack.wordCount, 'word')} ·{' '}
                  {plural(reports.length, 'report')}
                </p>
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
                    onClick={() => decide(pack.id, 'restore')}
                  >
                    It is fine
                  </Button>
                  {hidden ? null : (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy === pack.id}
                      onClick={() => decide(pack.id, 'hide')}
                    >
                      Hide
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="dark"
                    disabled={busy === pack.id}
                    onClick={() => decide(pack.id, 'remove')}
                  >
                    Remove
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  )
}
