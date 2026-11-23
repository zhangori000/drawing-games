import type { AccountActor } from './accounts/account-actor';
import type { GameRoom } from './room/game-room';

/** Worker bindings. Keep in sync with wrangler.jsonc. */
export interface Env {
	GAME_ROOM: DurableObjectNamespace<GameRoom>;
	ACCOUNTS: DurableObjectNamespace<AccountActor>;
	/**
	 * "true" turns on development-only commands such as the host's
	 * `dev.skip-phase`. Only the local `pnpm dev` script sets it
	 * (`wrangler dev --var DEV_TOOLS:true`); deployed Workers leave it unset.
	 */
	DEV_TOOLS?: string;
}

/** Whether development-only commands are accepted (see `Env.DEV_TOOLS`). */
export function devToolsEnabled(env: Pick<Env, 'DEV_TOOLS'>): boolean {
	return env.DEV_TOOLS === 'true';
}
