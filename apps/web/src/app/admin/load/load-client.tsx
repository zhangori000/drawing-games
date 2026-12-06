'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

import { AdminKeyTooShort } from '@/app/admin/_components/admin-key-too-short'
import { AdminLinks } from '@/app/admin/_components/admin-links'
import { Button } from '@/components/ui/button'
import { CopyButton } from '@/components/ui/copy-button'
import { cx } from '@/components/ui/cx'
import {
  forgetAdminKey,
  isAdminKeyTooShort,
  saveAdminKey,
  savedAdminKeyProblem,
  type AdminKeyProblem,
} from '@/lib/admin-key'
import { LoadApiError, getLoadReport, sendTestAlert } from '@/lib/load/api'
import {
  ALERT_SECRET_COMMAND,
  ALERT_SERVICE_NAMES,
  FREE_CAP_INFO,
  LOAD_LEVEL_INFO,
  REFRESH_EVERY_MS,
  autoRefreshState,
  barWidthPercent,
  dailyPeaks,
  formatCount,
  formatRate,
  freePlanLine,
  gaugeSentence,
  shortWeekday,
  suggestedTopic,
  untilReset,
} from '@/lib/load/format'
import {
  levelForRate,
  type FreePlanReport,
  type LevelStart,
  type LoadObject,
  type LoadReport,
} from '@/lib/load/report'
import { randomId } from '@/lib/random-id'

type Gate =
  | { readonly kind: 'checking' }
  | { readonly kind: 'locked'; readonly problem: AdminKeyProblem | null }
  | { readonly kind: 'failed'; readonly message: string }
  | {
      readonly kind: 'open'
      readonly report: LoadReport
      /** Set when the latest refresh failed; the report shown is older. */
      readonly problem: string | null
    }

const CARD = 'rounded-[14px] border border-ink/[0.08] bg-surface px-3.5 py-3'
const TEXT_BUTTON =
  'min-h-11 rounded-lg px-1 text-sm font-semibold text-ink/70 underline decoration-ink/30 underline-offset-2 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35'

