import { WORD_MEMORY_LIMITS, type PlayerWordMemory } from '@drawing-games/game-core';

export interface DeviceWordHistory {
	readonly avoid?: readonly string[];
	readonly soft?: readonly string[];
}

export function startingWordMemory(account: PlayerWordMemory | null, device: DeviceWordHistory = {}): PlayerWordMemory {
	return {
		avoid: newestFirstToStored([...(device.avoid ?? []), ...(account?.avoid ?? [])], WORD_MEMORY_LIMITS.avoid),
		soft: newestFirstToStored([...(device.soft ?? []), ...(account?.soft ?? [])], WORD_MEMORY_LIMITS.soft),
	};
}

function newestFirstToStored(ids: readonly string[], limit: number): string[] {
	return [...new Set(ids)].slice(0, limit).reverse();
}
