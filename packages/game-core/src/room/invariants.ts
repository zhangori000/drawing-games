import { frenzyPoints } from './frenzy'
import { MODE_PICK_MS } from './mode-pick'
import {
  SHOWDOWN_FIRST_CLEAR_BONUS,
  SHOWDOWN_POINTS_PER_CARD,
} from '../scoring'
import type { TeamId } from '../types'
import { otherTeam, TEAM_IDS } from '../types'
import {
  GUESS_FEED_LIMIT,
  MAX_STORED_MEMBERS_INCLUDING_LEFT,
} from './constants'
import { activeMembers, findMember, teamRoster } from './members'
import type { RoomSettings } from './settings'
import { MAX_MEMBERS_PER_TEAM, MAX_ROOM_MEMBERS } from './settings'
import { chosenOption } from './selectors'
import type { MatchState, RoomState, RoundState } from './types'
import { ROOM_STATE_VERSION } from './types'
import { resultsDeadlineWithVotes } from './votes'
import { roomPool, roundWordDemand } from './words'

export class RoomInvariantError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RoomInvariantError'
  }
}

function check(condition: boolean, message: string): asserts condition {
  if (!condition) throw new RoomInvariantError(message)
}

function checkMembers(state: RoomState): void {
  const ids = state.members.map((member) => member.id)
  check(new Set(ids).size === ids.length, 'member ids must be unique')
  const active = activeMembers(state)
  check(active.length <= MAX_ROOM_MEMBERS, 'too many members')
  check(
    state.members.length <= MAX_STORED_MEMBERS_INCLUDING_LEFT,
    'too many stored members',
  )
  for (const team of TEAM_IDS) {
    check(
      teamRoster(state, team).length <= MAX_MEMBERS_PER_TEAM,
      `team ${team} is over capacity`,
    )
  }
  for (const member of state.members) {
    if (member.kind === 'bot') {
      check(
        member.connected && member.ready,
        `bot ${member.id} must be connected and ready`,
      )
      check(
        member.accountId === null,
        `bot ${member.id} must not have an account`,
      )
    }
    if (member.left === true) {
      check(state.phase !== 'lobby', `left member ${member.id} still in lobby`)
      check(!member.connected, `left member ${member.id} is connected`)
      check(
        member.memory.avoid.length === 0 && member.memory.soft.length === 0,
        `left member ${member.id} still holds word memory`,
      )
    }
  }
  const humans = active.filter((member) => member.kind === 'human')
  if (state.hostId === null) {
    check(humans.length === 0, 'a room with humans must have a host')
  } else {
    check(
      humans.some((member) => member.id === state.hostId),
      'host must be an active human member',
    )
  }
}

function expectedDeadline(state: RoomState): number | null {
  const match = state.match
  switch (state.phase) {
    case 'lobby':
    case 'stats':
      return null
    case 'word-draft':
      return match?.round?.draftDeadlineAtMs ?? Number.NaN
    case 'drawing':
      return match?.round?.drawingDeadlineAtMs ?? Number.NaN
    case 'round-results': {
      const endedAt = match?.round?.endedAtMs
      if (endedAt === null || endedAt === undefined) return Number.NaN
      return resultsDeadlineWithVotes(
        state,
        endedAt + state.settings.roundResultsSeconds * 1000,
      )
    }
    case 'showdown':
      return match?.showdown?.deadlineAtMs ?? Number.NaN
    case 'mode-pick':
      return (match?.modePick?.startedAtMs ?? Number.NaN) + MODE_PICK_MS
  }
}

function checkFrenzyRound(state: RoomState, round: RoundState): void {
  const words = round.frenzyWords ?? []
  for (const team of TEAM_IDS) {
    const teamRound = round.teams[team]
    const frenzy = teamRound.frenzy
    check(frenzy !== undefined, `team ${team} has no Frenzy boards`)
    check(teamRound.solution === null, 'Frenzy rounds have no single solution')
    const drawer = findMember(state, teamRound.drawerId)
    check(drawer?.team === team, `team ${team} drawer must be on the team`)
    check(teamRound.guesses.length <= GUESS_FEED_LIMIT, 'guess feed over limit')
    const dealt = [
      ...frenzy.results.map((result) => result.wordIndex),
      ...(round.endedAtMs === null
        ? frenzy.boards.flatMap((board) =>
            board.wordIndex === null ? [] : [board.wordIndex],
          )
        : []),
    ]
    check(
      new Set(dealt).size === dealt.length,
      `team ${team} dealt a Frenzy word twice`,
    )
    check(
      dealt.every((index) => index >= 0 && index < words.length),
      `team ${team} dealt a word outside the list`,
    )
    check(frenzy.pointer <= words.length, `team ${team} pointer past the list`)
  }
}

