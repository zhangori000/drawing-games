import { MAX_DISPLAY_NAME_LENGTH } from '@drawing-games/game-core'
import {
  PROTOCOL_VERSION,
  clientCommandSchema,
  messageTooLargeDetailsSchema,
  parseServerEventEnvelopeV1,
  rateLimitDetailsSchema,
  recentWordIdsSchema,
  type ClientCommand,
  type CommandEnvelopeV1,
  type ErrorServerEvent,
  type JoinCommand,
  type ResumeCommand,
  type ServerEventEnvelopeV1,
} from '@drawing-games/protocol'

import * as identity from '../identity'
import { randomId } from '../random-id'
import { isRecordableWordId } from '../word-history'
import { reconnectDelayMs } from './backoff'
import {
  browserLifecycle,
  browserSeats,
  browserTimers,
  createBrowserSocket,
  defaultSocketUrl,
} from './browser-adapters'
import { RoomCommandError, isRoomCommandError } from './command-error'
import type {
  AckStatus,
  ClientSeqStore,
  JoinParams,
  RoomCommand,
  RoomConnectionEvent,
  RoomConnectionOptions,
  RoomConnectionState,
  RoomConnectionStatus,
  SeatStore,
  SendOptions,
  TimerApi,
  WakeInfo,
  WebSocketLike,
} from './connection-types'
import { decodeDomainEvent } from './domain-events'
import { MAX_CLIENT_MESSAGE_BYTES, utf8ByteLength } from './message-size'
import { isRoomView } from './room-view'
import { ServerClock } from './server-clock'

export type * from './connection-types'

const SOCKET_OPEN = 1
const CLOSE_NORMAL = 1000
const CLOSE_TOO_LARGE = 1009
const CLOSE_REPLACED = 4001
const CLOSE_REMOVED = 4003
const CLOSE_NOT_FOUND = 4404
export const DEFAULT_COMMAND_TIMEOUT_MS = 8_000
export const SOCKET_SUSPECT_AFTER_HIDDEN_MS = 30_000
export const SOCKET_CONGESTED_ABOVE_QUEUED_BYTES = 256 * 1024
export const WAIT_FOR_FIRST_VIEW_AFTER_BIND_MS = 2_000
const RATE_LIMIT_WAIT_WHEN_ROOM_NAMES_NONE_MS = 250

const OPAQUE_TOKEN_PATTERN = /^[A-Za-z0-9_.-]{16,256}$/

interface PendingCommand {
  readonly commandId: string
  readonly clientSeq: number
  readonly command: RoomCommand
  readonly resolve: (status: AckStatus) => void
  readonly reject: (error: RoomCommandError) => void
  timer: unknown
  lastSentSocket: WebSocketLike | null
  sentBytes: number
  readonly isCurrent: (() => boolean) | null
  readonly resendWhenRateLimited: boolean
}

interface PendingJoin {
  readonly params: JoinParams
  readonly resolve: () => void
  readonly reject: (error: RoomCommandError) => void
  readonly promise: Promise<void>
  timer: unknown
}

interface Handshake {
  readonly kind: 'join' | 'resume'
  readonly commandId: string
  timer: unknown
}

export class RoomConnection {
  readonly roomCode: string
  private readonly options: RoomConnectionOptions
  private readonly seats: SeatStore
  private readonly timers: TimerApi
  private readonly now: () => number
  private readonly random: () => number
  private readonly commandTimeoutMs: number
  private readonly sessionId: string
  private readonly seqStore: ClientSeqStore
  private readonly clock = new ServerClock()

  private state: RoomConnectionState
  private readonly stateListeners = new Set<() => void>()
  private readonly eventListeners = new Set<
    (event: RoomConnectionEvent) => void
  >()

  private socket: WebSocketLike | null = null
  private bound = false
  private started = false
  private everConnected = false
  private offeredJoin = false
  private attempt = 0
  private reconnectTimer: unknown = null
  private seat: identity.Seat | null
  private pendingJoin: PendingJoin | null = null
  private handshake: Handshake | null = null
  private readonly pending = new Map<string, PendingCommand>()
  private clientSeq: number
  private lastRoomSeq = 0
  private awaitingFirstViewAfterBind = false
  private canvasSyncPending = false
  private socketWithIdentifiedOversizedCommand: WebSocketLike | null = null
  private viewWaitTimer: unknown = null
  private resendingRateLimitedInOrder = false
  private rateLimitWaitTimer: unknown = null
  private stopLifecycle: () => void = () => {}

