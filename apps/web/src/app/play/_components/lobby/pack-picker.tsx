'use client'

import { cx } from '@/components/ui/cx'

import type { PackInfo } from '../room-session'

type Segment =
  | { readonly kind: 'pack'; readonly pack: PackInfo }
  | {
      readonly kind: 'category'
      readonly id: string
      readonly name: string
      readonly packs: readonly PackInfo[]
    }

/**
 * Packs in display order, with every category's packs gathered where its
 * first pack appears, so a category reads as one group of subcategories.
 */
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
      id: category.id,
      name: category.name,
      packs: packs.filter((other) => other.category?.id === category.id),
    })
  }
  return result
}

/**
 * The lobby's word-pack switches. A pack that stands alone is one chip; a
 * category is a group of subcategory chips under a switch for the whole
 * category, so a host can drop, say, Chemistry but keep the rest of Science.
 */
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
            key={`category:${segment.id}`}
            name={segment.name}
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

function CategoryGroup({
  name,
  packs,
  enabled,
  editable,
  onToggle,
  onSetCategory,
}: {
  readonly name: string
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
  // One badge on the category when every subcategory is kid-friendly.
  const allKidFriendly = packs.every((pack) => pack.kidFriendly)
  return (
    <div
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
          if (editable)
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
      </button>
      <div className="flex flex-wrap gap-2 pl-3">
        {packs.map((pack) => (
          <PackChip
            key={pack.id}
            pack={pack}
            on={enabled.has(pack.id)}
            editable={editable}
            onToggle={onToggle}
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
