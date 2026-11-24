export interface ServerClockOptions {
  readonly alpha?: number
  readonly outlierMs?: number
  readonly outliersBeforeReset?: number
}

export class ServerClock {
  private offsetMs = 0
  private samples = 0
  private consecutiveOutliers = 0
  private readonly alpha: number
  private readonly outlierMs: number
  private readonly outliersBeforeReset: number

  constructor(options: ServerClockOptions = {}) {
    this.alpha = options.alpha ?? 0.2
    this.outlierMs = options.outlierMs ?? 1_000
    this.outliersBeforeReset = options.outliersBeforeReset ?? 3
  }

  observe(serverTimeMs: number, receivedAtMs: number): void {
    if (!Number.isFinite(serverTimeMs) || !Number.isFinite(receivedAtMs)) {
      return
    }
    const sample = serverTimeMs - receivedAtMs

    if (this.samples === 0) {
      this.offsetMs = sample
      this.samples = 1
      return
    }

    if (Math.abs(sample - this.offsetMs) > this.outlierMs) {
      this.consecutiveOutliers += 1
      if (this.consecutiveOutliers >= this.outliersBeforeReset) {
        this.offsetMs = sample
        this.samples = 1
        this.consecutiveOutliers = 0
      }
      return
    }

    this.consecutiveOutliers = 0
    const weight = Math.max(this.alpha, 1 / (this.samples + 1))
    this.offsetMs += (sample - this.offsetMs) * weight
    this.samples += 1
  }

  get hasSamples(): boolean {
    return this.samples > 0
  }

  get offset(): number {
    return this.offsetMs
  }

  now(localNowMs: number = Date.now()): number {
    return Math.round(localNowMs + this.offsetMs)
  }
}
