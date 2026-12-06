import { PACK_LIBRARY_NAME } from '../community/pack-library';
import type { Env } from '../env';
import { IDEA_BOARD_NAME } from '../ideas/idea-board';
import { usageMeter } from '../usage/client';
import type { LoadSnapshot } from './load-gauge';
import type { GaugedObjectName } from './objects';

export interface GaugedObject {
	readonly name: GaugedObjectName;
	/** The object's loadSnapshot() RPC, which must not count toward its own gauge. */
	readonly loadSnapshot: (env: Env) => Promise<LoadSnapshot>;
}

/** The objects /admin/load reports, in the order it lists them (ADR 0017). */
export const GAUGED_OBJECTS: readonly GaugedObject[] = [
	{ name: 'library', loadSnapshot: (env) => env.PACK_LIBRARY.getByName(PACK_LIBRARY_NAME).loadSnapshot() },
	{ name: 'idea-board', loadSnapshot: (env) => env.IDEA_BOARD.getByName(IDEA_BOARD_NAME).loadSnapshot() },
	{ name: 'usage-meter', loadSnapshot: (env) => usageMeter(env).loadSnapshot() },
];