  constructor(options: RoomConnectionOptions) {
    this.options = options
    this.roomCode = options.roomCode
    this.seats = options.seats ?? browserSeats
    this.timers = options.timers ?? browserTimers
    this.now = options.now ?? Date.now
    this.random = options.random ?? Math.random
    this.commandTimeoutMs =
      options.commandTimeoutMs ?? DEFAULT_COMMAND_TIMEOUT_MS
    this.sessionId = options.sessionId ?? identity.getTabSessionId()
    this.seqStore = options.clientSeqStore ?? {
      load: identity.loadClientSeq,
      store: identity.storeClientSeq,
    }
    this.clientSeq = this.seqStore.load()

    this.seat = this.seats.loadTabSeat(this.roomCode)
    const latest = this.seat ? null : this.seats.loadLatestSeat(this.roomCode)
    this.state = {
      status: 'connecting',
      view: null,
      memberId: this.seat?.memberId ?? null,
      savedSeat: latest
        ? { memberId: latest.memberId, displayName: latest.displayName }
        : null,
    }
  }

  getState = (): RoomConnectionState => this.state

  subscribe = (listener: () => void): (() => void) => {
    this.stateListeners.add(listener)
    return () => this.stateListeners.delete(listener)
  }

  onEvent(listener: (event: RoomConnectionEvent) => void): () => void {
    this.eventListeners.add(listener)
    return () => this.eventListeners.delete(listener)
  }

  serverNow = (): number => this.clock.now(this.now())

  get status(): RoomConnectionStatus {
    return this.state.status
  }

  canSendDrawing(): boolean {
    return (
      this.isBoundAndOpen() &&
      !this.isCongested() &&
      !this.resendingRateLimitedInOrder
    )
  }

  isCongested(): boolean {
    return (
      (this.socket?.bufferedAmount ?? 0) > SOCKET_CONGESTED_ABOVE_QUEUED_BYTES
    )
  }

  connect(): void {
    if (this.started || this.state.status === 'closed') return
    this.started = true
    const lifecycle =
      this.options.lifecycle === undefined
        ? browserLifecycle
        : this.options.lifecycle
    if (lifecycle) this.stopLifecycle = lifecycle((info) => this.wake(info))
    this.openSocket()
  }

  dispose(): void {
    if (this.isDisposed()) return
    this.stopLifecycle()
    this.clearReconnectTimer()
    this.dropSocket(CLOSE_NORMAL)
    this.failEverything('CLOSED', 'The room connection was closed.')
    this.setState({ status: 'closed' })
  }

  wake(info: WakeInfo = {}): void {
    if (this.reconnectTimer !== null) {
      this.clearReconnectTimer()
      this.openSocket()
      return
    }
    const stale = (info.hiddenForMs ?? 0) >= SOCKET_SUSPECT_AFTER_HIDDEN_MS
    if (stale && this.socket && !this.isTerminal()) {
      this.attempt = 0
      this.openSocket()
    }
  }

  reclaim(): void {
    if (this.state.status !== 'replaced') return
    this.attempt = 0
    this.openSocket()
  }

  resync(): void {
    if (this.isTerminal() || this.state.status === 'replaced') return
    if (this.reconnectTimer !== null) {
      this.wake()
      return
    }
    if (!this.bound || this.canvasSyncPending) return
    if (
      this.socketWithIdentifiedOversizedCommand !== null &&
      this.socketWithIdentifiedOversizedCommand === this.socket
    ) {
      return
    }
    this.canvasSyncPending = true
    const socket = this.socket
    this.send({ type: 'canvas.sync' }).then(
      () => {
        this.canvasSyncPending = false
      },
      (error: unknown) => {
        this.canvasSyncPending = false
        if (this.socket !== socket || !this.bound) return
        if (isRoomCommandError(error) && !syncFallsBack(error)) return
        this.attempt = 0
        this.openSocket()
      },
    )
  }

