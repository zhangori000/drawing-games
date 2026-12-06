'use client'

import {
  COMMUNITY_LIMITS,
  COMMUNITY_TOPICS,
  type CommunityPack,
} from '@drawing-games/protocol'
import Link from 'next/link'
import { useEffect, useId, useState } from 'react'

import { useTurnstile } from '@/components/turnstile/use-turnstile'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { useAccount } from '@/lib/account/account-provider'
import { holdForHumanCheck, humanCheckToken } from '@/lib/account/human-check'
import {
  CommunityError,
  changeCommunityPack,
  getCommunityPack,
  shareCommunityPack,
  stopSharingCommunityPack,
} from '@/lib/community/api'
import {
  shareDraft,
  shareFormOf,
  shareProblem,
  startingShareForm,
  toggleTopic,
  wordsChangedSinceShared,
  type ShareForm,
} from '@/lib/community/share'
import { TOPIC_COLORS, TOPIC_LABELS, makerLabel } from '@/lib/community/topics'
import { useWordPackLibrary } from '@/lib/use-word-packs'
import { setPackShared, type WordPack } from '@/lib/word-packs'

import { PickChip, Switch } from '../../../community/_components/community-ui'
import { WordsShell, plural } from '../../../_components/words-ui'

const FIELD_CLASS =
  'w-full rounded-xl border border-ink/15 bg-surface px-3 text-base outline-none focus:ring-4 focus:ring-accent/25'
const LABEL_CLASS = 'text-sm font-semibold text-ink/70'

function messageOf(caught: unknown, fallback: string): string {
  return caught instanceof CommunityError ? caught.message : fallback
}

export function SharePackClient({ packId }: { readonly packId: string }) {
  const library = useWordPackLibrary()
  const back = { href: `/words/pack/${packId}`, label: 'Back to the pack' }

  if (library === null) {
    return (
      <WordsShell back={back}>
        <p className="mt-8 text-sm text-ink/70">Loading your words…</p>
      </WordsShell>
    )
  }
  const pack = library.packs.find((entry) => entry.id === packId) ?? null
  if (pack === null) {
    return (
      <WordsShell back={{ href: '/words', label: 'My words' }}>
        <h1 className="mt-4 text-2xl font-bold">This word pack is not here</h1>
        <p className="mt-2 text-sm leading-6 text-ink/70">
          It may have been deleted, or made in another browser.
        </p>
      </WordsShell>
    )
  }
  return pack.shared ? (
    <SharedPack key={pack.shared.id} pack={pack} back={back} />
  ) : (
    <NewShare pack={pack} back={back} />
  )
}

function ShareFields({
  form,
  onChange,
}: {
  readonly form: ShareForm
  readonly onChange: (form: ShareForm) => void
}) {
  const account = useAccount()
  const titleId = useId()
  const descriptionId = useId()
  const username = account.profile?.displayName ?? null
  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <label htmlFor={titleId} className={LABEL_CLASS}>
          Title
        </label>
        <input
          id={titleId}
          value={form.title}
          maxLength={COMMUNITY_LIMITS.maxTitleLength}
          onChange={(event) => onChange({ ...form, title: event.target.value })}
          className={`${FIELD_CLASS} min-h-12`}
        />
      </div>
      <div className="grid gap-1">
        <label htmlFor={descriptionId} className={LABEL_CLASS}>
          Description
        </label>
        <textarea
          id={descriptionId}
          value={form.description}
          maxLength={COMMUNITY_LIMITS.maxDescriptionLength}
          rows={3}
          placeholder="What is in it, and who it is for."
          onChange={(event) =>
            onChange({ ...form, description: event.target.value })
          }
          className={`${FIELD_CLASS} py-2 placeholder:text-ink/45`}
        />
      </div>
      <div className="grid gap-1.5">
        <p className={LABEL_CLASS}>
          Topics{' '}
          <span className="font-normal">
            · pick up to {COMMUNITY_LIMITS.maxTopics} that fit
          </span>
        </p>
        <div role="group" aria-label="Topics" className="flex flex-wrap gap-2">
          {COMMUNITY_TOPICS.map((topic) => (
            <PickChip
              key={topic}
              picked={form.topics.includes(topic)}
              color={TOPIC_COLORS[topic]}
              onPick={() =>
                onChange({ ...form, topics: toggleTopic(form.topics, topic) })
              }
            >
              {TOPIC_LABELS[topic]}
            </PickChip>
          ))}
        </div>
      </div>
      <div className="grid gap-1">
        <Switch
          label="Fine for kids"
          description="Every word and definition is OK for a young player."
          checked={form.kidFriendly}
          onChange={(kidFriendly) => onChange({ ...form, kidFriendly })}
        />
        <Switch
          label="Show my username"
          description={
            username === null ? (
              <>
                Shows as Anonymous player.{' '}
                <Link
                  href="/account"
                  onClick={(event) => event.stopPropagation()}
                  className="font-semibold text-accent underline underline-offset-2"
                >
                  Sign in
                </Link>{' '}
                to show a name.
              </>
            ) : (
              `Shows as ${form.showName ? username : 'Anonymous player'}`
            )
          }
          checked={form.showName && username !== null}
          disabled={username === null}
          onChange={(showName) => onChange({ ...form, showName })}
        />
      </div>
    </div>
  )
}

