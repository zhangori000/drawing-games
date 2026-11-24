import {
	applyRoomCommand,
	type RoomCommand,
	type RoomEffect,
	type RoomMember,
	type RoomState,
	type TeamId,
} from '@drawing-games/game-core';

export function findActiveHuman(state: RoomState, memberId: string): RoomMember | undefined {
	return state.members.find((member) => member.id === memberId && member.kind === 'human' && member.left !== true);
}

export function activeHumanIds(state: RoomState): string[] {
	return state.members.filter((member) => member.kind === 'human' && member.left !== true).map((member) => member.id);
}

export function activeMemberCount(state: RoomState): number {
	return state.members.filter((member) => member.left !== true).length;
}

export interface RoomInfoSeat {
	readonly name: string;
	readonly bot: boolean;
}

export type RoomInfoTeams = Readonly<Record<TeamId, readonly RoomInfoSeat[]>>;

export const EMPTY_ROOM_INFO_TEAMS: RoomInfoTeams = Object.freeze({ A: Object.freeze([]), B: Object.freeze([]) });

export function roomInfoTeams(state: RoomState): RoomInfoTeams {
	const active = state.members.filter((member) => member.left !== true).sort((a, b) => a.joinedAtMs - b.joinedAtMs);
	const seatsOf = (team: TeamId): RoomInfoSeat[] =>
		active.filter((member) => member.team === team).map((member) => ({ name: member.displayName, bot: member.kind === 'bot' }));
	return { A: seatsOf('A'), B: seatsOf('B') };
}

export function removedHumanIds(prev: RoomState, next: RoomState): string[] {
	if (prev.members === next.members) return [];
	return prev.members
		.filter((member) => member.kind === 'human' && member.left !== true && findActiveHuman(next, member.id) === undefined)
		.map((member) => member.id);
}

export function applyServerCommands(
	state: RoomState,
	commands: readonly RoomCommand[],
	nowMs: number,
): { readonly state: RoomState; readonly effects: readonly RoomEffect[] } {
	let current = state;
	const effects: RoomEffect[] = [];
	for (const command of commands) {
		const result = applyRoomCommand(current, command, nowMs);
		current = result.state;
		effects.push(...result.effects);
	}
	return { state: current, effects };
}
