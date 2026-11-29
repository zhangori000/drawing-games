import type { AccountActor } from './accounts/account-actor';
import type { PackLibrary } from './community/pack-library';
import type { IdeaBoard } from './ideas/idea-board';
import type { GameRoom } from './room/game-room';
import type { UsageMeter } from './usage/usage-meter';

export interface Env {
	GAME_ROOM: DurableObjectNamespace<GameRoom>;
	ACCOUNTS: DurableObjectNamespace<AccountActor>;
	USAGE: DurableObjectNamespace<UsageMeter>;
	PACK_LIBRARY: DurableObjectNamespace<PackLibrary>;
	IDEA_BOARD: DurableObjectNamespace<IdeaBoard>;
	DEV_TOOLS?: string;
	ADMIN_KEY?: string;
}

export function devToolsEnabled(env: Pick<Env, 'DEV_TOOLS'>): boolean {
	return env.DEV_TOOLS === 'true';
}