function NewShare({
  pack,
  back,
}: {
  readonly pack: WordPack
  readonly back: { readonly href: string; readonly label: string }
}) {
  const account = useAccount()
  const [form, setForm] = useState(() => startingShareForm(pack))
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const check = useTurnstile('share')
  const blocked = shareProblem(form, pack)

  const publish = async () => {
    if (sending || blocked !== null) return
    const held = holdForHumanCheck(check, true)
    if (held !== undefined) {
      setProblem(held)
      return
    }
    const { turnstileToken = null } = humanCheckToken(check, true)
    setSending(true)
    setProblem(null)
    try {
      const published = await shareCommunityPack(
        shareDraft(form, pack),
        form.showName ? account.token : null,
        turnstileToken,
      )
      setPackShared(pack.id, {
        id: published.pack.id,
        ownerKey: published.ownerKey,
        sharedAt: published.pack.createdAt,
      })
    } catch (caught) {
      setProblem(messageOf(caught, 'Could not share this pack.'))
      setSending(false)
    } finally {
      // A check works once, so a sent one is thrown away either way.
      if (turnstileToken) check.reset()
    }
  }

  return (
    <WordsShell
      back={back}
      footer={
        <Button
          block
          size="lg"
          loading={sending}
          disabled={blocked !== null}
          onClick={publish}
        >
          Share this pack
        </Button>
      }
    >
      <h1 className="mt-1 text-[28px] font-bold leading-tight tracking-[-0.03em]">
        Share as a community word pack
      </h1>
      <p className="mt-1 text-sm leading-6 text-ink/70">
        Anyone can find it, play it, and save their own copy. Yours stays yours
        to edit. {plural(pack.words.length, 'word')} · only you can see it now.
      </p>
      <div className="mt-4">
        <ShareFields form={form} onChange={setForm} />
      </div>
      <p className="mt-4 text-[13px] leading-5 text-ink/70">
        Shared word packs are checked for unkind words before they go up, and
        anyone can report one. Difficulty tags are not shared.
      </p>
      {check.widget ? <div className="mt-3">{check.widget}</div> : null}
      <p
        role={problem ? 'alert' : undefined}
        className="mt-2 text-sm font-semibold text-bad-ink"
      >
        {problem ?? blocked}
      </p>
    </WordsShell>
  )
}

type SharedLoad =
  | { readonly state: 'loading' }
  | { readonly state: 'gone' }
  | { readonly state: 'error'; readonly message: string }
  | { readonly state: 'ready'; readonly shared: CommunityPack }