function checkRound(
  state: RoomState,
  round: RoundState,
  drafting: boolean,
): void {
  if (round.mode === 'frenzy') {
    checkFrenzyRound(state, round)
    return
  }
  const picker = round.wordPicker
  if (picker !== undefined) {
    const pickerRound = round.teams[picker]
    const waiting = round.teams[otherTeam(picker)]
    if (pickerRound.chosenWordId === null) {
      check(
        waiting.options.length === 0 && waiting.chosenWordId === null,
        `team ${waiting.team} has cards before the shared pick`,
      )
    } else {
      check(
        waiting.options.length === 1 &&
          waiting.chosenWordId === pickerRound.chosenWordId &&
          waiting.chosenBy === 'shared',
        `team ${waiting.team} must have the shared word`,
      )
    }
  }
  for (const team of TEAM_IDS) {
    const teamRound = round.teams[team]
    check(teamRound.team === team, 'team round keyed by its team')
    const waitingForPick =
      picker !== undefined &&
      picker !== team &&
      round.teams[picker].chosenWordId === null
    check(
      teamRound.options.length > 0 || waitingForPick,
      `team ${team} has no draft cards`,
    )
    check(
      new Set(teamRound.options.map((option) => option.wordId)).size ===
        teamRound.options.length,
      `team ${team} has duplicate cards`,
    )
    if (state.phase !== 'lobby') {
      const drawer = findMember(state, teamRound.drawerId)
      check(drawer?.team === team, `team ${team} drawer must be on the team`)
    }
    if (teamRound.chosenWordId !== null) {
      check(
        chosenOption(teamRound) !== null,
        `team ${team} chose a missing card`,
      )
    }
    const highlighted = teamRound.highlightedWordId ?? null
    if (highlighted !== null) {
      check(
        picker === team &&
          teamRound.options.some((option) => option.wordId === highlighted),
        `team ${team} highlights a card it may not or does not hold`,
      )
    }
    if (!drafting) {
      check(
        teamRound.chosenWordId !== null,
        `team ${team} has no word after the draft`,
      )
    }
    check(teamRound.guesses.length <= GUESS_FEED_LIMIT, 'guess feed over limit')
    if (teamRound.solution !== null) {
      check(teamRound.solution.points >= 0, 'negative round points')
      check(
        teamRound.solution.points === teamRound.solution.breakdown.total,
        'solution points must match its breakdown',
      )
    }
  }
}

function poolFitsSeparateHands(settings: RoomSettings): boolean {
  return roomPool(settings).length >= 2 * settings.wordChoiceCount
}

function checkRoundFitsSettings(
  settings: RoomSettings,
  round: RoundState,
): void {
  if (round.mode === 'frenzy') return
  if (round.wordPicker === undefined && poolFitsSeparateHands(settings)) {
    const opponentCardIds = new Set(
      round.teams.B.options.map((option) => option.wordId),
    )
    for (const { wordId } of round.teams.A.options) {
      check(
        !opponentCardIds.has(wordId),
        `teams share draft card ${wordId} in round ${round.number}`,
      )
    }
  }
  for (const team of TEAM_IDS) {
    check(
      round.teams[team].replacements.length <= settings.replacementsPerDrawer,
      `team ${team} exceeded word swaps`,
    )
  }
}

function poolCoversEveryDrawnWordAndOneMoreRound(state: RoomState): boolean {
  return (
    roomPool(state.settings).length >=
    state.wordMemory.usedWordIds.length + roundWordDemand(state.settings)
  )
}

function checkMatchFitsSettings(
  state: RoomState,
  match: MatchState,
  playedRounds: readonly RoundState[],
): void {
  check(match.completedRounds <= state.settings.rounds, 'too many rounds')
  for (const round of playedRounds) {
    checkRoundFitsSettings(state.settings, round)
  }
  if (poolCoversEveryDrawnWordAndOneMoreRound(state)) {
    const chosen = playedRounds
      .flatMap((round) => [
        ...new Set(TEAM_IDS.map((team) => round.teams[team].chosenWordId)),
      ])
      .filter((id): id is string => id !== null)
    check(
      new Set(chosen).size === chosen.length,
      'a chosen word repeated within the match',
    )
  }
}

function settingsMayHaveChangedSinceTheMatch(state: RoomState): boolean {
  return state.phase === 'lobby'
}

function expectedScore(match: MatchState, team: TeamId): number {
  const rounds = match.history.reduce((sum, round) => {
    const points =
      round.mode === 'frenzy'
        ? frenzyPoints(round.teams[team])
        : (round.teams[team].solution?.points ?? 0)
    return sum + points + (round.winner === team ? round.shutdownBonus : 0)
  }, 0)
  return rounds + match.showdownPoints[team]
}

