import { isStrokeAction } from '@drawing-games/drawing-model';
import type { CommandEnvelopeV1 } from '@drawing-games/protocol';

import type { MemberCommand } from './command-map';
import { COMMAND_LOG_RECORDS_PER_MEMBER } from './constants';
import { sha256Hex } from './secrets';

export interface CommandRecord {
	readonly commandId: string;
	readonly memberId: string;
	readonly signature: string;
	readonly clientSeq: number;
	readonly roomSeq: number;
}

interface StoredAck {
	readonly clientSeq: number;
	readonly roomSeq: number;
}

export function commandSignature(envelope: CommandEnvelopeV1): Promise<string> {
	return sha256Hex(JSON.stringify(whatARetryMustRepeat(envelope)));
}

function whatARetryMustRepeat(envelope: CommandEnvelopeV1): object {
	const payload = { clientSeq: envelope.clientSeq, command: envelope.command };
	return envelope.command.type === 'room.join' ? { ...payload, joiningSessionId: envelope.sessionId } : payload;
}

export function isExactResend(logged: CommandRecord, memberId: string, signature: string): boolean {
	return logged.memberId === memberId && logged.signature === signature;
}

export function needsStoredDedupe(command: MemberCommand): boolean {
	return command.type !== 'drawing.batch' || !command.operations.every(isStrokeAction);
}

export class CommandLog {
	private readonly recordCountByMember = new Map<string, number>();
	private readonly rememberedByMember = new Map<string, Map<string, CommandRecord>>();

	constructor(
		private readonly sql: SqlStorage,
		private readonly recordsKeptPerMember: number = COMMAND_LOG_RECORDS_PER_MEMBER,
	) {}

	find(commandId: string): CommandRecord | null {
		for (const remembered of this.rememberedByMember.values()) {
			const record = remembered.get(commandId);
			if (record !== undefined) return record;
		}
		const row = this.sql
			.exec<{ member_id: string; signature: string; ack: string }>(
				`SELECT member_id, signature, ack FROM commands WHERE command_id = ?`,
				commandId,
			)
			.toArray()[0];
		if (row === undefined) return null;
		const ack = JSON.parse(row.ack) as StoredAck;
		return { commandId, memberId: row.member_id, signature: row.signature, clientSeq: ack.clientSeq, roomSeq: ack.roomSeq };
	}

	insert(record: CommandRecord, nowMs: number): void {
		const ack: StoredAck = { clientSeq: record.clientSeq, roomSeq: record.roomSeq };
		this.sql.exec(
			`INSERT INTO commands (command_id, member_id, signature, ack, created_at) VALUES (?, ?, ?, ?, ?)`,
			record.commandId,
			record.memberId,
			record.signature,
			JSON.stringify(ack),
			nowMs,
		);
		const countBeforeInsert = this.recordCountByMember.get(record.memberId);
		const count = countBeforeInsert === undefined ? this.countRecordsOf(record.memberId) : countBeforeInsert + 1;
		const excess = count - this.recordsKeptPerMember;
		if (excess > 0) this.deleteOldestRecordsOf(record.memberId, excess);
		this.recordCountByMember.set(record.memberId, Math.min(count, this.recordsKeptPerMember));
	}

	remember(record: CommandRecord): void {
		const remembered = this.rememberedByMember.get(record.memberId) ?? new Map<string, CommandRecord>();
		remembered.set(record.commandId, record);
		for (const oldest of remembered.keys()) {
			if (remembered.size <= this.recordsKeptPerMember) break;
			remembered.delete(oldest);
		}
		this.rememberedByMember.set(record.memberId, remembered);
	}

	forgetMembers(memberIds: readonly string[]): void {
		for (const memberId of memberIds) {
			this.sql.exec(`DELETE FROM commands WHERE member_id = ?`, memberId);
			this.recordCountByMember.delete(memberId);
			this.rememberedByMember.delete(memberId);
		}
	}

	forgetEveryoneExcept(memberIds: readonly string[]): void {
		if (memberIds.length === 0) {
			this.sql.exec(`DELETE FROM commands`);
		} else {
			const placeholders = memberIds.map(() => '?').join(', ');
			this.sql.exec(`DELETE FROM commands WHERE member_id NOT IN (${placeholders})`, ...memberIds);
		}
		this.reset();
	}

	reset(): void {
		this.recordCountByMember.clear();
		this.rememberedByMember.clear();
	}

	private countRecordsOf(memberId: string): number {
		return this.sql.exec<{ total: number }>(`SELECT COUNT(*) AS total FROM commands WHERE member_id = ?`, memberId).one().total;
	}

	private deleteOldestRecordsOf(memberId: string, count: number): void {
		this.sql.exec(
			`DELETE FROM commands WHERE rowid IN (SELECT rowid FROM commands WHERE member_id = ? ORDER BY rowid ASC LIMIT ?)`,
			memberId,
			count,
		);
	}
}