  join(params: JoinParams): Promise<void> {
    if (this.bound) {
      return Promise.reject(
        new RoomCommandError('BAD_COMMAND', 'You are already in this room.'),
      )
    }
    if (this.pendingJoin) return this.pendingJoin.promise
    if (this.isTerminal()) {
      return Promise.reject(
        new RoomCommandError('CLOSED', 'This room is not available.'),
      )
    }

    const command = this.buildJoinCommand(params)
    const parsed = clientCommandSchema.safeParse(command)
    if (!parsed.success) {
      return Promise.reject(
        new RoomCommandError(
          'BAD_COMMAND',
          `Pick a name with 1–${MAX_DISPLAY_NAME_LENGTH} letters.`,
        ),
      )
    }

    let resolve: () => void = () => {}
    let reject: (error: RoomCommandError) => void = () => {}
    const promise = new Promise<void>((resolvePromise, rejectPromise) => {
      resolve = resolvePromise
      reject = rejectPromise
    })
    const pendingJoin: PendingJoin = {
      params,
      resolve,
      reject,
      promise,
      timer: null,
    }
    pendingJoin.timer = this.timers.setTimeout(() => {
      if (this.pendingJoin !== pendingJoin) return
      this.pendingJoin = null
      if (this.handshake?.kind === 'join') this.clearHandshake()
      reject(
        new RoomCommandError(
          'TIMEOUT',
          'Joining took too long. Check your connection and try again.',
          { retryable: true },
        ),
      )
      if (!this.bound) this.setState({ status: this.unboundStatus() })
    }, this.commandTimeoutMs)
    this.pendingJoin = pendingJoin
    if (this.handshake?.kind !== 'resume') this.seat = null
    this.setState({ status: 'joining', savedSeat: null })

    if (this.canHandshakeNow()) {
      this.sendHandshake('join')
    } else if (this.reconnectTimer !== null) {
      this.wake()
    } else if (!this.socket) {
      this.openSocket()
    }
    return promise
  }

  resumeSavedSeat(): void {
    const saved = this.seats.loadLatestSeat(this.roomCode)
    if (!saved || this.bound) return
    this.seats.claimSeatForTab(this.roomCode, saved.memberId)
    this.seat = saved
    this.offeredJoin = false
    this.setState({
      savedSeat: null,
      memberId: saved.memberId,
      status: 'joining',
    })
    if (this.canHandshakeNow()) {
      this.sendHandshake('resume')
    } else if (this.reconnectTimer !== null) {
      this.wake()
    } else if (!this.socket && !this.isTerminal()) {
      this.openSocket()
    }
  }

  async leave(): Promise<void> {
    if (this.bound) await this.tellRoomWeAreLeaving()
    if (this.isDisposed()) return
    if (this.seat) this.seats.forgetSeat(this.roomCode, this.seat.memberId)
    this.seat = null
    this.failPending('CLOSED', 'You left the room.')
    this.dropSocket(CLOSE_NORMAL)
    this.offeredJoin = true
    this.setState({ memberId: null, status: 'needs-join' })
    if (!this.isTerminal()) this.openSocket()
  }

  send(command: RoomCommand, options: SendOptions = {}): Promise<AckStatus> {
    if (this.isTerminal()) {
      return Promise.reject(
        new RoomCommandError('CLOSED', 'This room connection has ended.'),
      )
    }
    if (
      command.type !== 'drawing.batch' &&
      !clientCommandSchema.safeParse(command).success
    ) {
      return Promise.reject(
        new RoomCommandError('BAD_COMMAND', 'That action is not valid.'),
      )
    }

    const commandId = randomId()
    const clientSeq = this.nextClientSeq()
    return new Promise<AckStatus>((resolve, reject) => {
      const entry: PendingCommand = {
        commandId,
        clientSeq,
        command,
        resolve,
        reject,
        timer: null,
        lastSentSocket: null,
        sentBytes: 0,
        isCurrent: options.isCurrent ?? null,
        resendWhenRateLimited: options.resendWhenRateLimited ?? false,
      }
      const timeoutMs =
        options.timeoutMs === undefined
          ? this.commandTimeoutMs
          : options.timeoutMs
      if (timeoutMs !== null) {
        entry.timer = this.timers.setTimeout(() => {
          if (!this.pending.delete(commandId)) return
          reject(
            new RoomCommandError(
              'TIMEOUT',
              'The room did not answer in time. Try again.',
              { retryable: true, commandId },
            ),
          )
          this.resendOldestRateLimitedCommand()
        }, timeoutMs)
      }
      this.pending.set(commandId, entry)
      if (
        this.isBoundAndOpen() &&
        !this.waitsForView(entry) &&
        !this.waitsBehindRateLimitedCommand(entry)
      ) {
        this.writeCommand(entry)
      }
    })
  }

