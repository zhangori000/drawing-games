import type { DrawingAction } from '@drawing-games/drawing-model'
import type { GuessVerdict, RoomView, TeamId } from '@drawing-games/game-core'
import {
  accountIdFromToken,
  type DraftReplacementReason,
  type RoomSettingsPatch,
} from '@drawing-games/protocol'

import { readAccountToken, subscribeAccountToken } from '../account/token-store'
import { rememberDisplayName } from '../identity'
import {
  getWordHistory,
  isRecordableWordId,
  recordWordHistory,
} from '../word-history'
import { CanvasStore } from './canvas-store'
import { RoomCommandError, isRoomCommandError } from './command-error'
import { GuessPacer } from './guess-pacer'
import { autoPickNotice } from './auto-pick-notice'
import { drawerHandoffNotice } from './handoff-notice'
import { RoomConnection } from './room-connection'
import type {
  JoinParams,
  RoomCommand,
  RoomConnectionEvent,
  RoomConnectionOptions,
  RoomConnectionStatus,
  SavedSeatSummary,
  SendOptions,
} from './room-connection'
import { SeenWordsTracker } from './seen-words'

export interface RoomToast {
  readonly id: number
  readonly message: string
  readonly tone: 'error' | 'info'
}

export interface GuessFeedback {
  readonly id: number
  readonly text: string
  readonly verdict: GuessVerdict
  readonly canvasId: string | null
}

export interface RoomClientSnapshot {
  readonly status: RoomConnectionStatus
  readonly view: RoomView | null
  readonly memberId: string | null
  readonly savedSeat: SavedSeatSummary | null
  readonly lastFeedback: GuessFeedback | null
  readonly toasts: readonly RoomToast[]
}

export interface RoomActions {
  join(params: JoinParams): Promise<void>
  resumeSavedSeat(): void
  leave(): Promise<void>
  setTeam(team: TeamId, memberId?: string): Promise<void>
  shuffle(): Promise<void>
  setReady(ready: boolean): Promise<void>
  updateSettings(patch: RoomSettingsPatch): Promise<void>
  addBot(team: TeamId): Promise<void>
  removeMember(memberId: string): Promise<void>
  makeHost(memberId: string): Promise<void>
  setTeamName(team: TeamId, name: string): Promise<void>
  start(): Promise<void>
  selectWord(optionId: string): Promise<void>
  highlightWord(optionId: string | null): Promise<void>
  replaceWord(optionId: string, reason: DraftReplacementReason): Promise<void>
  guess(text: string): Promise<void>
  voteHint(approve: boolean): Promise<void>
  skipFrenzyWord(canvasId: string): Promise<void>
  voteSurrender(approve: boolean): Promise<void>
  continueRound(): Promise<void>
  devSkipPhase(outcome?: 'win' | 'lose'): Promise<void>
  rematch(mode: 'same-settings' | 'change-settings'): Promise<void>
  linkAccount(accountToken: string | null): Promise<void>
  sendDrawing(canvasId: string, ops: readonly DrawingAction[]): void
  reclaim(): void
  dismissToast(id: number): void
}

const MAX_TOASTS = 4

export interface AccountTokenSource {
  read(): string | null
  subscribe(listener: () => void): () => void
}

const browserAccountTokens: AccountTokenSource = {
  read: readAccountToken,
  subscribe: subscribeAccountToken,
}

export type RoomClientConnectionOptions = Omit<
  RoomConnectionOptions,
  'roomCode' | 'getAccountToken' | 'getWordHistory'
> & {
  readonly accountTokens?: AccountTokenSource
}

interface AccountLinkRequest {
  readonly token: string | null
  readonly promise: Promise<void>
}

export class RoomClient {
  readonly roomCode: string
  readonly canvasStore: CanvasStore
  readonly actions: RoomActions

  private connection: RoomConnection | null = null
  private detach: () => void = () => {}
  private snapshot: RoomClientSnapshot
  private readonly listeners = new Set<() => void>()
  private readonly seenWords = new SeenWordsTracker()
  private readonly guessPacer: GuessPacer
  private nextToastId = 1
  private nextFeedbackId = 1
  private readonly connectionOptions: Omit<
    RoomClientConnectionOptions,
    'accountTokens'
  >
  private readonly accountTokens: AccountTokenSource
  private accountLink: AccountLinkRequest | null = null
  private accountMismatchBeingSyncedOrRefused: string | null = null

  static readonly initialSnapshot: RoomClientSnapshot = Object.freeze({
    status: 'connecting',
    view: null,
    memberId: null,
    savedSeat: null,
    lastFeedback: null,
    toasts: [],
  })

