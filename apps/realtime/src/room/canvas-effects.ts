import type { RoomEffect, RoomState } from '@drawing-games/game-core';

import type { CanvasStore } from './canvas-store';
import type { CanvasBatch, CanvasChanges } from './outbox';

export interface AppliedCanvasEffects {
	readonly changes: CanvasChanges;
	readonly startedMatch: boolean;
}

export function applyCanvasEffects(
	canvases: CanvasStore,
	prev: RoomState,
	next: RoomState,
	effects: readonly RoomEffect[],
): AppliedCanvasEffects {
	const startedMatch = next.match !== null && next.match.number !== prev.match?.number;
	if (startedMatch) canvases.deleteAll();

	const resetIds = new Set<string>();
	const previewDirtyCanvasIds = new Set<string>();
	const batches: CanvasBatch[] = [];
	const resyncAuthorByCanvasId = new Map<string, string>();
	for (const effect of effects) {
		if (effect.type === 'canvas.reset') {
			canvases.reset(effect.canvasId, effect.team);
			resetIds.add(effect.canvasId);
			previewDirtyCanvasIds.delete(effect.canvasId);
		} else if (effect.type === 'canvas.ops') {
			const result = canvases.applyOps(effect.canvasId, effect.team, effect.ops);
			const authorId = effect.origin === 'member' ? effect.actorId : null;
			if (result.applied.length > 0 || result.authorCorrections.length > 0 || result.cancelled.length > 0) {
				batches.push({
					canvasId: effect.canvasId,
					team: effect.team,
					ops: result.applied,
					authorCorrections: result.authorCorrections,
					cancelled: result.cancelled,
					authorId,
				});
			}
			if (result.documentChanged) previewDirtyCanvasIds.add(effect.canvasId);
			if ((result.overLimit || result.authorNeedsSnapshot) && authorId !== null) resyncAuthorByCanvasId.set(effect.canvasId, authorId);
		}
	}
	return { changes: { resetIds, batches, previewDirtyCanvasIds, resyncAuthorByCanvasId }, startedMatch };
}