  private async tellRoomWeAreLeaving(): Promise<'told' | 'unreachable'> {
    try {
      await this.send({ type: 'room.leave' })
      return 'told'
    } catch {
      return 'unreachable'
    }
  }

  private isDisposed(): boolean {
    return this.state.status === 'closed'
  }

  private isTerminal(): boolean {
    const { status } = this.state
    return status === 'closed' || status === 'not-found' || status === 'removed'
  }

  private isBoundAndOpen(): boolean {
    return this.bound && this.socket?.readyState === SOCKET_OPEN
  }

  private canHandshakeNow(): boolean {
    return (
      !this.bound &&
      this.handshake === null &&
      this.socket?.readyState === SOCKET_OPEN
    )
  }

  private unboundStatus(): RoomConnectionStatus {
    if (this.pendingJoin) return 'joining'
    if (!this.seat && this.offeredJoin) return 'needs-join'
    return this.everConnected ? 'reconnecting' : 'connecting'
  }

  private openSocket(): void {
    if (this.isTerminal()) return
    this.dropSocket(CLOSE_NORMAL)
    this.setState({ status: this.unboundStatus() })

    const url = (this.options.socketUrl ?? defaultSocketUrl)(
      this.roomCode,
      this.sessionId,
    )
    let socket: WebSocketLike
    try {
      socket = (this.options.createSocket ?? createBrowserSocket)(url)
    } catch {
      this.scheduleReconnect()
      return
    }
    this.socket = socket
    socket.onopen = () => {
      if (this.socket !== socket) return
      this.everConnected = true
      this.beginHandshake()
    }
    socket.onmessage = (event) => {
      if (this.socket !== socket) return
      this.handleMessage(event.data)
    }
    socket.onclose = (event) => {
      if (this.socket !== socket) return
      this.handleClose(socket, event.code)
    }
    socket.onerror = () => {}
  }

  private dropSocket(code: number): void {
    const socket = this.socket
    if (!socket) return
    this.socket = null
    this.unbind()
    socket.onopen = null
    socket.onmessage = null
    socket.onclose = null
    socket.onerror = null
    closeUnlessAlreadyClosing(socket, code)
  }

  private unbind(): void {
    this.bound = false
    this.awaitingFirstViewAfterBind = false
    this.clearViewWait()
    this.clearHandshake()
    this.stopResendingRateLimitedInOrder()
  }

  private beginHandshake(): void {
    this.bound = false
    if (this.seat) {
      this.sendHandshake('resume')
    } else if (this.pendingJoin) {
      this.sendHandshake('join')
    } else {
      this.offeredJoin = true
      this.setState({ status: 'needs-join' })
    }
  }

  private sendHandshake(kind: 'join' | 'resume'): void {
    const socket = this.socket
    if (!socket || socket.readyState !== SOCKET_OPEN) return

    let command: JoinCommand | ResumeCommand
    if (kind === 'resume') {
      if (!this.seat) return
      const accountToken = this.validAccountToken()
      command = {
        type: 'room.resume',
        resumeToken: this.seat.resumeToken,
        ...(accountToken ? { accountToken } : {}),
      }
    } else {
      if (!this.pendingJoin) return
      command = this.buildJoinCommand(this.pendingJoin.params)
    }

    const commandId = randomId()
    const data = this.encodeEnvelope(commandId, this.nextClientSeq(), command)
    const handshake: Handshake = { kind, commandId, timer: null }
    handshake.timer = this.timers.setTimeout(() => {
      if (this.handshake !== handshake) return
      this.handshake = null
      this.dropSocket(CLOSE_NORMAL)
      this.scheduleReconnect()
    }, this.commandTimeoutMs)
    this.handshake = handshake
    if (kind === 'join') this.setState({ status: 'joining' })

    sendUnlessSocketIsClosing(socket, data)
  }

