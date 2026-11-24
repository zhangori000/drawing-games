import type { ProtocolErrorCode } from '@drawing-games/protocol'

export type RoomCommandErrorCode =
  ProtocolErrorCode | 'TIMEOUT' | 'CLOSED' | 'TOO_LARGE' | 'STALE'

export class RoomCommandError extends Error {
  readonly code: RoomCommandErrorCode
  readonly retryable: boolean
  readonly commandId: string | null

  constructor(
    code: RoomCommandErrorCode,
    message: string,
    options: { retryable?: boolean; commandId?: string | null } = {},
  ) {
    super(message)
    this.name = 'RoomCommandError'
    this.code = code
    this.retryable = options.retryable ?? false
    this.commandId = options.commandId ?? null
  }
}

export function isRoomCommandError(error: unknown): error is RoomCommandError {
  return error instanceof RoomCommandError
}
