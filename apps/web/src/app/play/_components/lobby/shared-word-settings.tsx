'use client'

import { sharedWordOn, type SharedWordPicker } from '@drawing-games/game-core'

import type { Choice } from '../../_lib/settings-options'
import type { SettingsDraft } from '../../_lib/use-settings-draft'
import { ChoiceGroup, Toggle } from '../shared/controls'

/** Who picks on a tie (game-core's `chooseWordPicker` is the rule). */
const TIE_RULE =
  'If the score is tied, the team that didn’t pick last time picks (Team 1 goes first).'

const PICKER_CHOICES: readonly Choice<SharedWordPicker>[] = [
  {
    value: 'trailing',
    label: 'Losing team',
    description: `The team with fewer points picks the word, so they get a chance to catch up. ${TIE_RULE}`,
  },
  {
    value: 'alternate',
    label: 'Take turns',
    description:
      'Team 1 picks first, then Team 2, then Team 1 again, whatever the score.',
  },
  {
    value: 'leading',
    label: 'Winning team',
    description: `The team with more points picks the word. ${TIE_RULE}`,
  },
]

/**
 * "Same word for both teams" and who picks it (game-core's `sharedWord` and
 * `sharedWordPicker`). The two controls only; the settings panel places
 * them.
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
    <>
      <Toggle
        label="Same word for both teams"
        description={
          shared
            ? 'On: one drawer picks a word and both teams draw it.'
            : 'Off: each drawer picks a word for their own team.'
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
        />
      ) : null}
    </>
  )
}