  private buildJoinCommand(params: JoinParams): JoinCommand {
    const accountToken = this.validAccountToken()
    const history = this.options.getWordHistory?.()
    const recentWordIds = joinWordIds(history?.soft)
    const recentAvoidIds = joinWordIds(history?.avoid)
    const command: JoinCommand = {
      type: 'room.join',
      displayName: identity.normalizeDisplayName(params.displayName),
      ...(accountToken ? { accountToken } : {}),
      ...(recentWordIds.length > 0 ? { recentWordIds } : {}),
      ...(recentAvoidIds.length > 0 ? { recentAvoidIds } : {}),
      ...(params.team ? { team: params.team } : {}),
    }
    return command
  }

  private validAccountToken(): string | null {
    const token = this.options.getAccountToken?.() ?? null
    return token && OPAQUE_TOKEN_PATTERN.test(token) ? token : null
  }

  private completeHandshake(): void {
    const handshake = this.handshake
    this.clearHandshake()
    this.bound = true
    this.attempt = 0
    this.offeredJoin = false

    if (handshake?.kind === 'join' || this.pendingJoin) {
      const join = this.pendingJoin
      this.pendingJoin = null
      if (join) {
        this.timers.clearTimeout(join.timer)
        join.resolve()
      }
    }

    this.awaitingFirstViewAfterBind = true
    this.clearViewWait()
    this.viewWaitTimer = this.timers.setTimeout(() => {
      this.viewWaitTimer = null
      this.releaseAfterView()
    }, WAIT_FOR_FIRST_VIEW_AFTER_BIND_MS)

    const socket = this.socket
    this.setState({ status: 'open', savedSeat: null })
    for (const entry of [...this.pending.values()]) {
      if (!this.isBoundAndOpen() || this.socket !== socket) break
      if (entry.lastSentSocket === socket || this.waitsForView(entry)) continue
      this.writeCommand(entry)
    }
  }

  private waitsForView(entry: PendingCommand): boolean {
    return this.awaitingFirstViewAfterBind && entry.isCurrent !== null
  }

  private releaseAfterView(): void {
    if (!this.awaitingFirstViewAfterBind) return
    this.awaitingFirstViewAfterBind = false
    this.clearViewWait()
    const socket = this.socket
    for (const entry of [...this.pending.values()]) {
      if (!this.isBoundAndOpen() || this.socket !== socket) break
      if (entry.isCurrent === null || entry.lastSentSocket === socket) continue
      if (this.waitsBehindRateLimitedCommand(entry)) continue
      this.writeCommand(entry)
    }
    this.resendOldestRateLimitedCommand()
  }

  private waitsBehindRateLimitedCommand(entry: PendingCommand): boolean {
    return this.resendingRateLimitedInOrder && entry.resendWhenRateLimited
  }

  private holdForResendAfter(entry: PendingCommand, waitMs: number): void {
    entry.lastSentSocket = null
    entry.sentBytes = 0
    this.resendingRateLimitedInOrder = true
    if (this.rateLimitWaitTimer !== null) return
    this.rateLimitWaitTimer = this.timers.setTimeout(() => {
      this.rateLimitWaitTimer = null
      this.resendOldestRateLimitedCommand()
    }, waitMs)
  }

  private resendOldestRateLimitedCommand(): void {
    if (!this.resendingRateLimitedInOrder) return
    if (this.rateLimitWaitTimer !== null || !this.isBoundAndOpen()) return
    const socket = this.socket
    for (const entry of [...this.pending.values()]) {
      if (!entry.resendWhenRateLimited) continue
      if (entry.lastSentSocket === socket || this.waitsForView(entry)) return
      this.writeCommand(entry)
      if (entry.lastSentSocket === socket) return
    }
    this.resendingRateLimitedInOrder = false
  }

