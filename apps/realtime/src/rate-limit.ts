export interface TokenBucketPolicy {
	readonly capacity: number;
	readonly refillPerSecond: number;
}

export class TokenBucket {
	private tokens: number;
	private updatedAtMs: number;

	constructor(
		private readonly policy: TokenBucketPolicy,
		nowMs: number,
	) {
		this.tokens = policy.capacity;
		this.updatedAtMs = nowMs;
	}

	takeOrRetryAfterMs(nowMs: number): number {
		const retryAfterMs = this.retryAfterMsWithoutTaking(nowMs);
		if (retryAfterMs === 0) this.tokens -= 1;
		return retryAfterMs;
	}

	retryAfterMsWithoutTaking(nowMs: number): number {
		this.refill(nowMs);
		if (this.tokens >= 1) return 0;
		return Math.max(1, Math.ceil(((1 - this.tokens) * 1000) / this.policy.refillPerSecond));
	}

	isFullAgain(nowMs: number): boolean {
		this.refill(nowMs);
		return this.tokens >= this.policy.capacity;
	}

	private refill(nowMs: number): void {
		const elapsedMs = nowMs - this.updatedAtMs;
		if (elapsedMs > 0) this.tokens = Math.min(this.policy.capacity, this.tokens + (elapsedMs * this.policy.refillPerSecond) / 1000);
		this.updatedAtMs = nowMs;
	}
}

const LEAST_RECENTLY_USED_KEYS_CHECKED_FOR_A_REFILLED_BUCKET = 64;

export class KeyedRateLimiter {
	private readonly buckets = new Map<string, TokenBucket>();
	private sharedBucketForKeysThatCannotBeTracked: TokenBucket | null = null;

	constructor(
		private readonly policy: TokenBucketPolicy,
		private readonly maxKeys = 10_000,
	) {}

	takeOrRetryAfterMs(key: string, nowMs: number): number {
		const tracked = this.buckets.get(key);
		if (tracked !== undefined) {
			this.buckets.delete(key);
			this.buckets.set(key, tracked);
			return tracked.takeOrRetryAfterMs(nowMs);
		}
		if (this.buckets.size >= this.maxKeys) {
			const forgettable = this.leastRecentlyUsedKeyWhoseBucketIsFullAgain(nowMs);
			if (forgettable === null) return this.sharedBucket(nowMs).takeOrRetryAfterMs(nowMs);
			this.buckets.delete(forgettable);
		}
		const bucket = new TokenBucket(this.policy, nowMs);
		this.buckets.set(key, bucket);
		return bucket.takeOrRetryAfterMs(nowMs);
	}

	retryAfterMsWithoutTaking(key: string, nowMs: number): number {
		const tracked = this.buckets.get(key);
		if (tracked !== undefined) return tracked.retryAfterMsWithoutTaking(nowMs);
		const hasRoomForKey = this.buckets.size < this.maxKeys || this.leastRecentlyUsedKeyWhoseBucketIsFullAgain(nowMs) !== null;
		return hasRoomForKey ? 0 : this.sharedBucket(nowMs).retryAfterMsWithoutTaking(nowMs);
	}

	forget(key: string): void {
		this.buckets.delete(key);
	}

	get size(): number {
		return this.buckets.size;
	}

	private leastRecentlyUsedKeyWhoseBucketIsFullAgain(nowMs: number): string | null {
		let checked = 0;
		for (const [key, bucket] of this.buckets) {
			if (bucket.isFullAgain(nowMs)) return key;
			checked += 1;
			if (checked >= LEAST_RECENTLY_USED_KEYS_CHECKED_FOR_A_REFILLED_BUCKET) break;
		}
		return null;
	}

	private sharedBucket(nowMs: number): TokenBucket {
		this.sharedBucketForKeysThatCannotBeTracked ??= new TokenBucket(this.policy, nowMs);
		return this.sharedBucketForKeysThatCannotBeTracked;
	}
}

export function retryAfterSeconds(retryAfterMs: number): string {
	return String(Math.max(1, Math.ceil(retryAfterMs / 1000)));
}
