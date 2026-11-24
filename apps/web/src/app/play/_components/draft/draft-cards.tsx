'use client'

import type { DraftOptionView } from '@drawing-games/game-core'
import type { DraftReplacementReason } from '@drawing-games/protocol'
import {
  useEffect,
  useEffectEvent,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'

import {
  activatesOnEnter,
  isEditableElement,
  isModalOpen,
} from '@/components/layout/editable'
import { cx } from '@/components/ui/cx'
import { plural } from '@/lib/plural'

import { difficultyStake } from '../../_lib/format'
import { useRoomSession } from '../room-session'
import { DifficultyChip } from '../shared/difficulty-chip'

export interface DraftCardsProps {
  readonly options: readonly DraftOptionView[]
  readonly replacementsLeft: number
  readonly compact?: boolean
  readonly shared?: { readonly highlightedWordId: string | null }
}

export function DraftCards({
  options,
  replacementsLeft,
  compact = false,
  shared,
}: DraftCardsProps) {
  const { actions, pending } = useRoomSession()
  const picking = options.some((option) => pending.has(`pick-${option.wordId}`))
  const [pendingCardHighlight, setPendingCardHighlight] = useState<{
    readonly wordId: string
  } | null>(null)
  const highlightedId =
    pendingCardHighlight?.wordId ?? shared?.highlightedWordId ?? null
  const highlighted =
    options.find((option) => option.wordId === highlightedId) ?? null

  const lock = (option: DraftOptionView) => {
    if (picking) return
    void pending.run(`pick-${option.wordId}`, () =>
      actions.selectWord(option.wordId),
    )
  }

  const pick = (option: DraftOptionView) => {
    if (!shared) {
      lock(option)
      return
    }
    if (picking) return
    const next = { wordId: option.wordId }
    setPendingCardHighlight(next)
    const settle = () =>
      setPendingCardHighlight((current) => (current === next ? null : current))
    void actions.highlightWord(option.wordId).then(settle, settle)
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey
    )
      return
    if (isEditableElement(event.target) || isModalOpen()) return
    if (shared && event.key === 'Enter' && highlighted) {
      if (activatesOnEnter(event.target)) return
      event.preventDefault()
      lock(highlighted)
      return
    }
    if (!/^[1-5]$/.test(event.key)) return
    const option = options[Number(event.key) - 1]
    if (!option) return
    event.preventDefault()
    pick(option)
  })

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  return (
    <div className={cx('grid', compact ? 'gap-2' : 'gap-3')}>
      <ol
        aria-label="Your word cards"
        className={cx(
          'grid',
          compact ? 'items-start gap-2' : 'gap-3',
          options.length >= 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2',
          options.length >= 4 && 'lg:grid-cols-4',
          options.length >= 5 && 'xl:grid-cols-5',
        )}
      >
        {options.map((option, index) =>
          compact ? (
            <OptionRow
              key={option.wordId}
              option={option}
              disabled={picking}
              replacementsLeft={replacementsLeft}
              onPick={() => pick(option)}
              onLock={() => lock(option)}
              selected={shared ? option.wordId === highlightedId : undefined}
            />
          ) : (
            <OptionCard
              key={option.wordId}
              option={option}
              index={index}
              disabled={picking}
              replacementsLeft={replacementsLeft}
              onPick={() => pick(option)}
              onLock={() => lock(option)}
              selected={shared ? option.wordId === highlightedId : undefined}
            />
          ),
        )}
      </ol>
      {shared ? (
        <button
          type="button"
          disabled={highlighted === null || picking}
          onClick={() => {
            if (highlighted) lock(highlighted)
          }}
          aria-label={
            highlighted ? `Lock in ${highlighted.term}` : 'Lock in a card'
          }
          className={cx(
            'min-h-12 rounded-xl border border-black/10 px-4 font-bold transition disabled:border-black/20 disabled:bg-black/5 disabled:text-black/40',
            highlighted
              ? 'bg-[#181713] text-[#fbf3cf] hover:translate-y-px'
              : '',
          )}
        >
          {highlighted
            ? `Lock in “${highlighted.term}”`
            : 'Tap a card, then lock it in'}
        </button>
      ) : null}
      <p
        className={cx(
          'font-semibold text-black/55',
          compact ? 'text-xs' : 'text-sm',
        )}
        aria-live="polite"
      >
        {replacementsLeft > 0
          ? `${plural(replacementsLeft, 'swap')} left`
          : 'No swaps left'}
      </p>
    </div>
  )
}

function lockOnPlainEnter(onLock: () => void) {
  return (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'Enter') return
    if (event.metaKey || event.ctrlKey || event.altKey) return
    event.preventDefault()
    onLock()
  }
}

