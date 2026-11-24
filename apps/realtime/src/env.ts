import type { AccountActor } from './accounts/account-actor';
import type { GameRoom } from './room/game-room';

export interface Env {
	GAME_ROOM: DurableObjectNamespace<GameRoom>;
	ACCOUNTS: DurableObjectNamespace<AccountActor>;
	DEV_TOOLS?: string;
}

export function devToolsEnabled(env: Pick<Env, 'DEV_TOOLS'>): boolean {
	return env.DEV_TOOLS === 'true';
}