  private stopResendingRateLimitedInOrder(): void {
    this.resendingRateLimitedInOrder = false
    if (this.rateLimitWaitTimer === null) return
    this.timers.clearTimeout(this.rateLimitWaitTimer)
    this.rateLimitWaitTimer = null
  }

  private clearViewWait(): void {
    if (this.viewWaitTimer === null) return
    this.timers.clearTimeout(this.viewWaitTimer)
    this.viewWaitTimer = null
  }

  private clearHandshake(): void {
    if (this.handshake) this.timers.clearTimeout(this.handshake.timer)
    this.handshake = null
  }

  private writeCommand(entry: PendingCommand): void {
    const socket = this.socket
    if (!socket) return
    if (entry.isCurrent && !entry.isCurrent()) {
      this.rejectPending(
        entry,
        new RoomCommandError('STALE', 'That no longer applies.', {
          commandId: entry.commandId,
        }),
      )
      return
    }
    const data = this.encodeEnvelope(
      entry.commandId,
      entry.clientSeq,
      entry.command,
    )
    const bytes = utf8ByteLength(data)
    if (bytes > MAX_CLIENT_MESSAGE_BYTES) {
      this.rejectTooLarge(entry)
      return
    }
    entry.lastSentSocket = socket
    entry.sentBytes = bytes
    sendUnlessSocketIsClosing(socket, data)
  }

  private encodeEnvelope(
    commandId: string,
    clientSeq: number,
    command: ClientCommand,
  ): string {
    const envelope: CommandEnvelopeV1 = {
      version: PROTOCOL_VERSION,
      commandId,
      sessionId: this.sessionId,
      roomCode: this.roomCode,
      clientSeq,
      lastRoomSeq: this.lastRoomSeq,
      command,
    }
    return JSON.stringify(envelope)
  }

  private rejectTooLarge(entry: PendingCommand): void {
    this.rejectPending(
      entry,
      new RoomCommandError(
        'TOO_LARGE',
        'That was too large to send to the room.',
        { commandId: entry.commandId },
      ),
    )
  }

  private rejectPending(entry: PendingCommand, error: RoomCommandError): void {
    this.pending.delete(entry.commandId)
    this.timers.clearTimeout(entry.timer)
    entry.reject(error)
  }

  private nextClientSeq(): number {
    this.clientSeq += 1
    this.seqStore.store(this.clientSeq)
    return this.clientSeq
  }

  private handleMessage(data: unknown): void {
    if (typeof data !== 'string') return
    let envelope: ServerEventEnvelopeV1
    try {
      envelope = parseServerEventEnvelopeV1(JSON.parse(data))
    } catch {
      return
    }
    if (envelope.roomCode !== this.roomCode) return

    this.lastRoomSeq = Math.max(this.lastRoomSeq, envelope.roomSeq)
    this.clock.observe(envelope.serverTimeMs, this.now())

    const event = envelope.event
    switch (event.type) {
      case 'command.ack':
        this.handleAck(event.commandId, event.status)
        return
      case 'protocol.error':
        this.handleProtocolError(event)
        return
      case 'room.snapshot':
        this.handleView(event.state)
        return
      case 'domain.event':
        this.handleDomainEvent(event.name, event.payload)
        return
    }
  }

  private handleAck(commandId: string, status: AckStatus): void {
    if (this.handshake?.commandId === commandId) {
      this.completeHandshake()
      return
    }
    const entry = this.pending.get(commandId)
    if (entry) {
      this.pending.delete(commandId)
      this.timers.clearTimeout(entry.timer)
      entry.resolve(status)
    }
    this.resendOldestRateLimitedCommand()
  }

