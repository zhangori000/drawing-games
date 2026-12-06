'use client'

import { useId, useState, type ReactNode } from 'react'

import { cx } from '@/components/ui/cx'
import { plural } from '@/lib/plural'

import {
  minimumCustomWordsForOnly,
  setPacksEnabled,
  togglePackIds,
  type PackToggle,
} from '../../_lib/settings-options'
import type { SettingsDraft } from '../../_lib/use-settings-draft'
import { useRoomSession } from '../room-session'
import { MyPacks } from './my-packs'
import { NewCategoriesNote, PackPicker } from './pack-picker'
import { PublicPacks } from './public-packs'
import { RoomWords } from './room-words'
import { GroupSwitch, WordGroup } from './word-group'

export function WordSources({
  draft,
  editable,
  difficulty,
}: {
  readonly draft: SettingsDraft
  readonly editable: boolean
  readonly difficulty?: ReactNode
}) {
  const { packs, view } = useRoomSession()
  const settings = draft.settings
  const enabled = new Set(settings.packIds)
  const lobby = view.lobby
  const onlyCustom = settings.customWordsMode === 'only'

  const [rejectedPackToggle, setRejectedPackToggle] = useState<{
    readonly message: string
    readonly packIds: readonly string[]
  } | null>(null)
  const packRefusal =
    rejectedPackToggle !== null &&
    sameList(rejectedPackToggle.packIds, settings.packIds)
      ? rejectedPackToggle.message
      : null
  const packsHintId = useId()

  const applyPacks = (result: PackToggle) => {
    if ('refused' in result) {
      setRejectedPackToggle({
        message: result.refused,
        packIds: settings.packIds,
      })
      return
    }
    setRejectedPackToggle(null)
    draft.update({ packIds: result.packIds })
  }
  const packSettings = {
    ...settings,
    customWordCountWhenListIsHidden: view.settings.customWordCount,
  }
  const togglePack = (packId: string) =>
    applyPacks(togglePackIds(packSettings, packId))
  const setCategory = (packIds: readonly string[], on: boolean) =>
    applyPacks(setPacksEnabled(packSettings, packIds, on))

  const repeats = lobby !== null && lobby.repeatsFromRound !== null
  const previouslyEncounteredPoolWordCount =
    lobby === null ? 0 : lobby.poolSize - lobby.freshWordCount
  const runningLow =
    lobby !== null &&
    lobby.freshWordCount < settings.rounds * settings.wordChoiceCount * 2

  const customCount = editable
    ? settings.customWords.length
    : view.settings.customWordCount
  const ownNeeded = minimumCustomWordsForOnly(settings.wordChoiceCount)
  const packWordCount = packs
    .filter((pack) => enabled.has(pack.id))
    .reduce((sum, pack) => sum + pack.wordCount, 0)

  return (
    <section
      aria-labelledby="words-heading"
      data-testid="word-settings"
      className="grid gap-2"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 id="words-heading" className="text-base font-bold">
          Words
        </h3>
        {lobby ? (
          <span
            data-testid="fresh-words"
            className={cx(
              'text-sm text-ink/55',
              (repeats || runningLow) && 'font-semibold text-bad',
            )}
          >
            {repeats ? (
              'Words will repeat in this match'
            ) : (
              <>
                {wordCount(lobby.poolSize)} in play
                {previouslyEncounteredPoolWordCount > 0 ? (
                  <>
                    {' · '}
                    <span className="whitespace-nowrap font-semibold text-alert-ink">
                      {previouslyEncounteredPoolWordCount} already seen
                    </span>
                  </>
                ) : null}
              </>
            )}
          </span>
        ) : null}
      </div>
      {lobby && lobby.repeatsFromRound !== null ? (
        <p
          role="status"
          data-testid="repeat-warning"
          className="rounded-xl border border-ink/10 bg-alert-soft px-4 py-3 text-sm leading-6"
        >
          <strong className="font-bold">Words will repeat.</strong> This room
          has {plural(lobby.unusedWordCount, 'word')} it hasn’t drawn yet, so{' '}
          {lobby.repeatsFromRound === 1
            ? 'from the first round'
            : `from round ${lobby.repeatsFromRound}`}{' '}
          some cards may be words already drawn here (the drawer sees them
          marked).{' '}
          {onlyCustom
            ? 'Add more words, mix them with packs, or play fewer rounds.'
            : 'Turn on more packs, add words, or play fewer rounds.'}
        </p>
      ) : lobby ? (
        <p className="text-sm leading-6 text-ink/60">
          {previouslyEncounteredPoolWordCount > 0
            ? `Already seen: drawn, guessed or skipped by someone here. Those ${plural(previouslyEncounteredPoolWordCount, 'word')} come up last. `
            : null}
          A word drawn in this room is not used again.
        </p>
      ) : null}

      {difficulty}

      <WordGroup
        icon="🎲"
        title="Built-in packs"
        testId="game-packs"
        control={
          <GroupSwitch
            label="Use built-in packs"
            testId="built-in-switch"
            checked={!onlyCustom}
            disabled={!editable || (!onlyCustom && customCount < ownNeeded)}
            onChange={(on) =>
              draft.update({ customWordsMode: on ? 'mix' : 'only' })
            }
          />
        }
        summary={
          onlyCustom ? (
            'Off · only your own words are used'
          ) : editable && customCount < ownNeeded ? (
            <>
              Words that come with the game · add {ownNeeded} of your own to
              turn these off
            </>
          ) : (
            <>
              {plural(settings.packIds.length, 'pack')} on ·{' '}
              {wordCount(packWordCount)}
              <NewCategoriesNote packs={packs} />
            </>
          )
        }
      >
        <fieldset
          className={cx('grid gap-2', onlyCustom && 'opacity-60')}
          aria-describedby={packsHintId}
        >
          <legend className="sr-only">Word packs</legend>
          <PackPicker
            packs={packs}
            enabled={enabled}
            editable={editable}
            onToggle={togglePack}
            onSetCategory={setCategory}
          />
          <p
            id={packsHintId}
            role="status"
            data-testid="packs-hint"
            className={cx(
              packRefusal &&
                'mt-1 rounded-xl bg-alert-soft px-3 py-1.5 text-sm font-semibold leading-6',
            )}
          >
            {packRefusal}
          </p>
        </fieldset>
      </WordGroup>

      <WordGroup
        icon="🌍"
        title="Public packs"
        testId="public-packs"
        summary="Word packs other players shared"
      >
        <PublicPacks draft={draft} editable={editable} />
      </WordGroup>

      <WordGroup
        icon="📁"
        title="My packs"
        testId="my-packs"
        summary="Word packs you made in My words"
      >
        <MyPacks draft={draft} editable={editable} />
      </WordGroup>

      <WordGroup
        icon="✏️"
        title="This room’s words"
        testId="room-words"
        defaultOpen={editable && settings.customWords.length > 0}
        summary={
          customCount > 0
            ? plural(customCount, 'word')
            : 'Type your own words for this room'
        }
      >
        <RoomWords draft={draft} editable={editable} />
      </WordGroup>
    </section>
  )
}

function wordCount(count: number): string {
  return `${count.toLocaleString('en-US')} ${count === 1 ? 'word' : 'words'}`
}

function sameList(left: readonly string[], right: readonly string[]): boolean {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  )
}
