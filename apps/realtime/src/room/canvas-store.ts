import {
	MAX_STROKE_IDS_EVER_ACCEPTED_PER_CANVAS,
	createDrawingState,
	drawingReducer,
	droppedUnfinishedStroke,
	forgetHistory,
	isStrokeId,
	knowsStroke,
	refusesNewStrokeBecauseIdsRanOut,
	retiredStrokeIds,
	type AppendStrokeAction,
	type DeleteStrokeAction,
	type DrawingAction,
	type DrawingDocument,
	type DrawingState,
	type EndStrokeAction,
	type StrokeId,
} from '@drawing-games/drawing-model';
import type { TeamId } from '@drawing-games/game-core';
import { MAX_DRAWING_OPERATIONS_PER_BATCH, drawingDocumentSchema } from '@drawing-games/protocol';

import { CANVAS_LIMITS } from './constants';

export interface LiveCanvas {
	readonly canvasId: string;
	readonly team: TeamId;
	drawing: DrawingState;
}

export interface CanvasLimits {
	readonly maxStrokes: number;
	readonly maxPoints: number;
}

export interface CanvasOpsResult {
	readonly applied: readonly DrawingAction[];
	readonly authorCorrections: readonly DrawingAction[];
	readonly cancelled: readonly DrawingAction[];
	readonly overLimit: boolean;
	readonly authorNeedsSnapshot: boolean;
	readonly documentChanged: boolean;
}

const EMPTY_DOCUMENT: DrawingDocument = { strokesById: {}, strokeOrder: [] };
const REFUSED_STROKE_IDS_KEPT_PER_CANVAS = MAX_DRAWING_OPERATIONS_PER_BATCH;

export class CanvasStore {
	private readonly live = new Map<string, LiveCanvas>();
	private readonly dirtyDocuments = new Set<string>();
	private readonly dirtyRetiredStrokeIds = new Set<string>();
	private readonly refusedStrokeIds = new Map<string, Set<StrokeId>>();
	private clearPending = false;

	constructor(
		private readonly sql: SqlStorage,
		private readonly limits: CanvasLimits = CANVAS_LIMITS,
	) {}

	get(canvasId: string): LiveCanvas | null {
		const cached = this.live.get(canvasId);
		if (cached !== undefined) return cached;
		if (this.clearPending) return null;
		const loaded = this.load(canvasId);
		if (loaded !== null) this.live.set(canvasId, loaded);
		return loaded;
	}

	reset(canvasId: string, team: TeamId): void {
		this.live.set(canvasId, { canvasId, team, drawing: createDrawingState() });
		this.refusedStrokeIds.delete(canvasId);
		this.dirtyDocuments.add(canvasId);
		this.dirtyRetiredStrokeIds.add(canvasId);
	}

	applyOps(canvasId: string, team: TeamId, ops: readonly DrawingAction[]): CanvasOpsResult {
		const canvas = this.get(canvasId) ?? this.create(canvasId, team);
		const before = canvas.drawing.document;
		const applied: DrawingAction[] = [];
		const authorCorrections: DrawingAction[] = [];
		const cancelledIds = new Set<StrokeId>();
		let overLimit = false;
		let authorNeedsSnapshot = false;
		let documentDirty = false;
		let retiredDirty = false;
		for (const op of ops) {
			const next = drawingReducer(canvas.drawing, op);
			if (next === canvas.drawing) {
				if (op.type === 'stroke.begin' && refusesNewStrokeBecauseIdsRanOut(canvas.drawing, op.strokeId)) {
					overLimit = true;
					this.rememberRefused(canvasId, op.strokeId);
					authorCorrections.push(deleteStroke(op.strokeId));
				} else if (op.type === 'drawing.undo' || op.type === 'drawing.redo') {
					authorNeedsSnapshot = true;
				} else if (namesStrokeTheCanvasNeverHeardOf(canvas.drawing, op, this.refusedStrokeIds.get(canvasId))) {
					cancelledIds.add(op.strokeId);
					if (op.type === 'stroke.end') authorNeedsSnapshot = true;
				}
				if (overLimit || authorNeedsSnapshot) canvas.drawing = forgetHistory(canvas.drawing);
				continue;
			}
			if (this.grewPastLimit(canvas.drawing, next)) {
				overLimit = true;
				if (op.type === 'stroke.begin') {
					this.rememberRefused(canvasId, op.strokeId);
					authorCorrections.push(deleteStroke(op.strokeId));
				}
				if (op.type === 'stroke.append') {
					const abandonHalfDrawnStroke = deleteStroke(op.strokeId);
					canvas.drawing = drawingReducer(canvas.drawing, abandonHalfDrawnStroke);
					applied.push(abandonHalfDrawnStroke);
					authorCorrections.push(abandonHalfDrawnStroke);
					retiredDirty = true;
				}
				canvas.drawing = forgetHistory(canvas.drawing);
				continue;
			}
			if (next.document !== canvas.drawing.document) documentDirty = true;
			if (retiresStrokeIds(canvas.drawing, next)) retiredDirty = true;
			canvas.drawing = next;
			applied.push(op);
		}
		if (overLimit || authorNeedsSnapshot) canvas.drawing = forgetHistory(canvas.drawing);
		const documentChanged = canvas.drawing.document !== before;
		if (documentDirty) this.dirtyDocuments.add(canvasId);
		if (retiredDirty) this.dirtyRetiredStrokeIds.add(canvasId);
		return { applied, authorCorrections, cancelled: [...cancelledIds].map(deleteStroke), overLimit, authorNeedsSnapshot, documentChanged };
	}

	deleteAll(): void {
		this.live.clear();
		this.dirtyDocuments.clear();
		this.dirtyRetiredStrokeIds.clear();
		this.refusedStrokeIds.clear();
		this.clearPending = true;
	}

