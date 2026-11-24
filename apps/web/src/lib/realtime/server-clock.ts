export interface ServerClockOptions {
  readonly alpha?: number
  readonly outlierMs?: number
  readonly outliersBeforeReset?: number
}

export class ServerClock {
  private offsetMs = 0
  private samples = 0
  private clockJumpCandidateMs: number | null = null
  private outliersAgreeingOnJump = 0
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

    if (this.isFarFrom(this.offsetMs, sample)) {
      this.countTowardsClockJump(sample)
      if (this.outliersAgreeingOnJump >= this.outliersBeforeReset) {
        this.offsetMs = sample
        this.samples = 1
        this.forgetClockJumpCandidate()
      }
      return
    }

    this.forgetClockJumpCandidate()
    const weight = Math.max(this.alpha, 1 / (this.samples + 1))
    this.offsetMs += (sample - this.offsetMs) * weight
    this.samples += 1
  }

  private isFarFrom(referenceMs: number, sample: number): boolean {
    return Math.abs(sample - referenceMs) > this.outlierMs
  }

  private countTowardsClockJump(outlier: number): void {
    const candidate = this.clockJumpCandidateMs
    if (candidate === null || this.isFarFrom(candidate, outlier)) {
      this.clockJumpCandidateMs = outlier
      this.outliersAgreeingOnJump = 1
      return
    }
    this.outliersAgreeingOnJump += 1
  }

  private forgetClockJumpCandidate(): void {
    this.clockJumpCandidateMs = null
    this.outliersAgreeingOnJump = 0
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