  private handleProtocolError(event: ErrorServerEvent): void {
    const error = new RoomCommandError(event.code, event.message, {
      retryable: event.retryable,
      commandId: event.commandId ?? null,
    })

    if (event.code === 'ROOM_NOT_FOUND') {
      this.enterNotFound(error)
      return
    }

    const handshake = this.handshake
    if (handshake && event.commandId === handshake.commandId) {
      this.clearHandshake()
      if (handshake.kind === 'resume') {
        this.handleResumeRejected(event)
      } else {
        const join = this.pendingJoin
        this.pendingJoin = null
        if (join) {
          this.timers.clearTimeout(join.timer)
          join.reject(error)
        }
        this.offeredJoin = true
        this.setState({ status: 'needs-join' })
      }
      return
    }

    if (isMessageTooLarge(event)) {
      this.handleMessageTooLarge(event.commandId)
      return
    }

    const entry = event.commandId ? this.pending.get(event.commandId) : null
    if (entry && event.code === 'RATE_LIMITED' && entry.resendWhenRateLimited) {
      this.holdForResendAfter(entry, rateLimitWaitMs(event))
      return
    }
    if (entry) {
      this.pending.delete(entry.commandId)
      this.timers.clearTimeout(entry.timer)
      entry.reject(error)
      this.resendOldestRateLimitedCommand()
      return
    }

    this.emit({ type: 'error', error })
  }

  private handleMessageTooLarge(commandId: string | undefined): void {
    const entry = commandId === undefined ? null : this.pending.get(commandId)
    if (!entry || entry.lastSentSocket !== this.socket) return
    this.socketWithIdentifiedOversizedCommand = entry.lastSentSocket
    this.rejectTooLarge(entry)
  }

  private handleResumeRejected(event: ErrorServerEvent): void {
    if (event.code !== 'UNAUTHORIZED') {
      this.dropSocket(CLOSE_NORMAL)
      this.scheduleReconnect()
      return
    }
    if (this.seat) this.seats.forgetSeat(this.roomCode, this.seat.memberId)
    this.seat = null
    this.failPending('UNAUTHORIZED', 'Join the room to keep playing.')
    this.setState({ status: 'unauthorized', memberId: null })
    this.emit({ type: 'notice', notice: 'seat-expired' })
    if (this.pendingJoin) {
      this.sendHandshake('join')
    } else {
      this.offeredJoin = true
      this.setState({ status: 'needs-join' })
    }
  }

  private handleView(state: unknown): void {
    if (!isRoomView(state)) return
    const me = state.me
    if (me) {
      const member = state.members.find((entry) => entry.id === me.memberId)
      if (member && this.seat?.memberId === me.memberId) {
        this.seats.updateSeatDisplayName(
          this.roomCode,
          me.memberId,
          member.displayName,
        )
      }
    }
    this.setState({
      view: state,
      memberId: me?.memberId ?? this.state.memberId,
    })
    if (this.awaitingFirstViewAfterBind) this.releaseAfterView()
  }

  private handleDomainEvent(name: string, payload: unknown): void {
    const decoded = decodeDomainEvent(name, payload)
    if (!decoded) return
    if (decoded.type !== 'session.issued') {
      this.emit(decoded)
      return
    }

    const joinName = this.pendingJoin?.params.displayName
    const displayName = joinName
      ? identity.normalizeDisplayName(joinName)
      : (this.seat?.displayName ?? '')
    const seat = { ...decoded.payload, displayName }
    this.seats.saveSeat(this.roomCode, seat)
    this.seat = { ...seat, savedAtMs: this.now() }
    this.setState({ memberId: seat.memberId })
    this.emit({ type: 'session.issued', memberId: seat.memberId })
    if (!this.bound && this.handshake) this.completeHandshake()
  }

  private handleClose(socket: WebSocketLike, code: number): void {
    this.socket = null
    this.unbind()

    if (code === CLOSE_REMOVED) {
      this.enterRemoved()
      return
    }
    const oversizeNamed = this.socketWithIdentifiedOversizedCommand === socket
    this.socketWithIdentifiedOversizedCommand = null
    if (code === CLOSE_TOO_LARGE && !oversizeNamed) {
      this.dropOversizedCommand(socket)
    }
    if (code === CLOSE_REPLACED) {
      this.setState({ status: 'replaced' })
      this.emit({ type: 'notice', notice: 'replaced' })
      return
    }
    if (code === CLOSE_NOT_FOUND) {
      this.enterNotFound(
        new RoomCommandError('ROOM_NOT_FOUND', 'This room does not exist.'),
      )
      return
    }
    this.scheduleReconnect()
  }