	flush(nowMs: number): void {
		if (this.clearPending) {
			this.sql.exec(`DELETE FROM canvases`);
			this.sql.exec(`DELETE FROM canvas_retired_strokes`);
			this.clearPending = false;
		}
		for (const canvasId of this.dirtyDocuments) {
			const canvas = this.live.get(canvasId);
			if (canvas === undefined) continue;
			this.sql.exec(
				`INSERT INTO canvases (canvas_id, team, document, updated_at) VALUES (?, ?, ?, ?)
				 ON CONFLICT (canvas_id) DO UPDATE SET team = excluded.team, document = excluded.document, updated_at = excluded.updated_at`,
				canvasId,
				canvas.team,
				JSON.stringify(canvas.drawing.document),
				nowMs,
			);
		}
		for (const canvasId of this.dirtyRetiredStrokeIds) {
			const canvas = this.live.get(canvasId);
			if (canvas === undefined) continue;
			const retired = retiredStrokeIds(canvas.drawing);
			if (retired.length === 0) {
				this.sql.exec(`DELETE FROM canvas_retired_strokes WHERE canvas_id = ?`, canvasId);
				continue;
			}
			this.sql.exec(
				`INSERT INTO canvas_retired_strokes (canvas_id, team, stroke_ids) VALUES (?, ?, ?)
				 ON CONFLICT (canvas_id) DO UPDATE SET team = excluded.team, stroke_ids = excluded.stroke_ids`,
				canvasId,
				canvas.team,
				JSON.stringify(retired),
			);
		}
		this.dirtyDocuments.clear();
		this.dirtyRetiredStrokeIds.clear();
	}

	dropCache(): void {
		this.live.clear();
		this.dirtyDocuments.clear();
		this.dirtyRetiredStrokeIds.clear();
		this.refusedStrokeIds.clear();
		this.clearPending = false;
	}

	private create(canvasId: string, team: TeamId): LiveCanvas {
		this.reset(canvasId, team);
		return this.live.get(canvasId) as LiveCanvas;
	}

	private load(canvasId: string): LiveCanvas | null {
		const stored = this.sql
			.exec<{ team: string; document: string }>(`SELECT team, document FROM canvases WHERE canvas_id = ?`, canvasId)
			.toArray()[0];
		const retired = this.sql
			.exec<{ team: string; stroke_ids: string }>(`SELECT team, stroke_ids FROM canvas_retired_strokes WHERE canvas_id = ?`, canvasId)
			.toArray()[0];
		const team = stored?.team ?? retired?.team;
		if (team !== 'A' && team !== 'B') return null;
		const document = stored === undefined ? EMPTY_DOCUMENT : parseDocument(stored.document);
		if (document === null) {
			console.error('room: stored canvas is invalid', { canvasId });
			return null;
		}
		return {
			canvasId,
			team,
			drawing: createDrawingState({
				document,
				retiredStrokeIds: retired === undefined ? [] : parseRetiredStrokeIds(retired.stroke_ids),
			}),
		};
	}

	private rememberRefused(canvasId: string, strokeId: StrokeId): void {
		const refused = this.refusedStrokeIds.get(canvasId) ?? new Set<StrokeId>();
		this.refusedStrokeIds.set(canvasId, refused);
		refused.add(strokeId);
		for (const oldest of refused) {
			if (refused.size <= REFUSED_STROKE_IDS_KEPT_PER_CANVAS) break;
			refused.delete(oldest);
		}
	}

	private grewPastLimit(current: DrawingState, next: DrawingState): boolean {
		const strokes = strokeCount(next);
		if (strokes > this.limits.maxStrokes && strokes > strokeCount(current)) return true;
		const points = pointCount(next);
		return points > this.limits.maxPoints && points > pointCount(current);
	}
}

function retiresStrokeIds(current: DrawingState, next: DrawingState): boolean {
	if (droppedUnfinishedStroke(current, next)) return true;
	if (next.document === current.document) return false;
	const after = next.document.strokesById;
	return current.document.strokeOrder.some((strokeId) => !Object.hasOwn(after, strokeId));
}

function namesStrokeTheCanvasNeverHeardOf(
	drawing: DrawingState,
	op: DrawingAction,
	refused: ReadonlySet<StrokeId> | undefined,
): op is AppendStrokeAction | EndStrokeAction | DeleteStrokeAction {
	if (op.type !== 'stroke.append' && op.type !== 'stroke.end' && op.type !== 'stroke.delete') return false;
	return !knowsStroke(drawing, op.strokeId) && refused?.has(op.strokeId) !== true;
}

function parseDocument(stored: string): DrawingDocument | null {
	const document = drawingDocumentSchema.safeParse(JSON.parse(stored));
	return document.success ? document.data : null;
}

function parseRetiredStrokeIds(stored: string): StrokeId[] {
	const parsed: unknown = JSON.parse(stored);
	if (!Array.isArray(parsed)) return [];
	return parsed.filter(isStrokeId).slice(0, MAX_STROKE_IDS_EVER_ACCEPTED_PER_CANVAS);
}

function deleteStroke(strokeId: string): DrawingAction {
	return { type: 'stroke.delete', strokeId };
}

export function strokeCount(drawing: DrawingState): number {
	return drawing.document.strokeOrder.length + drawing.inProgressOrder.length;
}

export function pointCount(drawing: DrawingState): number {
	let total = 0;
	for (const id of drawing.document.strokeOrder) total += drawing.document.strokesById[id]?.points.length ?? 0;
	for (const id of drawing.inProgressOrder) total += drawing.inProgressById[id]?.points.length ?? 0;
	return total;
}
