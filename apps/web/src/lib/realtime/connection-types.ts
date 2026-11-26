import type { RoomView, TeamId } from '@drawing-games/game-core'
import type {
  CanvasHistoryResetPayload,
  CanvasOpsPayload,
  CanvasPreviewPayload,
  CanvasSnapshotPayload,
  ClientCommand,
  GuessFeedbackPayload,
} from '@drawing-games/protocol'

import type { Seat } from '../identity'
import type { RoomCommandError } from './command-error'

export type RoomConnectionStatus =
  | 'connecting'
  | 'needs-join'
  | 'joining'
  | 'open'
  | 'reconnecting'
  | 'replaced'
  | 'not-found'
  | 'removed'
  | 'unauthorized'
  | 'closed'

export type HandshakeCommandType = 'room.join' | 'room.resume'
export type RoomCommand = Exclude<
  ClientCommand,
  { readonly type: HandshakeCommandType }
>
export type AckStatus = 'applied' | 'duplicate'

export interface JoinParams {
  readonly displayName: string
  readonly team?: TeamId
}

export interface SavedSeatSummary {
  readonly memberId: string
  readonly displayName: string
}

export interface RoomConnectionState {
  readonly status: RoomConnectionStatus
  readonly view: RoomView | null
  readonly memberId: string | null
  readonly savedSeat: SavedSeatSummary | null
}

export type RoomConnectionEvent =
  | { readonly type: 'session.issued'; readonly memberId: string }
  | {
      readonly type: 'canvas.snapshot'
      readonly payload: CanvasSnapshotPayload
    }
  | {
      readonly type: 'canvas.history.reset'
      readonly payload: CanvasHistoryResetPayload
    }
  | { readonly type: 'canvas.ops'; readonly payload: CanvasOpsPayload }
  | { readonly type: 'canvas.preview'; readonly payload: CanvasPreviewPayload }
  | { readonly type: 'guess.feedback'; readonly payload: GuessFeedbackPayload }
  | { readonly type: 'error'; readonly error: RoomCommandError }
  | { readonly type: 'notice'; readonly notice: RoomConnectionNotice }

export type RoomConnectionNotice = 'seat-expired' | 'replaced' | 'removed'

export interface WebSocketLike {
  readonly readyState: number
  readonly bufferedAmount: number
  onopen: ((event: unknown) => void) | null
  onmessage: ((event: { readonly data: unknown }) => void) | null
  onclose:
    ((event: { readonly code: number; readonly reason: string }) => void) | null
  onerror: ((event: unknown) => void) | null
  send(data: string): void
  close(code?: number, reason?: string): void
}

export interface SeatStore {
  loadTabSeat(roomCode: string): Seat | null
  loadLatestSeat(roomCode: string): Seat | null
  saveSeat(roomCode: string, seat: Omit<Seat, 'savedAtMs'>): void
  claimSeatForTab(roomCode: string, memberId: string): void
  updateSeatDisplayName(
    roomCode: string,
    memberId: string,
    displayName: string,
  ): void
  forgetSeat(roomCode: string, memberId?: string): void
}

export interface ClientSeqStore {
  load(): number
  store(value: number): void
}

export interface TimerApi {
  setTimeout(callback: () => void, ms: number): unknown
  clearTimeout(handle: unknown): void
}

export interface RoomConnectionOptions {
  readonly roomCode: string
  readonly getAccountToken?: () => string | null
  readonly getWordHistory?: () => {
    readonly avoid: readonly string[]
    readonly soft: readonly string[]
  }
  readonly createSocket?: (url: string) => WebSocketLike
  readonly socketUrl?: (roomCode: string, sessionId: string) => string
  readonly seats?: SeatStore
  readonly sessionId?: string
  readonly clientSeqStore?: ClientSeqStore
  readonly timers?: TimerApi
  readonly now?: () => number
  readonly random?: () => number
  readonly lifecycle?: ((wake: (info?: WakeInfo) => void) => () => void) | null
  readonly commandTimeoutMs?: number
}

export interface WakeInfo {
  readonly hiddenForMs?: number
}

export interface SendOptions {
  readonly timeoutMs?: number | null
  readonly isCurrent?: () => boolean
  readonly resendWhenRateLimited?: boolean
}