  private dropOversizedCommand(socket: WebSocketLike): void {
    let largest: PendingCommand | null = null
    for (const entry of this.pending.values()) {
      if (entry.lastSentSocket !== socket) continue
      if (!largest || entry.sentBytes > largest.sentBytes) largest = entry
    }
    if (largest) this.rejectTooLarge(largest)
  }

  private enterRemoved(): void {
    this.clearReconnectTimer()
    if (this.seat) this.seats.forgetSeat(this.roomCode, this.seat.memberId)
    this.seat = null
    this.offeredJoin = false
    this.failEverything('CLOSED', 'You are no longer in this room.')
    this.setState({ status: 'removed', memberId: null, savedSeat: null })
    this.emit({ type: 'notice', notice: 'removed' })
  }

  private scheduleReconnect(): void {
    if (this.isTerminal() || this.reconnectTimer !== null) return
    const delay = reconnectDelayMs(this.attempt, this.random)
    this.attempt += 1
    this.setState({ status: this.unboundStatus() })
    this.reconnectTimer = this.timers.setTimeout(() => {
      this.reconnectTimer = null
      this.openSocket()
    }, delay)
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer === null) return
    this.timers.clearTimeout(this.reconnectTimer)
    this.reconnectTimer = null
  }

  private enterNotFound(error: RoomCommandError): void {
    this.clearReconnectTimer()
    this.dropSocket(CLOSE_NORMAL)
    this.failEverything(error.code, error.message)
    this.setState({ status: 'not-found' })
  }

  private failPending(code: RoomCommandError['code'], message: string): void {
    for (const entry of this.pending.values()) {
      this.timers.clearTimeout(entry.timer)
      entry.reject(
        new RoomCommandError(code, message, { commandId: entry.commandId }),
      )
    }
    this.pending.clear()
  }

  private failEverything(
    code: RoomCommandError['code'],
    message: string,
  ): void {
    this.failPending(code, message)
    const join = this.pendingJoin
    this.pendingJoin = null
    if (join) {
      this.timers.clearTimeout(join.timer)
      join.reject(new RoomCommandError(code, message))
    }
  }

  private setState(patch: Partial<RoomConnectionState>): void {
    const next = { ...this.state, ...patch }
    if (
      next.status === this.state.status &&
      next.view === this.state.view &&
      next.memberId === this.state.memberId &&
      next.savedSeat === this.state.savedSeat
    ) {
      return
    }
    this.state = next
    for (const listener of [...this.stateListeners]) listener()
  }

  private emit(event: RoomConnectionEvent): void {
    for (const listener of [...this.eventListeners]) listener(event)
  }
}

function sendUnlessSocketIsClosing(
  socket: WebSocketLike,
  data: string,
): 'written' | 'left-for-resend-after-reconnect' {
  try {
    socket.send(data)
    return 'written'
  } catch {
    return 'left-for-resend-after-reconnect'
  }
}

function closeUnlessAlreadyClosing(
  socket: WebSocketLike,
  code: number,
): 'closed' | 'was-already-closing' {
  try {
    socket.close(code)
    return 'closed'
  } catch {
    return 'was-already-closing'
  }
}

function isMessageTooLarge(event: ErrorServerEvent): boolean {
  return (
    event.code === 'BAD_COMMAND' &&
    messageTooLargeDetailsSchema.safeParse(event.details).success
  )
}

function rateLimitWaitMs(event: ErrorServerEvent): number {
  const details = rateLimitDetailsSchema.safeParse(event.details)
  return details.success
    ? details.data.retryAfterMs
    : RATE_LIMIT_WAIT_WHEN_ROOM_NAMES_NONE_MS
}

function syncFallsBack(error: RoomCommandError): boolean {
  return (
    error.code !== 'CLOSED' &&
    error.code !== 'UNAUTHORIZED' &&
    error.code !== 'ROOM_NOT_FOUND'
  )
}

function joinWordIds(ids: readonly string[] | undefined): string[] {
  const valid = (ids ?? []).filter(isRecordableWordId).slice(0, 300)
  return valid.length > 0 && recentWordIdsSchema.safeParse(valid).success
    ? valid
    : []
}