function SharedPack({
  pack,
  back,
}: {
  readonly pack: WordPack
  readonly back: { readonly href: string; readonly label: string }
}) {
  const account = useAccount()
  const link = pack.shared
  const [load, setLoad] = useState<SharedLoad>({ state: 'loading' })
  const [form, setForm] = useState<ShareForm | null>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [stopping, setStopping] = useState(false)
  const [stopBusy, setStopBusy] = useState(false)

  useEffect(() => {
    if (link === undefined) return
    const controller = new AbortController()
    getCommunityPack(link.id, link.ownerKey, controller.signal)
      .then((shared) => {
        setLoad({ state: 'ready', shared })
        setForm(shareFormOf(shared))
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return
        setLoad(
          caught instanceof CommunityError && caught.status === 404
            ? { state: 'gone' }
            : {
                state: 'error',
                message: messageOf(caught, 'Could not load the shared pack.'),
              },
        )
      })
    return () => controller.abort()
  }, [link])

  if (link === undefined) return null

  if (load.state === 'loading') {
    return (
      <WordsShell back={back}>
        <p className="mt-8 text-sm text-ink/70">Loading the shared pack…</p>
      </WordsShell>
    )
  }
  if (load.state === 'gone') {
    return (
      <WordsShell back={back}>
        <h1 className="mt-4 text-2xl font-bold">
          This pack is not shared any more
        </h1>
        <p className="mt-2 text-sm leading-6 text-ink/70">
          It was taken down from community word packs. Your own copy is still
          here, and you can share it again.
        </p>
        <Button
          className="mt-4"
          variant="secondary"
          onClick={() => setPackShared(pack.id, null)}
        >
          OK
        </Button>
      </WordsShell>
    )
  }
  if (load.state === 'error' || form === null) {
    return (
      <WordsShell back={back}>
        <p role="alert" className="mt-8 text-sm font-semibold text-bad-ink">
          {load.state === 'error' ? load.message : 'Could not load the pack.'}
        </p>
      </WordsShell>
    )
  }

  const shared = load.shared
  const changed = wordsChangedSinceShared(pack, shared)
  const blocked = shareProblem(form, pack)

  const save = async () => {
    if (saving || blocked !== null) return
    setSaving(true)
    setProblem(null)
    setNotice(null)
    try {
      const next = await changeCommunityPack(
        link.id,
        link.ownerKey,
        shareDraft(form, pack),
        form.showName ? account.token : null,
      )
      setLoad({ state: 'ready', shared: next })
      setForm(shareFormOf(next))
      setNotice('Saved. Everyone now sees this version.')
    } catch (caught) {
      setProblem(messageOf(caught, 'Could not save the changes.'))
    } finally {
      setSaving(false)
    }
  }

  const stop = async () => {
    if (stopBusy) return
    setStopBusy(true)
    try {
      await stopSharingCommunityPack(link.id, link.ownerKey)
      setPackShared(pack.id, null)
    } catch (caught) {
      setProblem(messageOf(caught, 'Could not stop sharing.'))
      setStopBusy(false)
      setStopping(false)
    }
  }

  return (
    <WordsShell
      back={back}
      footer={
        <Button
          block
          size="lg"
          loading={saving}
          disabled={blocked !== null}
          onClick={save}
        >
          {changed ? 'Update the shared pack' : 'Save changes'}
        </Button>
      }
    >
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] [overflow-wrap:anywhere]">
          {shared.title}
        </h1>
        <span className="rounded-full bg-good-soft px-2 py-0.5 text-xs font-semibold text-good-ink">
          {shared.hidden ? 'Hidden for a check' : 'Shared'}
        </span>
      </div>
      <p className="mt-1 text-sm text-ink/70">
        Shows as {makerLabel(shared.maker)} · {plural(shared.wordCount, 'word')}{' '}
        · {plural(shared.plays, 'play')} · {plural(shared.likes, 'like')}
      </p>
      <Link
        href={`/words/community/${shared.id}`}
        className="mt-1 inline-flex min-h-11 items-center text-[15px] font-semibold text-accent underline underline-offset-2"
      >
        See how others see it
      </Link>

      {changed ? (
        <p className="mt-2 rounded-xl bg-note px-3 py-2 text-sm leading-6">
          Your words changed since you shared this. Others still see the older
          version until you update it.
        </p>
      ) : null}

      <div className="mt-4">
        <ShareFields form={form} onChange={setForm} />
      </div>
      <p
        aria-live="polite"
        className="mt-3 text-sm font-semibold text-good-ink"
      >
        {notice}
      </p>
      <p
        role={problem ? 'alert' : undefined}
        className="text-sm font-semibold text-bad-ink"
      >
        {problem ?? blocked}
      </p>

      <div className="mt-4 border-t border-ink/10 pt-3">
        <button
          type="button"
          onClick={() => setStopping(true)}
          className="inline-flex min-h-11 items-center text-[15px] font-semibold text-bad-ink underline underline-offset-2"
        >
          Stop sharing
        </button>
        <p className="text-[13px] leading-5 text-ink/70">
          It disappears from community word packs. Copies other people saved
          stay theirs.
        </p>
      </div>

      <Modal
        open={stopping}
        onClose={() => setStopping(false)}
        title={`Stop sharing ${shared.title}?`}
        description="It disappears from community word packs, along with its plays and likes. Your own copy stays in My words."
        footer={
          <div className="flex gap-2">
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => setStopping(false)}
            >
              Keep sharing
            </Button>
            <Button
              variant="dark"
              className="flex-1"
              loading={stopBusy}
              onClick={stop}
            >
              Stop sharing
            </Button>
          </div>
        }
      />
    </WordsShell>
  )
}
