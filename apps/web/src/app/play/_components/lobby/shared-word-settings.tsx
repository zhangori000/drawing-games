'use client'

import { sharedWordOn, type SharedWordPicker } from '@drawing-games/game-core'

import type { Choice } from '../../_lib/settings-options'
import type { SettingsDraft } from '../../_lib/use-settings-draft'
import { ChoiceGroup, Toggle } from '../shared/controls'
import { Card } from '../shared/layout'

const PICKER_CHOICES: readonly Choice<SharedWordPicker>[] = [
  {
    value: 'trailing',
    label: 'Team behind',
    description: 'The team behind on points picks: a comeback chance.',
  },
  {
    value: 'alternate',
    label: 'Take turns',
    description: 'Sun picks, then Moon, then Sun, whatever the score.',
  },
  {
    value: 'leading',
    label: 'Team ahead',
    description: 'The team ahead on points picks.',
  },
]

/** Who picks on a tie (game-core's `chooseWordPicker` is the rule). */
const TIE_RULE =
  'On a tie, the team that didn’t pick last time picks. Sun picks first.'

/**
 * "Same word for both teams" and who picks it (game-core's `sharedWord` and
 * `sharedWordPicker`). Self-contained so the settings panel only places it.
 */
export function SharedWordSettings({
  draft,
  editable,
}: {
  readonly draft: SettingsDraft
  readonly editable: boolean
}) {
  const settings = draft.settings
  const readOnly = !editable
  const shared = sharedWordOn(settings)
  return (
    <Card labelledBy="settings-shared-word" className="grid gap-5">
      <h3
        id="settings-shared-word"
        className="text-lg font-black tracking-[-0.02em]"
      >
        The word
      </h3>
      <Toggle
        label="Same word for both teams"
        description={
          shared
            ? 'One drawer picks the word and the other team draws it too. The other drawer watches the pick; each team still scores on its own clock, with the same difficulty bonus. The other team never sees the cards, only swaps.'
            : 'Off: each drawer picks their own team’s word.'
        }
        checked={shared}
        readOnly={readOnly}
        onChange={(value) => draft.update({ sharedWord: value })}
      />
      {shared ? (
        <ChoiceGroup
          label="Who picks the word"
          value={settings.sharedWordPicker}
          choices={PICKER_CHOICES}
          readOnly={readOnly}
          onChange={(value) => draft.update({ sharedWordPicker: value })}
          hint={TIE_RULE}
        />
      ) : null}
    </Card>
  )
}
