import { KeyedRateLimiter, TokenBucket, type TokenBucketPolicy } from '../rate-limit';
import { COMMAND_RATE_LIMITS } from './constants';

export type CommandLane = keyof typeof COMMAND_RATE_LIMITS;

type LanePolicies = Readonly<Record<CommandLane, TokenBucketPolicy>>;

const MAX_RATE_LIMITED_MEMBERS = 256;

export class CommandLimiter {
	private readonly members: Readonly<Record<CommandLane, KeyedRateLimiter>>;
	private readonly sockets = new WeakMap<WebSocket, Record<CommandLane, TokenBucket>>();

	constructor(private readonly policies: LanePolicies = COMMAND_RATE_LIMITS) {
		this.members = {
			control: new KeyedRateLimiter(policies.control, MAX_RATE_LIMITED_MEMBERS),
			drawing: new KeyedRateLimiter(policies.drawing, MAX_RATE_LIMITED_MEMBERS),
		};
	}

	takeOrRetryAfterMs(ws: WebSocket, memberId: string | null, lane: CommandLane, nowMs: number): number {
		if (memberId !== null) return this.members[lane].takeOrRetryAfterMs(memberId, nowMs);
		let buckets = this.sockets.get(ws);
		if (buckets === undefined) {
			buckets = { control: new TokenBucket(this.policies.control, nowMs), drawing: new TokenBucket(this.policies.drawing, nowMs) };
			this.sockets.set(ws, buckets);
		}
		return buckets[lane].takeOrRetryAfterMs(nowMs);
	}

	forgetMember(memberId: string): void {
		this.members.control.forget(memberId);
		this.members.drawing.forget(memberId);
	}
}

export function commandLane(raw: unknown): CommandLane {
	if (typeof raw !== 'object' || raw === null || !('command' in raw)) return 'control';
	const command: unknown = raw.command;
	return typeof command === 'object' && command !== null && 'type' in command && command.type === 'drawing.batch' ? 'drawing' : 'control';
}
