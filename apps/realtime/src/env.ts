import type { AccountActor } from './accounts/account-actor';
import type { GameRoom } from './room/game-room';
import type { UsageMeter } from './usage/usage-meter';

export interface Env {
	GAME_ROOM: DurableObjectNamespace<GameRoom>;
	ACCOUNTS: DurableObjectNamespace<AccountActor>;
	USAGE: DurableObjectNamespace<UsageMeter>;
	DEV_TOOLS?: string;
}

export function devToolsEnabled(env: Pick<Env, 'DEV_TOOLS'>): boolean {
	return env.DEV_TOOLS === 'true';
}
