'use client'

import {
  type RefObject,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'

import { cx } from '@/components/ui/cx'

import {
  hasSeenCategory,
  markCategorySeen,
  subscribeToSeenCategories,
} from '../../_lib/seen-categories'
import type { PackInfo } from '../room-session'

const NEW_BADGE_VISIBLE_MS = 5000
const NEW_BADGE_FADE_MS = 400

type Segment =
  | { readonly kind: 'pack'; readonly pack: PackInfo }
  | {
      readonly kind: 'category'
      readonly category: NonNullable<PackInfo['category']>
      readonly packs: readonly PackInfo[]
    }

function segments(packs: readonly PackInfo[]): Segment[] {
  const result: Segment[] = []
  const seen = new Set<string>()
  for (const pack of packs) {
    const category = pack.category
    if (category === null) {
      result.push({ kind: 'pack', pack })
      continue
    }
    if (seen.has(category.id)) continue
    seen.add(category.id)
    result.push({
      kind: 'category',
      category,
      packs: packs.filter((other) => other.category?.id === category.id),
    })
  }
  return result
}

export function PackPicker({
  packs,
  enabled,
  editable,
  onToggle,
  onSetCategory,
}: {
  readonly packs: readonly PackInfo[]
  readonly enabled: ReadonlySet<string>
  readonly editable: boolean
  readonly onToggle: (packId: string) => void
  readonly onSetCategory: (packIds: readonly string[], on: boolean) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {segments(packs).map((segment) =>
        segment.kind === 'pack' ? (
          <PackChip
            key={segment.pack.id}
            pack={segment.pack}
            on={enabled.has(segment.pack.id)}
            editable={editable}
            onToggle={onToggle}
            kidBadge={segment.pack.kidFriendly}
          />
        ) : (
          <CategoryGroup
            key={`category:${segment.category.id}`}
            category={segment.category}
            packs={segment.packs}
            enabled={enabled}
            editable={editable}
            onToggle={onToggle}
            onSetCategory={onSetCategory}
          />
        ),
      )}
    </div>
  )
}

function useNewBadge(
  categoryId: string,
  isNew: boolean,
  target: RefObject<HTMLElement | null>,
) {
  const seen = useSyncExternalStore(
    subscribeToSeenCategories,
    () => hasSeenCategory(categoryId),
    () => true,
  )
  const [fading, setFading] = useState(false)
  const showing = isNew && !seen

  useEffect(() => {
    const element = target.current
    if (!showing || element === null) return
    let fadeTimer: ReturnType<typeof setTimeout> | undefined
    let seenTimer: ReturnType<typeof setTimeout> | undefined
    const stopTimers = () => {
      clearTimeout(fadeTimer)
      clearTimeout(seenTimer)
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        stopTimers()
        if (!entry?.isIntersecting) return
        fadeTimer = setTimeout(() => {
          setFading(true)
          seenTimer = setTimeout(
            () => markCategorySeen(categoryId),
            NEW_BADGE_FADE_MS,
          )
        }, NEW_BADGE_VISIBLE_MS)
      },
      { threshold: 0.6 },
    )
    observer.observe(element)
    return () => {
      observer.disconnect()
      stopTimers()
    }
  }, [categoryId, showing, target])

  return { showing, fading }
}