function OptionCard({
  option,
  index,
  disabled,
  replacementsLeft,
  onPick,
  onLock,
  selected,
}: {
  readonly option: DraftOptionView
  readonly index: number
  readonly disabled: boolean
  readonly replacementsLeft: number
  readonly onPick: () => void
  readonly onLock: () => void
  readonly selected?: boolean | undefined
}) {
  const [meaningShown, setMeaningShown] = useState(false)
  const { swapping, canSwap, swap } = useSwap(
    option,
    disabled,
    replacementsLeft,
  )
  const meaning = option.definition

  return (
    <li
      data-testid="draft-card"
      data-selected={selected === true ? '' : undefined}
      className={cx(
        'flex flex-col overflow-hidden rounded-xl border border-black/10 transition',
        selected === true
          ? 'bg-[#fbf3cf] ring-4 ring-[#5c4cf2]/40'
          : 'bg-[#fffdf7]',
        swapping && 'opacity-60',
      )}
    >
      <button
        type="button"
        disabled={disabled || swapping}
        onClick={onPick}
        onKeyDown={selected === true ? lockOnPlainEnter(onLock) : undefined}
        aria-label={pickLabel(option)}
        aria-pressed={selected}
        className="group flex min-h-36 flex-1 flex-col items-start gap-3 p-4 text-left transition hover:bg-[#fbf3cf] focus-visible:bg-[#fbf3cf] focus-visible:outline-none disabled:cursor-wait"
      >
        <span className="flex w-full items-center justify-between gap-2">
          <span className="flex flex-wrap items-center gap-1.5">
            <DifficultyChip
              difficulty={option.difficulty}
              unrated={option.unrated}
              size="md"
            />
            {option.drawnBefore ? (
              <span
                data-testid="drawn-before"
                className="rounded-full border border-black/10 bg-[#ffd9cf] px-2 py-0.5 text-xs font-bold"
              >
                Drawn here before
              </span>
            ) : null}
          </span>
          <kbd
            aria-hidden="true"
            className="hidden rounded-lg border-2 border-black/20 px-2 font-mono text-xs font-bold text-black/45 sm:inline"
          >
            {index + 1}
          </kbd>
        </span>
        <span className="text-3xl font-bold leading-none tracking-[-0.04em] break-words">
          {option.term}
        </span>
        <span className="mt-auto flex w-full flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-semibold text-black/55">{option.packName}</span>
          <ScoreMultiplierPill option={option} />
        </span>
      </button>
      <div className="grid gap-2 border-t border-black/10 px-3 py-2">
        <div className="grid grid-cols-2 gap-2">
          {meaning !== null ? (
            <button
              type="button"
              aria-expanded={meaningShown}
              onClick={() => setMeaningShown((shown) => !shown)}
              className="min-h-11 rounded-xl px-2 text-sm font-bold text-[#5c4cf2] hover:bg-black/5"
            >
              {meaningShown ? 'Hide meaning' : 'What’s this?'}
            </button>
          ) : null}
          <SwapButton
            term={option.term}
            disabled={!canSwap}
            onClick={() => swap('seen-before')}
            className={meaning === null ? 'col-span-2' : undefined}
          />
        </div>
        {meaning !== null && meaningShown ? (
          <Meaning
            meaning={meaning}
            canSwap={canSwap}
            onSwap={() => swap('unknown-definition')}
          />
        ) : null}
      </div>
    </li>
  )
}

function pickLabel(option: DraftOptionView): string {
  return `Pick ${option.term}, ${difficultyStake(option.difficulty, option.unrated)}, from ${option.packName}${option.drawnBefore ? ', already drawn in this room' : ''}`
}

function ScoreMultiplierPill({ option }: { readonly option: DraftOptionView }) {
  return (
    <span
      className={cx(
        'shrink-0 rounded-full px-2 py-0.5 font-mono text-xs font-bold',
        option.scoreMultiplier > 1
          ? 'bg-[#181713] text-[#fbf3cf]'
          : 'bg-black/5 text-black/55',
      )}
    >
      ×{option.scoreMultiplier}
    </span>
  )
}

function useSwap(
  option: DraftOptionView,
  disabled: boolean,
  replacementsLeft: number,
) {
  const { actions, pending } = useRoomSession()
  const pendingKey = `replace-${option.wordId}`
  const swapping = pending.has(pendingKey)
  const canSwap = replacementsLeft > 0 && !disabled && !swapping
  const swap = (reason: DraftReplacementReason) => {
    if (!canSwap) return
    void pending.run(pendingKey, () =>
      actions.replaceWord(option.wordId, reason),
    )
  }
  return { swapping, canSwap, swap }
}

