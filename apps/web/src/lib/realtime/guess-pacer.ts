import { isRoomCommandError, RoomCommandError } from './command-error'
import type { TimerApi } from './connection-types'
import { browserTimers } from './browser-adapters'

export const GUESS_RATE_LIMIT_MESSAGE = 'Slow down a little.'
export const GUESS_SPACING_MS = 450
export const GUESS_RATE_LIMIT_RETRIES = 2

export type GuessStillWanted = () => boolean

export interface GuessPacerOptions {
  readonly send: (
    text: string,
    isStillWanted: GuessStillWanted,
  ) => Promise<void>
  readonly timers?: TimerApi
  readonly now?: () => number
  readonly spacingMs?: number
}

interface QueuedGuess {
  readonly text: string
  readonly isStillWanted: GuessStillWanted
  readonly resolve: () => void
  readonly reject: (error: unknown) => void
  retries: number
}

export class GuessPacer {
  private readonly queue: QueuedGuess[] = []
  private readonly sendGuess: GuessPacerOptions['send']
  private readonly timers: TimerApi
  private readonly now: () => number
  private readonly spacingMs: number
  private inFlight = false
  private timer: unknown = null
  private lastAnsweredAtMs = Number.NEGATIVE_INFINITY

  constructor(options: GuessPacerOptions) {
    this.sendGuess = options.send
    this.timers = options.timers ?? browserTimers
    this.now = options.now ?? Date.now
    this.spacingMs = options.spacingMs ?? GUESS_SPACING_MS
  }

  get waiting(): number {
    return this.queue.length
  }

  submit(
    text: string,
    isStillWanted: GuessStillWanted = alwaysWanted,
  ): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      this.queue.push({ text, isStillWanted, resolve, reject, retries: 0 })
      this.pump()
    })
  }

  cancel(
    error: unknown = new RoomCommandError('CLOSED', 'Left the room.'),
  ): void {
    if (this.timer !== null) {
      this.timers.clearTimeout(this.timer)
      this.timer = null
    }
    for (const guess of this.queue.splice(0)) guess.reject(error)
  }

  private pump(): void {
    if (this.inFlight || this.timer !== null) return
    this.settleUnsentGuessesNoLongerWanted()
    const next = this.queue[0]
    if (!next) return
    const waitMs = this.lastAnsweredAtMs + this.spacingMs - this.now()
    if (waitMs > 0) {
      this.timer = this.timers.setTimeout(() => {
        this.timer = null
        this.pump()
      }, waitMs)
      return
    }
    this.queue.shift()
    this.inFlight = true
    let send: Promise<void>
    try {
      send = this.sendGuess(next.text, next.isStillWanted)
    } catch (error) {
      send = Promise.reject(error)
    }
    send.then(
      () => {
        this.answered()
        next.resolve()
        this.pump()
      },
      (error: unknown) => {
        this.answered()
        if (
          isGuessRateLimited(error) &&
          next.retries < GUESS_RATE_LIMIT_RETRIES
        ) {
          next.retries += 1
          this.queue.unshift(next)
        } else {
          next.reject(error)
        }
        this.pump()
      },
    )
  }

  private settleUnsentGuessesNoLongerWanted(): void {
    while (this.queue[0] && !this.queue[0].isStillWanted()) {
      this.queue.shift()?.resolve()
    }
  }

  private answered(): void {
    this.inFlight = false
    this.lastAnsweredAtMs = this.now()
  }
}

function alwaysWanted(): boolean {
  return true
}

export function isGuessRateLimited(error: unknown): boolean {
  return (
    isRoomCommandError(error) &&
    error.code === 'NOT_ALLOWED' &&
    (error.retryable || error.message === GUESS_RATE_LIMIT_MESSAGE)
  )
}
