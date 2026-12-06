'use client'

import {
  COMMUNITY_REPORT_REASONS,
  type CommunityPack,
  type CommunityReportReason,
} from '@drawing-games/protocol'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

import { useTurnstile } from '@/components/turnstile/use-turnstile'
import { Button } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'
import { Modal } from '@/components/ui/modal'
import { readAdminKey } from '@/lib/admin-key'
import { holdForHumanCheck, humanCheckToken } from '@/lib/account/human-check'
import {
  CommunityError,
  getCommunityPack,
  likeCommunityPack,
  reportCommunityPack,
} from '@/lib/community/api'
import { makerLabel, shortDate } from '@/lib/community/topics'
import { createRoom } from '@/lib/realtime/rooms-api'
import { useWordPackLibrary } from '@/lib/use-word-packs'
import { saveCommunityCopy } from '@/lib/word-packs'

import {
  ListBox,
  SectionLabel,
  WordsShell,
  plural,
} from '../../_components/words-ui'
import { HeartIcon, TopicTag } from '../_components/community-ui'
import { forgetLeftRoom } from '@/lib/navigation/left-room'

const WORDS_SHOWN = 6
const LONG_DEFINITION = 80

const REPORT_LABELS: Readonly<Record<CommunityReportReason, string>> = {
  unkind: 'It has unkind or hateful words',
  'not-for-kids': 'It says kid-friendly but is not',
  spam: 'It is spam or an ad',
  other: 'Something else',
}

const BACK = { href: '/words/community', label: 'Community word packs' }

type Load =
  | { readonly state: 'loading' }
  | { readonly state: 'missing'; readonly message: string }
  | { readonly state: 'ready'; readonly pack: CommunityPack }

export function CommunityPackClient({ packId }: { readonly packId: string }) {
  const router = useRouter()
  const library = useWordPackLibrary()
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [showAll, setShowAll] = useState(false)
  const [starting, setStarting] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [reporting, setReporting] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    // The developer, coming from the reports page, can read a hidden pack.
    getCommunityPack(packId, null, controller.signal, readAdminKey() !== null)
      .then((pack) => setLoad({ state: 'ready', pack }))
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return
        setLoad({
          state: 'missing',
          message:
            caught instanceof CommunityError
              ? caught.message
              : 'Could not load this word pack.',
        })
      })
    return () => controller.abort()
  }, [packId])

  if (load.state === 'loading') {
    return (
      <WordsShell back={BACK}>
        <p className="mt-8 text-sm text-ink/70">Loading word pack…</p>
      </WordsShell>
    )
  }
  if (load.state === 'missing') {
    return (
      <WordsShell back={BACK}>
        <h1 className="mt-4 text-2xl font-bold">This word pack is not here</h1>
        <p className="mt-2 text-sm leading-6 text-ink/70">{load.message}</p>
      </WordsShell>
    )
  }

  const pack = load.pack
  const savedCopy =
    library?.packs.find((entry) => entry.copiedFrom === pack.id) ?? null
  const shown = showAll ? pack.words : pack.words.slice(0, WORDS_SHOWN)

  const play = async () => {
    if (starting) return
    setStarting(true)
    setProblem(null)
    try {
      const roomCode = await createRoom()
      forgetLeftRoom()
      router.push(`/play/${roomCode}?pack=${encodeURIComponent(pack.id)}`)
    } catch (caught) {
      setProblem(
        caught instanceof Error ? caught.message : 'Could not make a room.',
      )
      setStarting(false)
    }
  }

  const save = () => {
    const copyId = saveCommunityCopy({
      id: pack.id,
      title: pack.title,
      words: pack.words,
    })
    setNotice(
      copyId === null
        ? 'My words is full. Delete a pack to save this one.'
        : 'Saved a copy to My words. Changes you make stay in your copy.',
    )
  }

  const like = async () => {
    setProblem(null)
    try {
      const result = await likeCommunityPack(pack.id)
      setLoad({ state: 'ready', pack: { ...pack, ...result } })
    } catch (caught) {
      setProblem(
        caught instanceof CommunityError
          ? caught.message
          : 'Could not save your like.',
      )
    }
  }

  return (
    <WordsShell
      back={BACK}
      footer={
        <Button block size="lg" loading={starting} onClick={play}>
          Play in a room
        </Button>
      }
    >
      {pack.hidden ? (
        <p className="mt-2 rounded-xl bg-alert-soft px-3 py-2 text-sm leading-6 text-alert-ink">
          {pack.mine
            ? 'Only you can see this pack right now. It was reported and is waiting for a check.'
            : 'Players cannot see this pack. It was reported and is waiting for your check.'}
        </p>
      ) : null}
      {pack.topics.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {pack.topics.map((topic) => (
            <TopicTag key={topic} topic={topic} />
          ))}
        </div>
      ) : null}
      <h1 className="mt-1.5 text-[28px] font-bold leading-tight tracking-[-0.03em] [overflow-wrap:anywhere]">
        {pack.title}
      </h1>
      <p className="mt-1 text-[13px] text-ink/70">
        Made by {makerLabel(pack.maker)} · updated {shortDate(pack.updatedAt)}
      </p>
      {pack.description ? (
        <p className="mt-2 text-[15px] leading-6 text-ink/80 [overflow-wrap:anywhere]">
          {pack.description}
        </p>
      ) : null}
      <p className="mt-2 text-sm text-ink/70">
        {plural(pack.wordCount, 'word')} · {plural(pack.plays, 'play')} ·{' '}
        {plural(pack.likes, 'like')}
        {pack.kidFriendly ? ' · kid-friendly' : ''}
      </p>

      <div className="mt-3 flex gap-2">
        {savedCopy ? (
          <Link
            href={`/words/pack/${savedCopy.id}`}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-good-soft px-3 text-sm font-bold text-good-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35"
          >
            <span aria-hidden="true">✓</span> Saved to My words
          </Link>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            className="flex-1"
            onClick={save}
          >
            Save to My words
          </Button>
        )}
        <button
          type="button"
          aria-pressed={pack.likedByMe}
          aria-label={`Like this pack, ${plural(pack.likes, 'like')}`}
          onClick={like}
          className={cx(
            'inline-flex min-h-11 min-w-16 items-center justify-center gap-1.5 rounded-lg border px-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/35',
            pack.likedByMe
              ? 'border-accent bg-accent/10 text-accent'
              : 'border-ink/15 bg-surface text-ink hover:bg-ink/[0.03]',
          )}
        >
          <HeartIcon filled={pack.likedByMe} className="size-[18px]" />
          {pack.likes}
        </button>
      </div>
      <p
        aria-live="polite"
        className="mt-2 text-sm font-semibold text-good-ink"
      >
        {notice}
      </p>
      {problem ? (
        <p role="alert" className="text-sm font-semibold text-bad-ink">
          {problem}
        </p>
      ) : null}

      <section className="mt-3">
        <SectionLabel aside={`${shown.length} of ${pack.words.length}`}>
          {showAll ? 'Words' : 'First words'}
        </SectionLabel>
        <ListBox>
          {shown.map((word) => (
            <WordLine
              key={word.term}
              term={word.term}
              definition={word.definition}
            />
          ))}
          {pack.words.length > WORDS_SHOWN ? (
            <button
              type="button"
              aria-expanded={showAll}
              onClick={() => setShowAll((value) => !value)}
              className="flex min-h-12 w-full items-center justify-center px-3.5 text-[15px] font-semibold text-accent hover:bg-ink/[0.02]"
            >
              {showAll ? 'Show fewer' : `Show all ${pack.words.length} words`}
            </button>
          ) : null}
        </ListBox>
      </section>

      {pack.mine ? null : (
        <button
          type="button"
          onClick={() => setReporting(true)}
          className="mt-5 inline-flex min-h-11 items-center text-sm font-semibold text-ink/70 underline underline-offset-2 hover:text-ink"
        >
          Report this pack
        </button>
      )}

      <ReportModal
        open={reporting}
        packId={pack.id}
        onClose={() => setReporting(false)}
        onReported={() => {
          setReporting(false)
          setNotice('Thanks. Your report was sent for a check.')
        }}
      />
    </WordsShell>
  )
}

