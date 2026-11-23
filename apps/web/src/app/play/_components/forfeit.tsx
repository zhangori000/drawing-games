'use client'

import {
  TEAM_NAMES,
  otherTeam,
  type MemberView,
  type SurrenderView,
} from '@drawing-games/game-core'

import { Button } from '@/components/ui/button'
import { cx } from '@/components/ui/cx'
import { IconButton } from '@/components/ui/icon-button'
import { FlagIcon } from '@/components/ui/icons'
import { Modal } from '@/components/ui/modal'

import { useRoomSession } from './room-session'

/** Whether the viewer may vote to forfeit now (any time in a match). */
export function useCanForfeit(): boolean {
  return useRoomSession().view.surrender?.canVote ?? false
}

/**
 * The top bar's Forfeit button: any time in a match (draft, drawing,
 * results, Showdown). It opens `ForfeitDialog`. Below 360 px the top bar
 * has no room for it; the Leave dialog offers forfeiting there.
 */
export function ForfeitButton({
  slim,
  onClick,
}: {
  readonly slim: boolean
  readonly onClick: () => void
}) {
  if (!useCanForfeit()) return null
  return (
    <IconButton
      label="Forfeit the match"
      onClick={onClick}
      className={cx(
        slim ? 'size-9!' : 'max-[389px]:size-9',
        'max-[359px]:hidden',
      )}
      data-testid="forfeit-button"
    >
      <FlagIcon width={20} height={20} />
    </IconButton>
  )
}

/**
 * Asks first; confirming is a yes vote, which ends the match at once for a
 * player alone on their team (bots never vote) and otherwise opens the
 * team's vote (`ForfeitVotePrompt`).
 */
export function ForfeitDialog({
  open,
  onClose,
}: {
  readonly open: boolean
  readonly onClose: () => void
}) {
  const { view } = useRoomSession()
  const surrender = view.surrender
  if (surrender === null || !surrender.canVote) return null
  return (
    <ForfeitDialogContent open={open} surrender={surrender} onClose={onClose} />
  )
}

function ForfeitDialogContent({
  open,
  surrender,
  onClose,
}: {
  readonly open: boolean
  readonly surrender: SurrenderView
  readonly onClose: () => void
}) {
  const { actions, pending } = useRoomSession()
  const winner = TEAM_NAMES[otherTeam(surrender.team)]
  const alone = surrender.votesNeeded <= 1
  const forfeit = () =>
    pending.run('forfeit', async () => {
      await actions.voteSurrender(true)
      onClose()
    })
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Forfeit the match?"
      description={
        alone
          ? `The match ends now and ${winner} wins.`
          : `Your team votes: the match ends and ${winner} wins if ${surrender.votesNeeded} of you agree. The clock keeps running while they answer.`
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Keep playing
          </Button>
          <Button
            variant="accent"
            loading={pending.has('forfeit')}
            onClick={() => void forfeit()}
            data-testid="forfeit-confirm"
          >
            {alone ? 'Forfeit' : 'Ask to forfeit'}
          </Button>
        </>
      }
    />
  )
}

/**
 * The team's open forfeit vote, over the top of every match screen (so the
 * canvas never moves): teammates who have not answered get Forfeit / Keep
 * playing; whoever voted yes sees the count and can take it back. Hidden
 * once the viewer said no, and once the vote can no longer pass.
 */
export function ForfeitVotePrompt() {
  const { view, actions, pending } = useRoomSession()
  const surrender = view.surrender
  if (surrender === null || !surrender.open || !surrender.canVote) return null
  if (surrender.myVote === false) return null
  const asked = surrender.myVote === true
  const count = `${surrender.votesFor}/${surrender.votesNeeded}`
  const vote = (approve: boolean) =>
    void pending.run(approve ? 'forfeit-yes' : 'forfeit-no', () =>
      actions.voteSurrender(approve),
    )
  return (
    <section
      aria-labelledby="forfeit-vote-heading"
      data-testid="forfeit-prompt"
      className="pointer-events-auto flex w-full max-w-md flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border-2 border-[#181713] bg-[#fffdf7] px-3 py-2 shadow-[3px_3px_0_#181713]"
    >
      <p
        id="forfeit-vote-heading"
        className="min-w-0 flex-1 text-sm font-black"
        aria-live="polite"
      >
        {asked
          ? 'You asked to forfeit. Waiting for your team'
          : `${proposers(view.members, surrender.yesVoterIds)} to forfeit`}{' '}
        <span className="font-mono tabular-nums text-black/60">{count}</span>
      </p>
      <div className="flex shrink-0 gap-2">
        {asked ? (
          <Button
            size="sm"
            variant="secondary"
            loading={pending.has('forfeit-no')}
            onClick={() => vote(false)}
          >
            Take it back
          </Button>
        ) : (
          <>
            <Button
              size="sm"
              variant="secondary"
              loading={pending.has('forfeit-no')}
              onClick={() => vote(false)}
            >
              Keep playing
            </Button>
            <Button
              size="sm"
              variant="accent"
              loading={pending.has('forfeit-yes')}
              onClick={() => vote(true)}
            >
              Forfeit
            </Button>
          </>
        )}
      </div>
    </section>
  )
}

/** "Ana wants", "Ana and Ben want", "3 teammates want". */
function proposers(
  members: readonly MemberView[],
  ids: readonly string[],
): string {
  const names = ids.map(
    (id) =>
      members.find((member) => member.id === id)?.displayName ?? 'A teammate',
  )
  if (names.length === 1) return `${names[0]} wants`
  if (names.length === 2) return `${names[0]} and ${names[1]} want`
  return `${names.length} teammates want`
}