function messageOf(error: unknown): string {
  return error instanceof LoadApiError ? error.message : 'Could not load.'
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

/** The developer's private view of how busy the shared server objects are. */
export function LoadClient() {
  const [gate, setGate] = useState<Gate>({ kind: 'checking' })
  const [attempt, setAttempt] = useState(0)
  const [paused, setPaused] = useState(false)
  const [key, setKey] = useState('')

  useEffect(() => {
    let current = true
    /** Set once the key is refused: no more checks until the next attempt. */
    let stopped = false
    const controller = new AbortController()
    const startedAtMs = Date.now()

    const check = async () => {
      try {
        const report = await getLoadReport(controller.signal)
        if (current) setGate({ kind: 'open', report, problem: null })
      } catch (error) {
        if (!current || isAbort(error)) return
        if (error instanceof LoadApiError && error.status === 404) {
          stopped = true
          setGate({ kind: 'locked', problem: savedAdminKeyProblem() })
          return
        }
        setGate((previous) =>
          previous.kind === 'open'
            ? { ...previous, problem: messageOf(error) }
            : { kind: 'failed', message: messageOf(error) },
        )
      }
    }

    const state = () =>
      stopped
        ? 'hidden'
        : autoRefreshState({
            visible: document.visibilityState === 'visible',
            startedAtMs,
            nowMs: Date.now(),
          })

    const timer = window.setInterval(() => {
      const now = state()
      if (now === 'refresh') void check()
      if (now === 'paused') {
        window.clearInterval(timer)
        setPaused(true)
      }
    }, REFRESH_EVERY_MS)
    void check()
    const onVisibility = () => {
      if (state() === 'refresh') void check()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      current = false
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [attempt])

  const again = () => {
    setPaused(false)
    setAttempt((count) => count + 1)
  }

  const forget = () => {
    forgetAdminKey()
    setKey('')
    setGate({ kind: 'locked', problem: null })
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
          {gate.kind === 'open' || gate.kind === 'failed' ? (
            <button type="button" onClick={forget} className={TEXT_BUTTON}>
              Forget key
            </button>
          ) : null}
        </div>
        <AdminLinks current="load" />
        <h1 className="mt-2 text-[28px] font-bold tracking-[-0.03em]">
          Server load
        </h1>
        <p className="mt-1 text-sm leading-6 text-ink/70">
          Only you see this. Cloudflare starts refusing requests when one shared
          object passes about 1,000 a second; this shows how close each one is.
        </p>

        {gate.kind === 'checking' ? (
          <p className="mt-6 text-sm text-ink/70">Loading…</p>
        ) : gate.kind === 'locked' ? (
          <form
            className="mt-6 grid gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              if (isAdminKeyTooShort(key)) {
                setGate({ kind: 'locked', problem: 'too-short' })
                return
              }
              saveAdminKey(key)
              setGate({ kind: 'checking' })
              again()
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
            {gate.problem === 'too-short' ? (
              <AdminKeyTooShort />
            ) : gate.problem === 'wrong' ? (
              <p role="alert" className="text-sm font-semibold text-bad-ink">
                That key did not work.
              </p>
            ) : null}
          </form>
        ) : gate.kind === 'failed' ? (
          <div className="mt-6 grid justify-items-start gap-2">
            <p role="alert" className="text-sm font-semibold text-bad-ink">
              {gate.message}
            </p>
            <Button size="sm" variant="secondary" onClick={again}>
              Try again
            </Button>
          </div>
        ) : (
          <Report
            report={gate.report}
            problem={gate.problem}
            paused={paused}
            onResume={again}
          />
        )}
      </div>
    </main>
  )
}

function Report({
  report,
  problem,
  paused,
  onResume,
}: {
  readonly report: LoadReport
  readonly problem: string | null
  readonly paused: boolean
  readonly onResume: () => void
}) {
  return (
    <>
      <div className="mt-2 flex min-h-11 flex-wrap items-center gap-x-3 text-[13px] text-ink/70">
        {paused ? (
          <>
            <span>Paused after 30 minutes to save requests.</span>
            <button type="button" onClick={onResume} className={TEXT_BUTTON}>
              Resume
            </button>
          </>
        ) : (
          <span>Updates every 10 seconds while this page is open.</span>
        )}
      </div>
      {problem ? (
        <p role="alert" className="text-sm font-semibold text-bad-ink">
          The last update failed: {problem}
        </p>
      ) : null}

      <ul className="mt-2 grid gap-3">
        {report.objects.map((object) => (
          <li key={object.name}>
            <ObjectCard
              object={object}
              softLimitPerSecond={report.thresholds.softLimitPerSecond}
              averageSeconds={report.thresholds.averageSeconds}
              levels={report.thresholds.levels}
              nowMs={report.generatedAtMs}
            />
          </li>
        ))}
      </ul>

      <FreePlan freePlan={report.freePlan} nowMs={report.generatedAtMs} />
      <Alerts alerts={report.alerts} />
    </>
  )
}

function ObjectCard({
  object,
  softLimitPerSecond,
  averageSeconds,
  levels,
  nowMs,
}: {
  readonly object: LoadObject
  readonly softLimitPerSecond: number
  readonly averageSeconds: number
  readonly levels: readonly LevelStart[]
  readonly nowMs: number
}) {
  if (!object.available) {
    return (
      <div className={CARD}>
        <p className="text-base font-semibold">{object.label}</p>
        <p className="mt-1 text-sm font-semibold text-bad-ink">
          Did not answer. It may be overloaded right now; check Cloudflare’s
          logs (see the runbook).
        </p>
      </div>
    )
  }
  const info = LOAD_LEVEL_INFO[object.level]
  return (
    <div className={CARD}>
      <p className="text-base font-semibold leading-6">
        {gaugeSentence(object, softLimitPerSecond)}
      </p>
      <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
        <span
          className={cx(
            'rounded-full px-2 py-0.5 text-xs font-semibold',
            info.chip,
          )}
        >
          {info.word}
        </span>
        <span className="text-ink/70">{info.meaning}</span>
      </p>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-sunk"
        role="img"
        aria-label={`${formatRate(object.perSecondNow)} of ${formatCount(softLimitPerSecond)} requests a second`}
      >
        <div
          className={cx('h-full rounded-full', info.bar)}
          style={{ width: `${barWidthPercent(object.percentOfSoftLimit)}%` }}
        />
      </div>
      <p className="mt-2 text-[13px] leading-5 text-ink/70">
        Averaged over {averageSeconds} seconds. Busiest second today:{' '}
        {formatCount(object.peakToday)} · last hour:{' '}
        {formatCount(object.peakSecondLastHour)} · last minute:{' '}
        {formatCount(object.peakSecondLastMinute)}
      </p>
      <DayStrip object={object} levels={levels} nowMs={nowMs} />
    </div>
  )
}

function DayStrip({
  object,
  levels,
  nowMs,
}: {
  readonly object: LoadObject
  readonly levels: readonly LevelStart[]
  readonly nowMs: number
}) {
  const days = dailyPeaks(object.recentHours, nowMs)
  const top = Math.max(0, ...days.map((day) => day.peakPerSecond))
  return (
    <div className="mt-3">
      <p className="flex justify-between gap-2 text-[12px] text-ink/60">
        <span>Busiest second each day, last 7 days (UTC)</span>
        <span>{top > 0 ? `top ${formatCount(top)}` : 'no traffic'}</span>
      </p>
      <ol className="mt-1 grid grid-cols-7 gap-1.5">
        {days.map((day) => {
          const weekday = shortWeekday(day.dayStartMs)
          const height =
            top > 0 && day.peakPerSecond > 0
              ? Math.max(8, (day.peakPerSecond / top) * 100)
              : 0
          return (
            <li
              key={day.dayStartMs}
              className="grid justify-items-center gap-0.5"
            >
              <span
                aria-hidden="true"
                className="flex h-9 w-full items-end overflow-hidden rounded-md bg-sunk"
              >
                <span
                  className={cx(
                    'w-full rounded-md',
                    LOAD_LEVEL_INFO[levelForRate(day.peakPerSecond, levels)]
                      .bar,
                  )}
                  style={{ height: `${height}%` }}
                />
              </span>
              <span aria-hidden="true" className="text-[11px] text-ink/60">
                {weekday}
              </span>
              <span className="sr-only">
                {`${weekday}: busiest second ${formatCount(day.peakPerSecond)} ${day.peakPerSecond === 1 ? 'request' : 'requests'}`}
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function FreePlan({
  freePlan,
  nowMs,
}: {
  readonly freePlan: FreePlanReport | null
  readonly nowMs: number
}) {
  return (
    <section className="mt-6">
      <h2 className="text-lg font-bold tracking-[-0.02em]">Free plan today</h2>
      {freePlan === null ? (
        <p className="mt-1 text-sm text-bad-ink">
          The usage meter did not answer.
        </p>
      ) : (
        <>
          <p className="mt-0.5 text-sm leading-6 text-ink/70">
            {freePlan.plan === 'free'
              ? `Cloudflare’s free daily caps. They reset at midnight UTC, ${untilReset(freePlan.resetsAtMs, nowMs)}.`
              : 'You are on the paid plan, so these free caps stop nothing. Shown for comparison.'}
          </p>
          <ul className={cx(CARD, 'mt-2 grid gap-2.5')}>
            {freePlan.items.map((item) => {
              const info = FREE_CAP_INFO[item.level]
              return (
                <li key={item.name}>
                  <p className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
                    <span className="font-semibold">{item.label}</span>
                    <span className="text-ink/70">
                      {freePlanLine(item)}
                      {info.word && freePlan.plan === 'free' ? (
                        <span className="ml-1.5 font-semibold text-bad-ink">
                          {info.word}
                        </span>
                      ) : null}
                    </span>
                  </p>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sunk">
                    <div
                      className={cx('h-full rounded-full', info.bar)}
                      style={{ width: `${barWidthPercent(item.percent)}%` }}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}

type TestState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'sending' }
  | { readonly kind: 'done'; readonly ok: boolean; readonly message: string }

function Alerts({ alerts }: { readonly alerts: LoadReport['alerts'] }) {
  const [test, setTest] = useState<TestState>({ kind: 'idle' })

  const sendTest = async () => {
    setTest({ kind: 'sending' })
    try {
      const result = await sendTestAlert()
      setTest(
        result.delivered
          ? { kind: 'done', ok: true, message: 'Sent. Check your phone.' }
          : {
              kind: 'done',
              ok: false,
              message: result.configured
                ? 'The alert service did not take it. Check the address you saved.'
                : 'Alerts are off on the server.',
            },
      )
    } catch (error) {
      setTest({
        kind: 'done',
        ok: false,
        message:
          error instanceof LoadApiError && error.status === 429
            ? 'Wait a minute before the next test.'
            : messageOf(error),
      })
    }
  }

  return (
    <section className="mt-6">
      <h2 className="text-lg font-bold tracking-[-0.02em]">Alerts</h2>
      {alerts.configured ? (
        <div className={cx(CARD, 'mt-2 grid justify-items-start gap-2')}>
          <p className="text-sm leading-6">
            Alerts are on and go to{' '}
            {ALERT_SERVICE_NAMES[alerts.service ?? 'other'] ?? 'your webhook'}.
            You get one when an object reaches a new level (each at most once an
            hour) and when a free cap passes half or 80%.
          </p>
          <Button
            size="sm"
            variant="secondary"
            loading={test.kind === 'sending'}
            onClick={() => void sendTest()}
          >
            Send a test alert
          </Button>
          {test.kind === 'done' ? (
            <p
              role="status"
              className={cx(
                'text-sm font-semibold',
                test.ok ? 'text-good-ink' : 'text-bad-ink',
              )}
            >
              {test.message}
            </p>
          ) : null}
        </div>
      ) : (
        <AlertSetup />
      )}
    </section>
  )
}

function AlertSetup() {
  const [topic] = useState(() => suggestedTopic(randomId(16)))
  const address = `https://ntfy.sh/${topic}`
  return (
    <div className={cx(CARD, 'mt-2')}>
      <p className="text-sm leading-6">
        Alerts are off. To get them on your phone:
      </p>
      <ol className="mt-2 grid list-decimal gap-2 pl-5 text-sm leading-6">
        <li>Install the ntfy app on your phone.</li>
        <li>
          Subscribe to a long random topic name, like{' '}
          <span className="font-mono [overflow-wrap:anywhere]">{topic}</span>.
          Anyone who knows the name can read your alerts.
        </li>
        <li>
          On your computer, in the project folder, run:
          <code className="mt-1 block rounded-lg bg-sunk px-2 py-1.5 font-mono text-[13px] [overflow-wrap:anywhere]">
            {ALERT_SECRET_COMMAND}
          </code>
          <div>
            <CopyButton text={ALERT_SECRET_COMMAND} className="mt-1" />
          </div>
        </li>
        <li>
          When it asks, paste{' '}
          <span className="font-mono [overflow-wrap:anywhere]">{address}</span>
          <div>
            <CopyButton text={address} className="mt-1" />
          </div>
        </li>
      </ol>
      <p className="mt-2 text-[13px] text-ink/70">
        Then come back here and send a test alert.
      </p>
    </div>
  )
}