function OptionRow({
  option,
  disabled,
  replacementsLeft,
  onPick,
  onLock,
  selected,
}: {
  readonly option: DraftOptionView
  readonly disabled: boolean
  readonly replacementsLeft: number
  readonly onPick: () => void
  readonly onLock: () => void
  readonly selected?: boolean | undefined
}) {
  const [meaningShown, setMeaningShown] = useState(false)
  const { swapping, canSwap, swap } = useSwap(
    option,
    disabled,
    replacementsLeft,
  )
  const meaning = option.definition
  const meaningId = `draft-meaning-${option.wordId}`

  return (
    <li
      data-testid="draft-card"
      data-compact=""
      data-selected={selected === true ? '' : undefined}
      className={cx(
        'overflow-hidden rounded-xl border border-black/10 transition',
        selected === true
          ? 'bg-[#fbf3cf] ring-4 ring-[#5c4cf2]/40'
          : 'bg-[#fffdf7]',
        swapping && 'opacity-60',
      )}
    >
      <div className="flex items-stretch">
        <button
          type="button"
          disabled={disabled || swapping}
          onClick={onPick}
          onKeyDown={selected === true ? lockOnPlainEnter(onLock) : undefined}
          aria-label={pickLabel(option)}
          aria-pressed={selected}
          className="flex min-h-16 min-w-0 flex-1 items-center gap-2 py-2 pl-3 pr-2 text-left transition hover:bg-[#fbf3cf] focus-visible:bg-[#fbf3cf] focus-visible:outline-none disabled:cursor-wait sm:flex-col sm:items-start sm:gap-1"
        >
          <span className="flex min-w-0 flex-1 flex-col gap-1 sm:w-full sm:flex-none">
            <span className="flex min-w-0 flex-wrap items-center gap-1.5">
              <DifficultyChip
                difficulty={option.difficulty}
                unrated={option.unrated}
              />
              {option.drawnBefore ? (
                <span
                  data-testid="drawn-before"
                  className="shrink-0 rounded-full border border-black/10 bg-[#ffd9cf] px-1.5 text-[10px] font-bold"
                >
                  Drawn before
                </span>
              ) : (
                <span className="min-w-0 text-[11px] font-semibold text-black/50 [overflow-wrap:anywhere]">
                  {option.packName}
                </span>
              )}
            </span>
            <span className="break-words text-xl font-bold leading-tight tracking-[-0.03em]">
              {option.term}
            </span>
          </span>
          <ScoreMultiplierPill option={option} />
        </button>
        <div className="flex shrink-0 flex-col divide-y divide-black/10 border-l border-black/10">
          {meaning !== null ? (
            <button
              type="button"
              aria-expanded={meaningShown}
              aria-controls={meaningId}
              aria-label={`What’s this? Meaning of ${option.term}`}
              onClick={() => setMeaningShown((shown) => !shown)}
              className={cx(
                'grid min-h-10 min-w-14 flex-1 place-items-center text-base font-bold text-[#5c4cf2] transition hover:bg-black/5',
                meaningShown && 'bg-[#efe9de]',
              )}
            >
              <span aria-hidden="true">{meaningShown ? '×' : '?'}</span>
            </button>
          ) : null}
          <button
            type="button"
            disabled={!canSwap}
            aria-label={swapLabel(option.term)}
            onClick={() => swap('seen-before')}
            className="min-h-10 min-w-14 flex-1 px-2 text-xs font-bold transition hover:bg-black/5 disabled:text-black/30"
          >
            Swap
          </button>
        </div>
      </div>
      {meaning !== null && meaningShown ? (
        <div id={meaningId} className="border-t border-black/10 px-3 py-2">
          <Meaning
            meaning={meaning}
            canSwap={canSwap}
            onSwap={() => swap('unknown-definition')}
          />
        </div>
      ) : null}
    </li>
  )
}

function Meaning({
  meaning,
  canSwap,
  onSwap,
}: {
  readonly meaning: string
  readonly canSwap: boolean
  readonly onSwap: () => void
}) {
  return (
    <div className="grid gap-2">
      <p className="text-sm leading-5 text-black/70">{meaning}</p>
      <button
        type="button"
        disabled={!canSwap}
        onClick={onSwap}
        className={SWAP_BUTTON_CLASS}
      >
        Still don’t know it? Swap
      </button>
    </div>
  )
}

function swapLabel(term: string): string {
  return `Swap ${term} for another word`
}

const SWAP_BUTTON_CLASS =
  'min-h-11 rounded-xl border border-black/10 bg-white px-2 text-xs font-bold transition hover:bg-[#ffd9cf] disabled:border-black/15 disabled:text-black/35 disabled:hover:bg-white'

function SwapButton({
  term,
  disabled,
  onClick,
  className,
}: {
  readonly term: string
  readonly disabled: boolean
  readonly onClick: () => void
  readonly className?: string | undefined
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={swapLabel(term)}
      onClick={onClick}
      className={cx(SWAP_BUTTON_CLASS, className)}
    >
      Swap
    </button>
  )
}