function checkShowdown(match: MatchState): void {
  const showdown = match.showdown
  if (showdown === null) {
    check(
      match.showdownPoints.A === 0 && match.showdownPoints.B === 0,
      'showdown points without a showdown',
    )
    return
  }
  for (const team of TEAM_IDS) {
    const teamState = showdown.teams[team]
    check(
      teamState.cardIndex <= teamState.cards.length,
      'card index out of range',
    )
    const finished = teamState.cardIndex === teamState.cards.length
    check(
      finished === (teamState.finishedAtMs !== null),
      `showdown team ${team} finish flag mismatch`,
    )
    check(
      finished === (teamState.drawerId === null),
      'finished teams have no drawer',
    )
    const bonus =
      showdown.firstClearTeam === team ? SHOWDOWN_FIRST_CLEAR_BONUS : 0
    check(
      match.showdownPoints[team] ===
        teamState.cardIndex * SHOWDOWN_POINTS_PER_CARD + bonus,
      `showdown points for ${team} must equal cleared cards`,
    )
  }
}

function checkMatch(state: RoomState, match: MatchState): void {
  for (const team of TEAM_IDS) {
    check(
      match.scores[team] === expectedScore(match, team),
      `team ${team} score must equal awarded points`,
    )
  }
  check(
    match.completedRounds === match.history.length,
    'history length mismatch',
  )
  check(
    match.drawerTurns.A === match.completedRounds &&
      match.drawerTurns.B === match.completedRounds,
    'drawer turns advance once per round',
  )
  checkShowdown(match)

  const running = state.phase !== 'lobby' && state.phase !== 'stats'
  check(
    running === (match.endedAtMs === null),
    'match end must match the phase',
  )
  if (running) {
    for (const member of activeMembers(state)) {
      check(member.id in match.stats, `member ${member.id} has no match stats`)
    }
  }
  const liveRound =
    match.round !== null && match.round.number > match.completedRounds
      ? match.round
      : null
  for (const round of match.history) checkRound(state, round, false)
  if (liveRound !== null) {
    checkRound(
      state,
      liveRound,
      state.phase === 'word-draft' || liveRound.drawingStartedAtMs === null,
    )
    if (state.phase === 'drawing') {
      check(
        TEAM_IDS.some((team) => liveRound.teams[team].solution === null),
        'both teams solved but drawing continues',
      )
    }
  }
  if (state.phase === 'word-draft' || state.phase === 'drawing') {
    check(liveRound !== null, `${state.phase} needs a live round`)
  }

  if (!settingsMayHaveChangedSinceTheMatch(state)) {
    checkMatchFitsSettings(state, match, [
      ...match.history,
      ...(liveRound === null ? [] : [liveRound]),
    ])
  }
}

export function assertRoomInvariants(state: RoomState): void {
  check(state.version === ROOM_STATE_VERSION, 'unknown state version')
  check(
    Number.isInteger(state.rngState) &&
      state.rngState >= 0 &&
      state.rngState < 2 ** 32,
    'rngState must be uint32',
  )
  check(
    Number.isSafeInteger(state.seq) && state.seq >= 0,
    'seq must be a non-negative integer',
  )
  checkMembers(state)

  const deadline = expectedDeadline(state)
  check(
    state.phaseDeadlineAtMs === deadline,
    `phase ${state.phase} deadline ${String(state.phaseDeadlineAtMs)} != ${String(deadline)}`,
  )
  if (state.phase !== 'lobby')
    check(state.match !== null, `${state.phase} needs a match`)
  if (
    state.phase === 'word-draft' ||
    state.phase === 'drawing' ||
    state.phase === 'round-results'
  ) {
    check(state.match?.round != null, `${state.phase} needs a round`)
  }
  if (state.phase === 'showdown')
    check(state.match?.showdown != null, 'showdown state missing')
  if (state.match !== null) checkMatch(state, state.match)

  const schedule = state.bots.schedule
  for (let index = 1; index < schedule.length; index += 1) {
    check(
      (schedule[index - 1]?.atMs ?? 0) <= (schedule[index]?.atMs ?? 0),
      'bot schedule must be sorted',
    )
  }
  for (const item of schedule) {
    check(
      findMember(state, item.botId)?.kind === 'bot',
      'schedule item for a non-bot',
    )
  }
  if (
    state.phase === 'lobby' ||
    state.phase === 'stats' ||
    state.phase === 'round-results'
  ) {
    check(schedule.length === 0, `no bot work expected during ${state.phase}`)
  }

  const used = state.wordMemory.usedWordIds
  check(
    Object.values(state.wordMemory.offeredAt).every(
      (draft) => draft >= 1 && draft <= state.wordMemory.draftCounter,
    ),
    'offeredAt must reference past drafts',
  )
  check(used.length <= 1000, 'used word list over cap')
}