function CategoryGroup({
  category,
  packs,
  enabled,
  editable,
  onToggle,
  onSetCategory,
}: {
  readonly category: NonNullable<PackInfo['category']>
  readonly packs: readonly PackInfo[]
  readonly enabled: ReadonlySet<string>
  readonly editable: boolean
  readonly onToggle: (packId: string) => void
  readonly onSetCategory: (packIds: readonly string[], on: boolean) => void
}) {
  const onCount = packs.filter((pack) => enabled.has(pack.id)).length
  const allOn = onCount === packs.length
  const someOn = onCount > 0
  const pressed = allOn ? true : someOn ? 'mixed' : false
  const wordCount = packs.reduce((sum, pack) => sum + pack.wordCount, 0)
  const allKidFriendly = packs.every((pack) => pack.kidFriendly)
  const name = category.name
  const groupRef = useRef<HTMLDivElement>(null)
  const badge = useNewBadge(category.id, category.isNew, groupRef)
  const toggle = (packId: string) => {
    markCategorySeen(category.id)
    onToggle(packId)
  }
  return (
    <div
      ref={groupRef}
      role="group"
      aria-label={`${name} subcategories`}
      data-testid="pack-category"
      className={cx(
        'grid basis-full gap-2 rounded-xl border-2 p-2',
        someOn ? 'border-[#181713]/70' : 'border-black/15',
      )}
    >
      <button
        type="button"
        aria-pressed={pressed}
        aria-disabled={!editable || undefined}
        onClick={() => {
          if (!editable) return
          markCategorySeen(category.id)
          onSetCategory(
            packs.map((pack) => pack.id),
            !allOn,
          )
        }}
        className={cx(
          'inline-flex min-h-11 items-center gap-2 justify-self-start rounded-full border-2 px-3.5 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#5c4cf2]/35',
          allOn
            ? 'border-[#181713] bg-[#181713] text-white'
            : someOn
              ? 'border-[#181713] bg-white text-[#181713]'
              : 'border-black/15 bg-white text-black/65',
          editable && !allOn && 'hover:border-[#181713]',
          !editable && 'cursor-default',
        )}
      >
        <span aria-hidden="true">{allOn ? '✓' : someOn ? '–' : '+'}</span>
        {name}
        <span
          className={cx(
            'font-mono text-xs tabular-nums',
            allOn ? 'text-white/70' : 'text-black/45',
          )}
        >
          {onCount}/{packs.length}
          <span className="sr-only"> subcategories on, </span>
          <span aria-hidden="true"> · </span>
          {wordCount}
          <span className="sr-only"> words</span>
        </span>
        {allKidFriendly ? <KidBadge on={allOn} /> : null}
        {badge.showing ? <NewBadge fading={badge.fading} /> : null}
      </button>
      {badge.showing ? (
        <p
          data-testid="new-category-note"
          className={cx(
            'pl-3 text-xs leading-5 text-black/55 transition-opacity duration-300',
            badge.fading && 'opacity-0',
          )}
        >
          {category.description}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2 pl-3">
        {packs.map((pack) => (
          <PackChip
            key={pack.id}
            pack={pack}
            on={enabled.has(pack.id)}
            editable={editable}
            onToggle={toggle}
            kidBadge={pack.kidFriendly && !allKidFriendly}
            compact
          />
        ))}
      </div>
    </div>
  )
}

function PackChip({
  pack,
  on,
  editable,
  onToggle,
  kidBadge,
  compact = false,
}: {
  readonly pack: PackInfo
  readonly on: boolean
  readonly editable: boolean
  readonly onToggle: (packId: string) => void
  readonly kidBadge: boolean
  readonly compact?: boolean
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-disabled={!editable || undefined}
      title={pack.description}
      onClick={() => {
        if (editable) onToggle(pack.id)
      }}
      className={cx(
        'inline-flex items-center gap-2 rounded-full border-2 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#5c4cf2]/35',
        compact ? 'min-h-10 px-3' : 'min-h-11 px-3.5',
        on
          ? 'border-[#181713] bg-[#181713] text-white'
          : 'border-black/15 bg-white text-black/65',
        editable && !on && 'hover:border-[#181713]',
        !editable && 'cursor-default',
        !editable && !on && 'opacity-55',
      )}
    >
      <span aria-hidden="true">{on ? '✓' : '+'}</span>
      {pack.name}
      <span
        className={cx(
          'font-mono text-xs tabular-nums',
          on ? 'text-white/70' : 'text-black/45',
        )}
      >
        {pack.wordCount}
        <span className="sr-only"> words</span>
      </span>
      {kidBadge ? <KidBadge on={on} /> : null}
    </button>
  )
}

function KidBadge({ on }: { readonly on: boolean }) {
  return (
    <span
      className={cx(
        'rounded-full px-1.5 text-[10px] font-bold uppercase tracking-wider',
        on ? 'bg-[#fbf3cf] text-[#181713]' : 'bg-[#d8f3e7] text-[#0d5c41]',
      )}
    >
      Kid-friendly
    </span>
  )
}

function NewBadge({ fading }: { readonly fading: boolean }) {
  return (
    <span
      data-testid="new-category-badge"
      className={cx(
        'rounded-full bg-[#ece9ff] px-1.5 text-[10px] font-bold uppercase tracking-wider text-[#3b2fc2] transition-opacity duration-300',
        fading && 'opacity-0',
      )}
    >
      New
    </span>
  )
}

export function NewCategoriesNote({
  packs,
}: {
  readonly packs: readonly PackInfo[]
}) {
  const unseen = useSyncExternalStore(
    subscribeToSeenCategories,
    () => unseenNewCategoryNames(packs),
    () => '',
  )
  if (unseen === '') return null
  return (
    <span
      data-testid="new-categories-note"
      className="whitespace-nowrap font-semibold text-[#3b2fc2]"
    >
      {' · New: '}
      {unseen}
    </span>
  )
}

function unseenNewCategoryNames(packs: readonly PackInfo[]): string {
  const names: string[] = []
  for (const pack of packs) {
    const category = pack.category
    if (category === null || !category.isNew) continue
    if (names.includes(category.name) || hasSeenCategory(category.id)) continue
    names.push(category.name)
  }
  return names.join(', ')
}
