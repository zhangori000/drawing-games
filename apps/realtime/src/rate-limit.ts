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

	take(nowMs: number): number {
		this.refill(nowMs);
		if (this.tokens >= 1) {
			this.tokens -= 1;
			return 0;
		}
		return Math.max(1, Math.ceil(((1 - this.tokens) * 1000) / this.policy.refillPerSecond));
	}

	private refill(nowMs: number): void {
		const elapsedMs = nowMs - this.updatedAtMs;
		if (elapsedMs > 0) this.tokens = Math.min(this.policy.capacity, this.tokens + (elapsedMs * this.policy.refillPerSecond) / 1000);
		this.updatedAtMs = nowMs;
	}
}

export class KeyedRateLimiter {
	private readonly buckets = new Map<string, TokenBucket>();

	constructor(
		private readonly policy: TokenBucketPolicy,
		private readonly maxKeys = 10_000,
	) {}

	take(key: string, nowMs: number): number {
		let bucket = this.buckets.get(key);
		if (bucket === undefined) {
			if (this.buckets.size >= this.maxKeys) this.evictOldest();
			bucket = new TokenBucket(this.policy, nowMs);
		} else {
			this.buckets.delete(key);
		}
		this.buckets.set(key, bucket);
		return bucket.take(nowMs);
	}

	forget(key: string): void {
		this.buckets.delete(key);
	}

	clear(): void {
		this.buckets.clear();
	}

	get size(): number {
		return this.buckets.size;
	}

	private evictOldest(): void {
		const oldest = this.buckets.keys().next();
		if (oldest.done !== true) this.buckets.delete(oldest.value);
	}
}

export function retryAfterSeconds(retryAfterMs: number): string {
	return String(Math.max(1, Math.ceil(retryAfterMs / 1000)));
}