  constructor(
    roomCode: string,
    connectionOptions: RoomClientConnectionOptions = {},
  ) {
    this.roomCode = roomCode
    const { accountTokens = browserAccountTokens, ...rest } = connectionOptions
    this.connectionOptions = rest
    this.accountTokens = accountTokens
    this.snapshot = RoomClient.initialSnapshot
    this.canvasStore = new CanvasStore({
      timers: connectionOptions.timers,
      canSend: () => this.connection?.canSendDrawing() ?? false,
      requestResync: () => this.connection?.resync(),
      sendBatch: (canvasId, ops) => {
        const connection = this.connection
        if (!connection) {
          return Promise.reject(new RoomCommandError('CLOSED', 'Offline'))
        }
        return connection.send(
          { type: 'drawing.batch', canvasId, operations: [...ops] },
          {
            timeoutMs: null,
            resendWhenRateLimited: true,
            isCurrent: () => canDrawOn(connection.getState().view, canvasId),
          },
        )
      },
    })
    this.guessPacer = new GuessPacer({
      send: (text, isForActiveCanvas) =>
        this.run({ type: 'guess.submit', text }, false, {
          isCurrent: isForActiveCanvas,
        }).catch(settleQuietlyWhenCanvasMovedOn),
      timers: connectionOptions.timers,
      now: connectionOptions.now,
    })
    this.actions = this.createActions()
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = (): RoomClientSnapshot => this.snapshot

  serverNow = (): number => this.connection?.serverNow() ?? Date.now()

  start(): void {
    if (this.connection) return
    const connection = new RoomConnection({
      ...this.connectionOptions,
      roomCode: this.roomCode,
      getAccountToken: () => this.accountTokens.read(),
      getWordHistory,
    })
    this.connection = connection
    const offState = connection.subscribe(() => this.syncConnectionState())
    const offEvents = connection.onEvent((event) => this.handleEvent(event))
    const offAccount = this.accountTokens.subscribe(() =>
      this.syncAccountLink(),
    )
    this.detach = () => {
      offState()
      offEvents()
      offAccount()
    }
    this.syncConnectionState()
    connection.connect()
  }

  stop(): void {
    const connection = this.connection
    if (!connection) return
    this.detach()
    this.connection = null
    this.guessPacer.cancel(
      new RoomCommandError('CLOSED', 'Not connected to the room.'),
    )
    this.accountLink = null
    this.accountMismatchBeingSyncedOrRefused = null
    this.canvasStore.dispose()
    connection.dispose()
  }

  private syncConnectionState(): void {
    const connection = this.connection
    if (!connection) return
    const state = connection.getState()
    const previousView = this.snapshot.view
    let handoff: string | null = null
    let autoPick: string | null = null
    let accountNotice: string | null = null
    if (state.view && state.view !== previousView) {
      recordWordHistory(this.seenWords.observe(state.view))
      handoff = drawerHandoffNotice(previousView, state.view)
      autoPick = autoPickNotice(previousView, state.view)
      accountNotice = accountLinkNotice(previousView, state.view)
    }
    if (
      state.status === 'open' &&
      this.snapshot.status !== 'open' &&
      this.canvasStore.hasUnsentOps()
    ) {
      this.canvasStore.flush()
    }
    this.update({
      status: state.status,
      view: state.view,
      memberId: state.memberId,
      savedSeat: state.savedSeat,
    })
    if (handoff) this.pushToast(handoff, 'info')
    if (autoPick) this.pushToast(autoPick, 'info')
    if (accountNotice) this.pushToast(accountNotice, 'info')
    this.syncAccountLink()
  }

  private syncAccountLink(): void {
    const view = this.snapshot.view
    if (this.snapshot.status !== 'open' || !view?.me) return
    const token = this.accountTokens.read()
    const deviceAccount = token === null ? null : accountIdFromToken(token)
    const seatAccount = view.me.accountId
    if (seatAccount === deviceAccount) {
      this.accountMismatchBeingSyncedOrRefused = null
      return
    }
    const mismatch = `${seatAccount ?? ''}|${token ?? ''}`
    if (this.accountMismatchBeingSyncedOrRefused === mismatch) return
    this.accountMismatchBeingSyncedOrRefused = mismatch
    const retryOnNextSyncUnlessRefused = (error: unknown) => {
      if (isDefinitiveRefusal(error)) return
      if (this.accountMismatchBeingSyncedOrRefused === mismatch) {
        this.accountMismatchBeingSyncedOrRefused = null
      }
    }
    this.linkAccount(deviceAccount === null ? null : token).catch(
      retryOnNextSyncUnlessRefused,
    )
  }

  private activeTeamCanvasId(): string | null {
    return teamCanvasId(this.connection?.getState().view ?? null)
  }

  private linkAccount(token: string | null): Promise<void> {
    const current = this.accountLink
    if (current && current.token === token) return current.promise
    const promise = this.run(
      { type: 'account.link', accountToken: token },
      false,
    )
    const request: AccountLinkRequest = { token, promise }
    this.accountLink = request
    const settle = () => {
      if (this.accountLink === request) this.accountLink = null
    }
    promise.then(settle, settle)
    return promise
  }

  private handleEvent(event: RoomConnectionEvent): void {
    switch (event.type) {
      case 'canvas.snapshot':
        this.canvasStore.applySnapshot(
          event.payload.canvasId,
          event.payload.document,
        )
        return
      case 'canvas.history.reset':
        this.canvasStore.resetHistoryAtNextSnapshot(event.payload.canvasId)
        return
      case 'canvas.ops':
        this.canvasStore.applyRemoteOps(
          event.payload.canvasId,
          event.payload.ops,
        )
        return
      case 'canvas.preview':
        this.canvasStore.setPreview(event.payload)
        return
      case 'guess.feedback':
        this.update({
          lastFeedback: {
            id: this.nextFeedbackId++,
            text: event.payload.text,
            verdict: event.payload.verdict,
            canvasId: this.activeTeamCanvasId(),
          },
        })
        return
      case 'error': {
        const message = unattributedErrorToast(event.error)
        if (message !== null) this.pushToast(message, 'error')
        return
      }
      case 'notice':
        if (event.notice === 'seat-expired') {
          this.pushToast(
            'Your saved seat is no longer in this room. Join again to play.',
            'info',
          )
        }
        return
      case 'session.issued':
        return
    }
  }

  private pushToast(message: string, tone: RoomToast['tone']): void {
    const last = this.snapshot.toasts.at(-1)
    if (last?.message === message) return
    const toast: RoomToast = { id: this.nextToastId++, message, tone }
    this.update({
      toasts: [...this.snapshot.toasts, toast].slice(-MAX_TOASTS),
    })
  }

  private dismissToast(id: number): void {
    if (!this.snapshot.toasts.some((toast) => toast.id === id)) return
    this.update({
      toasts: this.snapshot.toasts.filter((toast) => toast.id !== id),
    })
  }

  private update(patch: Partial<RoomClientSnapshot>): void {
    const next = { ...this.snapshot, ...patch }
    const changed = (Object.keys(patch) as (keyof RoomClientSnapshot)[]).some(
      (key) => next[key] !== this.snapshot[key],
    )
    if (!changed) return
    this.snapshot = next
    for (const listener of [...this.listeners]) listener()
  }

  private run(
    command: RoomCommand,
    toast = true,
    sendOptions: SendOptions = {},
  ): Promise<void> {
    const connection = this.connection
    const promise = connection
      ? connection.send(command, sendOptions).then(() => undefined)
      : Promise.reject(
          new RoomCommandError('CLOSED', 'Still connecting to the room.'),
        )
    promise.catch((error: unknown) => {
      if (!toast) return
      if (isRoomCommandError(error) && error.code === 'CLOSED') return
      this.pushToast(
        error instanceof Error ? error.message : 'Something went wrong.',
        'error',
      )
    })
    return promise
  }

  private createActions(): RoomActions {
    return {
      join: (params) => {
        rememberDisplayName(params.displayName)
        const connection = this.connection
        const promise = connection
          ? connection.join(params)
          : Promise.reject(
              new RoomCommandError('CLOSED', 'Still connecting to the room.'),
            )
        promise.catch(() => {})
        return promise
      },
      resumeSavedSeat: () => this.connection?.resumeSavedSeat(),
      leave: async () => {
        await this.connection?.leave()
      },
      setTeam: (team, memberId) =>
        this.run({
          type: 'lobby.team',
          team,
          ...(memberId ? { memberId } : {}),
        }),
      shuffle: () => this.run({ type: 'lobby.shuffle' }),
      setReady: (ready) => this.run({ type: 'lobby.ready', ready }),
      updateSettings: (patch) => this.run({ type: 'lobby.settings', patch }),
      addBot: (team) => this.run({ type: 'lobby.bot.add', team }),
      removeMember: (memberId) =>
        this.run({ type: 'lobby.member.remove', memberId }),
      makeHost: (memberId) => this.run({ type: 'lobby.host', memberId }),
      setTeamName: (team, name) =>
        this.run({ type: 'lobby.team-name', team, name }),
      start: () => this.run({ type: 'match.start' }),
      selectWord: (optionId) => this.run({ type: 'draft.select', optionId }),
      highlightWord: (optionId) =>
        this.run({ type: 'draft.highlight', optionId }),
      replaceWord: (optionId, reason) => {
        const promise = this.run({ type: 'draft.replace', optionId, reason })
        if (reason === 'seen-before' && isRecordableWordId(optionId)) {
          promise.then(
            () => recordWordHistory({ avoid: [optionId] }),
            () => {},
          )
        }
        return promise
      },
      guess: (text) => {
        const typedForCanvasId = this.activeTeamCanvasId()
        const promise = this.guessPacer.submit(
          text,
          () => this.activeTeamCanvasId() === typedForCanvasId,
        )
        promise.catch(() => {})
        return promise
      },
      voteHint: (approve) =>
        this.run({ type: 'hint.vote', hint: 'word-length', approve }),
      skipFrenzyWord: (canvasId) => this.run({ type: 'frenzy.skip', canvasId }),
      voteSurrender: (approve) => this.run({ type: 'surrender.vote', approve }),
      continueRound: () => this.run({ type: 'round.continue' }),
      devSkipPhase: (outcome) =>
        this.run({ type: 'dev.skip-phase', ...(outcome ? { outcome } : {}) }),
      rematch: (mode) => this.run({ type: 'rematch.vote', mode }),
      linkAccount: (accountToken) => this.linkAccount(accountToken),
      sendDrawing: (canvasId, ops) =>
        this.canvasStore.queueLocalOps(canvasId, ops),
      reclaim: () => this.connection?.reclaim(),
      dismissToast: (id) => this.dismissToast(id),
    }
  }
}

export function accountLinkNotice(
  previous: RoomView | null,
  next: RoomView,
): string | null {
  const before = previous?.me
  const after = next.me
  if (!before || !after || before.memberId !== after.memberId) return null
  if (before.accountId === after.accountId) return null
  const username = after.accountId
  if (username === null) {
    return 'Signed out: this seat no longer saves stats.'
  }
  if (next.phase === 'lobby') {
    return `Signed in as @${username}: your matches here will be saved.`
  }
  const credit = after.matchCredit ?? null
  if (credit === null || credit.savedTo === username) {
    return `Saved to @${username}: this match is in your stats.`
  }
  const nextOnly = `Signed in as @${username}: your next matches here will be saved.`
  return credit.savedTo === null
    ? nextOnly
    : `${nextOnly} This one stays saved to @${credit.savedTo}.`
}

export function drawableCanvasId(view: RoomView | null): string | null {
  if (!view) return null
  if (view.phase === 'drawing' && view.round?.mine?.canDraw) {
    return view.round.mine.canvasId
  }
  if (view.phase === 'showdown' && view.showdown?.mine?.canDraw) {
    return view.showdown.mine.canvasId
  }
  return null
}

export function canDrawOn(view: RoomView | null, canvasId: string): boolean {
  const frenzy = view?.phase === 'drawing' ? view.round?.mine?.frenzy : null
  if (frenzy) {
    return (
      view?.round?.mine?.canDraw === true &&
      frenzy.boards.some((board) => board.canvasId === canvasId)
    )
  }
  return drawableCanvasId(view) === canvasId
}

export function frenzyScopeId(round: { readonly number: number }): string {
  return `frenzy-round-${round.number}`
}

export function teamCanvasId(view: RoomView | null): string | null {
  if (view?.phase === 'drawing' && view.round?.mode === 'frenzy') {
    return frenzyScopeId(view.round)
  }
  if (view?.phase === 'drawing') return view.round?.mine?.canvasId ?? null
  if (view?.phase === 'showdown') return view.showdown?.mine?.canvasId ?? null
  return null
}

export function feedbackForCanvas(
  feedback: GuessFeedback | null,
  canvasId: string | null,
): GuessFeedback | null {
  return feedback !== null && feedback.canvasId === canvasId ? feedback : null
}

function isDefinitiveRefusal(error: unknown): boolean {
  return (
    isRoomCommandError(error) && !error.retryable && error.code !== 'CLOSED'
  )
}

function settleQuietlyWhenCanvasMovedOn(error: unknown): void {
  if (isRoomCommandError(error) && error.code === 'STALE') return
  throw error
}

export function unattributedErrorToast(error: RoomCommandError): string | null {
  if (error.code === 'BAD_COMMAND' && error.commandId === null) return null
  return error.message
}