function WordLine({
  term,
  definition,
}: {
  readonly term: string
  readonly definition: string | null
}) {
  const [open, setOpen] = useState(false)
  const long = definition !== null && definition.length > LONG_DEFINITION
  return (
    <div className="px-3.5 py-2.5">
      <p className="text-base font-semibold [overflow-wrap:anywhere]">{term}</p>
      {definition ? (
        <p
          className={cx(
            'text-sm leading-5 text-ink/75 [overflow-wrap:anywhere]',
            long && !open && 'line-clamp-2',
          )}
        >
          {definition}
        </p>
      ) : null}
      {long ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="mt-0.5 inline-flex min-h-8 items-center text-[13px] font-semibold text-accent"
        >
          {open ? 'less' : 'more'}
        </button>
      ) : null}
    </div>
  )
}

function ReportModal({
  open,
  packId,
  onClose,
  onReported,
}: {
  readonly open: boolean
  readonly packId: string
  readonly onClose: () => void
  readonly onReported: () => void
}) {
  const [reason, setReason] = useState<CommunityReportReason>('unkind')
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const check = useTurnstile('report')

  const send = async () => {
    if (sending) return
    const held = holdForHumanCheck(check, true)
    if (held !== undefined) {
      setProblem(held)
      return
    }
    const { turnstileToken = null } = humanCheckToken(check, true)
    setSending(true)
    setProblem(null)
    try {
      await reportCommunityPack(packId, reason, note, turnstileToken)
      onReported()
    } catch (caught) {
      setProblem(
        caught instanceof CommunityError
          ? caught.message
          : 'Could not send the report.',
      )
    } finally {
      setSending(false)
      // A check works once, so a sent one is thrown away either way.
      if (turnstileToken) check.reset()
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Report this pack"
      description="Tell us what is wrong. A pack that several people report is hidden until it is checked."
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button className="flex-1" loading={sending} onClick={send}>
            Send report
          </Button>
        </div>
      }
    >
      <fieldset className="grid gap-1">
        <legend className="sr-only">What is wrong</legend>
        {COMMUNITY_REPORT_REASONS.map((value) => (
          <label
            key={value}
            className="flex min-h-11 items-center gap-3 rounded-lg px-1 text-[15px]"
          >
            <input
              type="radio"
              name="report-reason"
              checked={reason === value}
              onChange={() => setReason(value)}
              className="size-5 accent-[var(--color-accent)]"
            />
            {REPORT_LABELS[value]}
          </label>
        ))}
      </fieldset>
      <label className="mt-2 grid gap-1 text-sm font-semibold text-ink/70">
        Anything to add (optional)
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={240}
          rows={2}
          className="w-full rounded-xl border border-ink/15 bg-surface px-3 py-2 text-base font-normal text-ink outline-none focus:ring-4 focus:ring-accent/25"
        />
      </label>
      {check.widget ? <div className="mt-2">{check.widget}</div> : null}
      {problem ? (
        <p role="alert" className="mt-2 text-sm font-semibold text-bad-ink">
          {problem}
        </p>
      ) : null}
    </Modal>
  )
}
