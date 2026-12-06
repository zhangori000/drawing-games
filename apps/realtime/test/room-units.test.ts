import {
	MAX_STROKE_IDS_EVER_ACCEPTED_PER_CANVAS,
	createDrawingState,
	drawingReducer,
	retiredStrokeIds,
	type DrawingAction,
} from '@drawing-games/drawing-model';
import {
	applyRoomCommand,
	createRoomState,
	EMPTY_WORD_MEMORY,
	MAX_DISPLAY_NAME_LENGTH,
	WORD_MEMORY_LIMITS,
	type RoomEffect,
	type RoomState,
} from '@drawing-games/game-core';
import {
	MAX_DISPLAY_NAME_CODE_POINTS,
	MAX_DRAWING_OPERATIONS_PER_BATCH,
	USAGE_LIMIT_NAMES,
	usageTodaySchema,
} from '@drawing-games/protocol';
import { env, runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

import { applyCanvasEffects } from '../src/room/canvas-effects';
import { CanvasStore, pointCount, strokeCount, type CanvasOpsResult } from '../src/room/canvas-store';
import { CommandLog, needsStoredDedupe, type CommandRecord } from '../src/room/command-log';
import { mapMemberCommand, type MemberCommand } from '../src/room/command-map';
import { CANVAS_LIMITS, MAX_MESSAGE_BYTES } from '../src/room/constants';
import { decodeClientMessage, MessageTooLargeError, readCommandId } from '../src/room/envelopes';
import { inProgressOps } from '../src/room/outbox';
import { PreviewThrottle, type TimerApi } from '../src/room/preview-throttle';
import { ROOM_TABLE_INDEXES, createRoomSchema, rowsWrittenByDeletingRoom, upgradeSchemaOfRoomStoredByOlderCode } from '../src/room/schema';
import { generateRoomCode } from '../src/room/secrets';
import { deleteMemberSessions, replaceMemberSession } from '../src/room/session-store';
import { loadRoomState, saveRoomState } from '../src/room/state-store';
import { startingWordMemory } from '../src/room/word-memory';
import {
	FALLBACK_MATCH_USAGE,
	FALLBACK_WEIGHT,
	FREE_PLAN_DAILY_LIMITS,
	GB_PER_ACTIVE_OBJECT,
	LIVE_MATCHES_RESERVE_AT_MOST,
	PER_MATCH_FLOOR_OF_FALLBACK,
	SOCKET_MESSAGES_PER_FREE_REQUEST,
	USAGE_WINDOW_DAYS,
	summarizeUsage,
} from '../src/usage/estimate';
import { meterSql } from '../src/usage/metered-sql';
import { ACTIVE_GAP_CAP_MS, NO_USAGE, UsageTally, addUsage, utcDay, type DayUsage, type UsageCounts } from '../src/usage/tally';
import { addDayUsage, createUsageSchema } from '../src/usage/usage-meter';
import { ROWS_WRITTEN_BY_STATEMENT } from './room/rows-written';

const STYLE = { color: '#112233', width: 0.01, opacity: 1 } as const;
const LONGEST_UNIT_NUMBER = 1.2345678901234567e-6;
const LONG_POINT = { x: LONGEST_UNIT_NUMBER, y: LONGEST_UNIT_NUMBER, pressure: LONGEST_UNIT_NUMBER } as const;
const LONG_STYLE = { color: '#112233', width: 1.2345678901234567e-4, opacity: LONGEST_UNIT_NUMBER } as const;
const RELOADED_CANVAS_ID = 'm1-r1-A';

function begin(strokeId: string): DrawingAction {
	return { type: 'stroke.begin', strokeId, point: { x: 0.1, y: 0.1 }, style: STYLE };
}

function append(strokeId: string, startPointIndex: number, count: number): DrawingAction {
	return {
		type: 'stroke.append',
		strokeId,
		startPointIndex,
		points: Array.from({ length: count }, (_, index) => ({ x: 0.2, y: (index + 1) / (count + 1) })),
	};
}

function end(strokeId: string, pointCount = 1): DrawingAction {
	return { type: 'stroke.end', strokeId, pointCount };
}

function erase(strokeId: string): DrawingAction {
	return { type: 'stroke.delete', strokeId };
}

function longStrokeId(prefix: string, index: number): string {
	return `${prefix}${index}-`.padEnd(128, 'x');
}

function retireOps(strokeIds: readonly string[]): DrawingAction[] {
	return strokeIds.flatMap((strokeId) => [begin(strokeId), erase(strokeId)]);
}

function largestLegalDocumentOps(): DrawingAction[] {
	const pointsPerStroke = CANVAS_LIMITS.maxPoints / CANVAS_LIMITS.maxStrokes;
	return Array.from({ length: CANVAS_LIMITS.maxStrokes }, (_, index) => longStrokeId('d', index)).flatMap((strokeId): DrawingAction[] => [
		{ type: 'stroke.begin', strokeId, point: LONG_POINT, style: LONG_STYLE },
		{ type: 'stroke.append', strokeId, startPointIndex: 1, points: Array.from({ length: pointsPerStroke - 1 }, () => LONG_POINT) },
		end(strokeId, pointsPerStroke),
	]);
}

function storedCanvas(sql: SqlStorage, canvasId: string): { readonly updatedAt: number | null; readonly retired: unknown } {
	const canvas = sql.exec<{ updated_at: number }>('SELECT updated_at FROM canvases WHERE canvas_id = ?', canvasId).toArray()[0];
	const retired = sql
		.exec<{ stroke_ids: string }>('SELECT stroke_ids FROM canvas_retired_strokes WHERE canvas_id = ?', canvasId)
		.toArray()[0];
	return {
		updatedAt: canvas?.updated_at ?? null,
		retired: retired === undefined ? null : (JSON.parse(retired.stroke_ids) as unknown),
	};
}

function withSql<T>(work: (sql: SqlStorage) => T): Promise<T> {
	const scratch = env.GAME_ROOM.getByName(`unit-${crypto.randomUUID()}`);
	return runInDurableObject(scratch, async (_instance, state) => {
		createRoomSchema(state.storage.sql);
		try {
			return work(state.storage.sql);
		} finally {
			await state.storage.deleteAll();
		}
	});
}

function reloadedCanvasStore(sql: SqlStorage): CanvasStore {
	const store = new CanvasStore(sql);
	store.applyOps(RELOADED_CANVAS_ID, 'A', [begin('a'), end('a')]);
	store.flush(1);
	store.dropCache();
	return store;
}

function lostStrokeCanvasStore(sql: SqlStorage): CanvasStore {
	const store = new CanvasStore(sql);
	store.applyOps(RELOADED_CANVAS_ID, 'A', [begin('lost'), append('lost', 1, 1)]);
	store.flush(1);
	store.dropCache();
	return store;
}

function cancelOf(ops: readonly DrawingAction[]): (store: CanvasStore) => Pick<CanvasOpsResult, 'cancelled' | 'authorNeedsSnapshot'> {
	return (store) => {
		const { cancelled, authorNeedsSnapshot } = store.applyOps(RELOADED_CANVAS_ID, 'A', ops);
		return { cancelled, authorNeedsSnapshot };
	};
}

const NO_CANCEL = { cancelled: [], authorNeedsSnapshot: false } as const;

describe('CanvasStore limits', () => {
	it('refuses strokes past the stroke cap', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql, { maxStrokes: 2, maxPoints: 1_000 });
			const ops = ['a', 'b', 'c'].flatMap((id) => [begin(id), { type: 'stroke.end', strokeId: id, pointCount: 1 } as DrawingAction]);
			const result = store.applyOps('m1-r1-A', 'A', ops);
			expect(result.overLimit).toBe(true);
			expect(result.applied.map((op) => op.type)).toEqual(['stroke.begin', 'stroke.end', 'stroke.begin', 'stroke.end']);
			expect(store.get('m1-r1-A')?.drawing.document.strokeOrder).toEqual(['a', 'b']);
		});
	});

	it('abandons a stroke whose append would pass the point cap', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql, { maxStrokes: 10, maxPoints: 10 });
			const result = store.applyOps('m1-r1-A', 'A', [begin('a'), append('a', 1, 5), append('a', 6, 5), append('a', 11, 1)]);
			expect(result.overLimit).toBe(true);
			expect(result.applied).toEqual([begin('a'), append('a', 1, 5), { type: 'stroke.delete', strokeId: 'a' }]);
			const drawing = store.get('m1-r1-A')?.drawing;
			expect(drawing?.inProgressOrder).toEqual([]);
			expect(pointCount(drawing ?? createDrawingState())).toBe(0);
		});
	});

	it('tells the author to drop strokes the canvas refused or abandoned', async () => {
		await withSql((sql) => {
			const dropStroke = (strokeId: string): DrawingAction => ({ type: 'stroke.delete', strokeId });
			const fullOfStrokes = new CanvasStore(sql, { maxStrokes: 1, maxPoints: 1_000 });
			const refused = fullOfStrokes.applyOps('m1-r1-A', 'A', [begin('kept'), begin('refused')]);
			expect(refused.applied).toEqual([begin('kept')]);
			expect(refused.authorCorrections).toEqual([dropStroke('refused')]);

			const fullOfPoints = new CanvasStore(sql, { maxStrokes: 10, maxPoints: 4 });
			const abandoned = fullOfPoints.applyOps('m1-r1-B', 'B', [begin('long'), append('long', 1, 3), append('long', 4, 1)]);
			expect(abandoned.applied.at(-1)).toEqual(dropStroke('long'));
			expect(abandoned.authorCorrections).toEqual([dropStroke('long')]);
		});
	});

	it('refuses new strokes once a canvas has used every stroke id, and tells the author', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql);
			for (let index = 0; index < MAX_STROKE_IDS_EVER_ACCEPTED_PER_CANVAS; index += 1) {
				store.applyOps('m1-r1-A', 'A', [begin(`s${index}`), { type: 'stroke.delete', strokeId: `s${index}` }]);
			}
			const result = store.applyOps('m1-r1-A', 'A', [begin('one-too-many'), begin('s0')]);
			expect(result).toEqual({
				applied: [],
				authorCorrections: [{ type: 'stroke.delete', strokeId: 'one-too-many' }],
				cancelled: [],
				overLimit: true,
				authorNeedsSnapshot: false,
				documentChanged: false,
			});
			expect(strokeCount(store.get('m1-r1-A')?.drawing ?? createDrawingState())).toBe(0);
		});
	});

	it('skips ops the reducer ignores and persists documents on flush', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql);
			const first = store.applyOps('m1-r1-B', 'B', [begin('a'), begin('a'), { type: 'drawing.undo' }]);
			expect(first.applied).toEqual([begin('a')]);
			expect(first.documentChanged).toBe(false);
			const ended = store.applyOps('m1-r1-B', 'B', [{ type: 'stroke.end', strokeId: 'a', pointCount: 1 }]);
			expect(ended.documentChanged).toBe(true);
			store.flush(1);
			store.dropCache();
			expect(store.get('m1-r1-B')).toMatchObject({ team: 'B', drawing: { document: { strokeOrder: ['a'] } } });

			store.deleteAll();
			expect(store.get('m1-r1-B')).toBeNull();
			store.flush(2);
			expect(sql.exec('SELECT * FROM canvases').toArray()).toEqual([]);
		});
	});

	it('stores the largest legal document beside the most retired ids it can have, which one row could not hold', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql);
			const retired = Array.from({ length: MAX_STROKE_IDS_EVER_ACCEPTED_PER_CANVAS - CANVAS_LIMITS.maxStrokes }, (_, index) =>
				longStrokeId('r', index),
			);
			expect(store.applyOps('m1-r1-A', 'A', retireOps(retired)).overLimit).toBe(false);
			expect(store.applyOps('m1-r1-A', 'A', largestLegalDocumentOps()).overLimit).toBe(false);
			const live = store.get('m1-r1-A')?.drawing ?? createDrawingState();
			const documentJson = JSON.stringify(live.document);
			const retiredJson = JSON.stringify(retiredStrokeIds(live));
			expect([live.document.strokeOrder.length, pointCount(live), documentJson.length, retiredJson.length]).toEqual([
				CANVAS_LIMITS.maxStrokes,
				CANVAS_LIMITS.maxPoints,
				2_122_033,
				471_601,
			]);
			sql.exec('CREATE TABLE one_canvas_row (document TEXT NOT NULL, retired_stroke_ids TEXT NOT NULL)');
			expect(() => sql.exec('INSERT INTO one_canvas_row VALUES (?, ?)', documentJson, retiredJson)).toThrow(/SQLITE_TOOBIG/);

			store.flush(1);
			store.dropCache();

			const reloaded = store.get('m1-r1-A')?.drawing ?? createDrawingState();
			expect(reloaded.document).toEqual(live.document);
			expect(retiredStrokeIds(reloaded)).toEqual(retired);
			expect(store.applyOps('m1-r1-A', 'A', [begin(longStrokeId('r', 0)), begin('fresh')])).toMatchObject({
				applied: [],
				authorCorrections: [erase('fresh')],
			});
		});
	});

	it('stores and reloads 4,000 retired stroke ids of 128 characters', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql);
			const retired = Array.from({ length: MAX_STROKE_IDS_EVER_ACCEPTED_PER_CANVAS }, (_, index) => longStrokeId('r', index));
			store.applyOps('m1-r1-B', 'B', retireOps(retired));
			store.flush(1);
			expect(sql.exec<{ size: number }>('SELECT length(stroke_ids) AS size FROM canvas_retired_strokes').one().size).toBe(524_001);

			store.dropCache();
			const reloaded = store.get('m1-r1-B');
			expect(reloaded?.team).toBe('B');
			expect(retiredStrokeIds(reloaded?.drawing ?? createDrawingState())).toEqual(retired);
			expect(store.applyOps('m1-r1-B', 'B', [begin(longStrokeId('r', 0)), begin('fresh')])).toMatchObject({
				applied: [],
				authorCorrections: [erase('fresh')],
			});
		});
	});
});

describe('CanvasStore retired stroke ids', () => {
	it('stores retired ids on flush and refuses their begin after a reload', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql);
			store.applyOps('m1-r1-A', 'A', [begin('kept'), end('kept'), begin('erased'), end('erased'), erase('erased'), begin('open')]);
			store.flush(1);
			expect(storedCanvas(sql, 'm1-r1-A').retired).toEqual(['erased']);

			store.dropCache();
			const replay = store.applyOps('m1-r1-A', 'A', [begin('erased'), begin('kept'), begin('open'), begin('fresh')]);
			expect(replay.applied).toEqual([begin('open'), begin('fresh')]);
			expect(store.get('m1-r1-A')?.drawing.document.strokeOrder).toEqual(['kept']);
		});
	});

	it('writes only the retired ids when a stroke is cancelled or abandoned at the point cap', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql, { maxStrokes: 10, maxPoints: 10 });
			store.reset('m1-r1-A', 'A');
			store.flush(1);
			expect(storedCanvas(sql, 'm1-r1-A')).toEqual({ updatedAt: 1, retired: null });

			expect(store.applyOps('m1-r1-A', 'A', [begin('cancelled'), append('cancelled', 1, 2)]).documentChanged).toBe(false);
			store.flush(2);
			expect(storedCanvas(sql, 'm1-r1-A')).toEqual({ updatedAt: 1, retired: null });

			const cancelled = store.applyOps('m1-r1-A', 'A', [erase('cancelled')]);
			expect(cancelled.documentChanged).toBe(false);
			store.flush(3);
			expect(storedCanvas(sql, 'm1-r1-A')).toEqual({ updatedAt: 1, retired: ['cancelled'] });

			const abandoned = store.applyOps('m1-r1-A', 'A', [begin('long'), append('long', 1, 5), append('long', 6, 5)]);
			expect(abandoned).toMatchObject({ overLimit: true, documentChanged: false });
			store.flush(4);
			expect(storedCanvas(sql, 'm1-r1-A')).toEqual({ updatedAt: 1, retired: ['cancelled', 'long'] });
		});
	});

	it('writes only the document when a stroke ends or an undo or redo puts an id back, and both when an id leaves the document', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql);
			store.reset('m1-r1-A', 'A');
			store.flush(1);
			const steps: readonly (readonly [string, readonly DrawingAction[], ReturnType<typeof storedCanvas>])[] = [
				['end', [begin('a'), end('a')], { updatedAt: 2, retired: null }],
				['erase', [erase('a')], { updatedAt: 3, retired: ['a'] }],
				['undo', [{ type: 'drawing.undo' }], { updatedAt: 4, retired: ['a'] }],
				['undo the end', [{ type: 'drawing.undo' }], { updatedAt: 5, retired: ['a'] }],
				['redo the end', [{ type: 'drawing.redo' }], { updatedAt: 6, retired: ['a'] }],
				['end beside a retired id', [begin('b'), erase('b'), begin('c'), end('c')], { updatedAt: 7, retired: ['b'] }],
			];
			for (const [index, [label, ops, stored]] of steps.entries()) {
				store.applyOps('m1-r1-A', 'A', ops);
				store.flush(index + 2);
				expect(storedCanvas(sql, 'm1-r1-A'), label).toEqual(stored);
				const live = store.get('m1-r1-A')?.drawing ?? createDrawingState();
				const reloaded = new CanvasStore(sql).get('m1-r1-A')?.drawing ?? createDrawingState();
				expect(
					{ document: reloaded.document, knownStrokeIds: reloaded.knownStrokeIds, retired: retiredStrokeIds(reloaded).sort() },
					label,
				).toEqual({ document: live.document, knownStrokeIds: live.knownStrokeIds, retired: retiredStrokeIds(live).sort() });
			}

			sql.exec(`UPDATE canvas_retired_strokes SET stroke_ids = ' ' || stroke_ids`);
			store.applyOps('m1-r1-A', 'A', [begin('d'), end('d')]);
			store.flush(9);
			expect(sql.exec<{ stroke_ids: string }>('SELECT stroke_ids FROM canvas_retired_strokes').one().stroke_ids).toBe(' ["b"]');
			expect(storedCanvas(sql, 'm1-r1-A').updatedAt).toBe(9);
		});
	});

	it('keeps the retired ids of a canvas whose only change was a cancel, even without its canvas row', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql);
			store.reset('m1-r1-B', 'B');
			store.flush(1);
			store.applyOps('m1-r1-B', 'B', [begin('cancelled'), append('cancelled', 1, 2), erase('cancelled')]);
			store.flush(2);
			expect(storedCanvas(sql, 'm1-r1-B')).toEqual({ updatedAt: 1, retired: ['cancelled'] });

			store.dropCache();
			expect(store.applyOps('m1-r1-B', 'B', [begin('cancelled'), begin('fresh')]).applied).toEqual([begin('fresh')]);

			sql.exec(`DELETE FROM canvases WHERE canvas_id = 'm1-r1-B'`);
			store.dropCache();
			const reloaded = store.get('m1-r1-B');
			expect(reloaded).toMatchObject({ team: 'B', drawing: { document: { strokesById: {}, strokeOrder: [] } } });
			expect(retiredStrokeIds(reloaded?.drawing ?? createDrawingState())).toEqual(['cancelled']);
			expect(store.applyOps('m1-r1-B', 'B', [begin('cancelled')]).applied).toEqual([]);
		});
	});

	it('deletes retired ids with every canvas, and drops the ones a failed commit never flushed', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql);
			store.applyOps('m1-r1-A', 'A', [begin('a'), erase('a')]);
			store.flush(1);
			expect(storedCanvas(sql, 'm1-r1-A').retired).toEqual(['a']);

			store.deleteAll();
			store.flush(2);
			expect(sql.exec('SELECT * FROM canvas_retired_strokes').toArray()).toEqual([]);

			store.applyOps('m1-r1-B', 'B', [begin('b'), erase('b')]);
			store.dropCache();
			store.flush(3);
			expect(storedCanvas(sql, 'm1-r1-B')).toEqual({ updatedAt: null, retired: null });
		});
	});

	it('writes the row when a batch changes the document and then puts the same document back', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql);
			store.reset('m1-r1-A', 'A');
			store.applyOps('m1-r1-A', 'A', [begin('x')]);
			store.flush(1);
			const undone = store.applyOps('m1-r1-A', 'A', [end('x'), { type: 'drawing.undo' }]);
			expect(undone.documentChanged).toBe(false);
			store.flush(2);
			expect(storedCanvas(sql, 'm1-r1-A')).toEqual({ updatedAt: 2, retired: ['x'] });

			store.dropCache();
			expect(store.applyOps('m1-r1-A', 'A', [begin('x')]).applied).toEqual([]);
		});
	});

	it('writes no retired ids when a canvas is reset', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql);
			store.applyOps('m1-r2-B', 'B', [begin('a'), end('a'), erase('a')]);
			store.flush(1);
			expect(storedCanvas(sql, 'm1-r2-B').retired).toEqual(['a']);
			store.reset('m1-r2-B', 'B');
			store.flush(2);
			expect(storedCanvas(sql, 'm1-r2-B')).toEqual({ updatedAt: 2, retired: null });
			store.dropCache();
			expect(store.applyOps('m1-r2-B', 'B', [begin('a')]).applied).toEqual([begin('a')]);
		});
	});

	it('ignores stored retired ids that are not stroke ids', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql);
			store.reset('m1-r1-A', 'A');
			store.flush(1);
			sql.exec(
				`INSERT INTO canvas_retired_strokes (canvas_id, team, stroke_ids) VALUES ('m1-r1-A', 'A', ?)`,
				JSON.stringify(['__proto__', 'has space', 7, 'ok']),
			);
			store.dropCache();
			expect(store.applyOps('m1-r1-A', 'A', [begin('ok'), begin('fine')]).applied).toEqual([begin('fine')]);

			sql.exec(`UPDATE canvas_retired_strokes SET stroke_ids = '{"a":true}' WHERE canvas_id = 'm1-r1-A'`);
			store.dropCache();
			expect(store.applyOps('m1-r1-A', 'A', [begin('a')]).applied).toEqual([begin('a')]);
		});
	});
});

describe('CanvasStore refused undo and redo', () => {
	it('asks for an author snapshot when an undo or redo finds no history since the canvas was reloaded', async () => {
		await withSql((sql) => {
			const store = reloadedCanvasStore(sql);
			const refused = {
				applied: [],
				authorCorrections: [],
				cancelled: [],
				overLimit: false,
				authorNeedsSnapshot: true,
				documentChanged: false,
			};
			expect(store.applyOps(RELOADED_CANVAS_ID, 'A', [{ type: 'drawing.undo' }])).toEqual(refused);
			expect(store.applyOps(RELOADED_CANVAS_ID, 'A', [{ type: 'drawing.redo' }])).toEqual(refused);
			expect(store.get(RELOADED_CANVAS_ID)?.drawing.document.strokeOrder).toEqual(['a']);
		});
	});

	it('asks for an author snapshot when an undo outruns the live history or meets an open stroke', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql);
			store.applyOps('m1-r1-A', 'A', [begin('a'), append('a', 1, 1)]);
			const outran = store.applyOps('m1-r1-A', 'A', [end('a', 2), { type: 'drawing.undo' }, { type: 'drawing.undo' }]);
			expect({ applied: outran.applied, authorNeedsSnapshot: outran.authorNeedsSnapshot }).toEqual({
				applied: [end('a', 2), { type: 'drawing.undo' }],
				authorNeedsSnapshot: true,
			});

			store.applyOps('m1-r1-B', 'B', [begin('c'), end('c')]);
			const open = store.applyOps('m1-r1-B', 'B', [begin('d'), { type: 'drawing.undo' }]);
			expect({ applied: open.applied, authorNeedsSnapshot: open.authorNeedsSnapshot }).toEqual({
				applied: [begin('d')],
				authorNeedsSnapshot: true,
			});
		});
	});

	it('forgets the redo future when it refuses an undo, so a redo sent before the snapshot arrives is refused too', async () => {
		await withSql((sql) => {
			const store = reloadedCanvasStore(sql);
			store.applyOps(RELOADED_CANVAS_ID, 'A', [begin('s'), end('s'), { type: 'drawing.undo' }]);
			expect(store.applyOps(RELOADED_CANVAS_ID, 'A', [{ type: 'drawing.undo' }]).authorNeedsSnapshot).toBe(true);
			expect(store.applyOps(RELOADED_CANVAS_ID, 'A', [{ type: 'drawing.redo' }])).toMatchObject({
				applied: [],
				authorNeedsSnapshot: true,
				documentChanged: false,
			});
			expect(store.get(RELOADED_CANVAS_ID)?.drawing.document.strokeOrder).toEqual(['a']);
		});
	});

	it('forgets the whole history by the end of a batch whose undo an open stroke refused', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql);
			const refused = store.applyOps('m1-r1-A', 'A', [
				begin('a'),
				end('a'),
				begin('b'),
				end('b'),
				begin('c'),
				{ type: 'drawing.undo' },
				end('c'),
			]);
			expect(refused.authorNeedsSnapshot).toBe(true);
			expect(store.applyOps('m1-r1-A', 'A', [{ type: 'drawing.undo' }])).toMatchObject({ applied: [], authorNeedsSnapshot: true });
			expect(store.get('m1-r1-A')?.drawing.document.strokeOrder).toEqual(['a', 'b', 'c']);
		});
	});

	it('asks for no snapshot when an undo applies, a known stroke begins again, or an erase or clear changes nothing', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql);
			store.applyOps('m1-r1-A', 'A', [begin('a'), end('a')]);
			expect(store.applyOps('m1-r1-A', 'A', [{ type: 'drawing.undo' }])).toMatchObject({
				applied: [{ type: 'drawing.undo' }],
				authorNeedsSnapshot: false,
			});
			expect(store.applyOps('m1-r1-A', 'A', [begin('a')])).toMatchObject({
				applied: [],
				authorCorrections: [],
				authorNeedsSnapshot: false,
			});
			expect(store.applyOps('m1-r1-A', 'A', [erase('a'), { type: 'drawing.clear' }])).toMatchObject({
				applied: [],
				authorNeedsSnapshot: false,
			});
		});
	});
});

describe('CanvasStore history at an author resync', () => {
	const undo: DrawingAction = { type: 'drawing.undo' };

	it('forgets the history when the stroke cap refuses a begin, so an undo that follows is refused', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql, { maxStrokes: 2, maxPoints: 1_000 });
			store.applyOps('m1-r1-A', 'A', [begin('a'), end('a'), begin('b'), end('b')]);
			expect(store.applyOps('m1-r1-A', 'A', [begin('over'), end('over')]).overLimit).toBe(true);
			expect(store.applyOps('m1-r1-A', 'A', [undo])).toMatchObject({ applied: [], authorNeedsSnapshot: true });
			expect(store.get('m1-r1-A')?.drawing.document.strokeOrder).toEqual(['a', 'b']);
		});
	});

	it('refuses an undo right after a begin the stroke cap refused, in the same batch', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql, { maxStrokes: 2, maxPoints: 1_000 });
			store.applyOps('m1-r1-A', 'A', [begin('a'), end('a'), begin('b'), end('b')]);
			const result = store.applyOps('m1-r1-A', 'A', [begin('over'), undo]);
			expect({ applied: result.applied, overLimit: result.overLimit, authorNeedsSnapshot: result.authorNeedsSnapshot }).toEqual({
				applied: [],
				overLimit: true,
				authorNeedsSnapshot: true,
			});
			expect(store.get('m1-r1-A')?.drawing.document.strokeOrder).toEqual(['a', 'b']);
		});
	});

	it('refuses an undo in the same batch as the refused stroke instead of undoing an older one', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql, { maxStrokes: 2, maxPoints: 1_000 });
			store.applyOps('m1-r1-A', 'A', [begin('a'), end('a'), begin('b'), end('b')]);
			const result = store.applyOps('m1-r1-A', 'A', [begin('over'), end('over'), undo]);
			expect({ applied: result.applied, overLimit: result.overLimit, authorNeedsSnapshot: result.authorNeedsSnapshot }).toEqual({
				applied: [],
				overLimit: true,
				authorNeedsSnapshot: true,
			});
			expect(store.get('m1-r1-A')?.drawing.document.strokeOrder).toEqual(['a', 'b']);
		});
	});

	it('forgets steps added later in a resync batch, so an undo still in flight is refused', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql, { maxStrokes: 2, maxPoints: 1_000 });
			store.applyOps('m1-r1-A', 'A', [begin('a'), end('a'), begin('b'), end('b')]);
			expect(store.applyOps('m1-r1-A', 'A', [begin('over'), end('over'), erase('a')]).applied).toEqual([erase('a')]);
			expect(store.applyOps('m1-r1-A', 'A', [undo])).toMatchObject({ applied: [], authorNeedsSnapshot: true });
			expect(store.get('m1-r1-A')?.drawing.document.strokeOrder).toEqual(['b']);
		});
	});

	it('forgets the history when the point cap abandons a stroke, before an undo in the same batch', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql, { maxStrokes: 10, maxPoints: 4 });
			store.applyOps('m1-r1-A', 'A', [begin('a'), end('a')]);
			const result = store.applyOps('m1-r1-A', 'A', [begin('b'), append('b', 1, 5), undo]);
			expect({ overLimit: result.overLimit, undone: result.applied.includes(undo) }).toEqual({ overLimit: true, undone: false });
			expect(store.applyOps('m1-r1-A', 'A', [undo])).toMatchObject({ applied: [], authorNeedsSnapshot: true });
			expect(store.get('m1-r1-A')?.drawing.document.strokeOrder).toEqual(['a']);
		});
	});

	it('forgets the history when it cancels the end of a stroke lost at a reload', async () => {
		await withSql((sql) => {
			const store = lostStrokeCanvasStore(sql);
			store.applyOps(RELOADED_CANVAS_ID, 'A', [begin('s'), end('s')]);
			expect(store.applyOps(RELOADED_CANVAS_ID, 'A', [end('lost', 2), undo])).toMatchObject({
				applied: [],
				cancelled: [erase('lost')],
				authorNeedsSnapshot: true,
			});
			expect(store.applyOps(RELOADED_CANVAS_ID, 'A', [undo]).applied).toEqual([]);
			expect(store.get(RELOADED_CANVAS_ID)?.drawing.document.strokeOrder).toEqual(['s']);
		});
	});

	it('keeps the history when an append of a lost stroke is cancelled', async () => {
		await withSql((sql) => {
			const store = lostStrokeCanvasStore(sql);
			store.applyOps(RELOADED_CANVAS_ID, 'A', [begin('s'), end('s')]);
			expect(store.applyOps(RELOADED_CANVAS_ID, 'A', [append('lost', 2, 1)]).authorNeedsSnapshot).toBe(false);
			expect(store.applyOps(RELOADED_CANVAS_ID, 'A', [undo]).applied).toEqual([undo]);
		});
	});
});

describe('CanvasStore lost strokes', () => {
	it('cancels the append and end of a stroke the canvas never knew once per batch, asks for a snapshot for the end, and writes nothing', async () => {
		await withSql((sql) => {
			const store = lostStrokeCanvasStore(sql);
			const before = store.get(RELOADED_CANVAS_ID)?.drawing;
			expect(store.applyOps(RELOADED_CANVAS_ID, 'A', [append('lost', 2, 1), append('lost', 3, 1), end('lost', 4)])).toEqual({
				applied: [],
				authorCorrections: [],
				cancelled: [erase('lost')],
				overLimit: false,
				authorNeedsSnapshot: true,
				documentChanged: false,
			});
			store.flush(2);
			expect(storedCanvas(sql, RELOADED_CANVAS_ID)).toEqual({ updatedAt: 1, retired: null });
			expect(store.get(RELOADED_CANVAS_ID)?.drawing).toBe(before);
		});
	});

	it('cancels without a snapshot when only an append or an erase names a stroke the canvas never knew, and again in every batch', async () => {
		await withSql((sql) => {
			const store = lostStrokeCanvasStore(sql);
			expect(cancelOf([append('lost', 2, 1)])(store)).toEqual({ cancelled: [erase('lost')], authorNeedsSnapshot: false });
			expect(cancelOf([append('lost', 2, 1)])(store)).toEqual({ cancelled: [erase('lost')], authorNeedsSnapshot: false });
			expect(cancelOf([erase('ghost')])(store)).toEqual({ cancelled: [erase('ghost')], authorNeedsSnapshot: false });
		});
	});

	it('never cancels a stroke the canvas knows: a retired id, a finished stroke, or an open stroke sent the wrong index', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql);
			store.applyOps(RELOADED_CANVAS_ID, 'A', [begin('retired'), erase('retired'), begin('done'), end('done'), begin('open')]);
			expect(cancelOf([append('retired', 1, 1), end('retired', 2), erase('retired')])(store)).toEqual(NO_CANCEL);
			expect(cancelOf([end('done'), append('done', 1, 1)])(store)).toEqual(NO_CANCEL);
			expect(cancelOf([append('open', 5, 1), end('open', 9)])(store)).toEqual(NO_CANCEL);
			store.flush(1);
			store.dropCache();
			expect(cancelOf([append('retired', 1, 1), end('done'), erase('done')])(store)).toEqual(NO_CANCEL);
		});
	});

	it('stays quiet about the rest of a stroke whose begin a full canvas refused, in that batch and in later ones', async () => {
		await withSql((sql) => {
			const fullOfStrokes = new CanvasStore(sql, { maxStrokes: 1, maxPoints: 1_000 });
			fullOfStrokes.applyOps(RELOADED_CANVAS_ID, 'A', [begin('kept'), end('kept')]);
			expect(fullOfStrokes.applyOps(RELOADED_CANVAS_ID, 'A', [begin('over'), append('over', 1, 1)])).toMatchObject({
				authorCorrections: [erase('over')],
				cancelled: [],
				overLimit: true,
			});
			expect(cancelOf([append('over', 2, 1)])(fullOfStrokes)).toEqual(NO_CANCEL);
			expect(cancelOf([end('over', 3), erase('over')])(fullOfStrokes)).toEqual(NO_CANCEL);

			const fullOfPoints = new CanvasStore(sql, { maxStrokes: 10, maxPoints: 1 });
			fullOfPoints.applyOps('m1-r1-B', 'B', [begin('dot')]);
			expect(fullOfPoints.applyOps('m1-r1-B', 'B', [begin('over')]).authorCorrections).toEqual([erase('over')]);
			const later = fullOfPoints.applyOps('m1-r1-B', 'B', [append('over', 1, 1), end('over', 2)]);
			expect({ cancelled: later.cancelled, authorNeedsSnapshot: later.authorNeedsSnapshot }).toEqual(NO_CANCEL);

			const outOfIds = new CanvasStore(sql);
			for (let index = 0; index < MAX_STROKE_IDS_EVER_ACCEPTED_PER_CANVAS; index += 1) {
				outOfIds.applyOps('m1-r1-C', 'A', [begin(`s${index}`), erase(`s${index}`)]);
			}
			expect(outOfIds.applyOps('m1-r1-C', 'A', [begin('x'), append('x', 1, 1)])).toMatchObject({
				authorCorrections: [erase('x')],
				cancelled: [],
			});
			const afterIdCap = outOfIds.applyOps('m1-r1-C', 'A', [append('x', 2, 1), end('x', 3)]);
			expect({ cancelled: afterIdCap.cancelled, authorNeedsSnapshot: afterIdCap.authorNeedsSnapshot }).toEqual(NO_CANCEL);
		});
	});

	it('remembers as many refused begins as one batch can hold, and forgets them all at a reset or a reload', async () => {
		await withSql((sql) => {
			const store = new CanvasStore(sql, { maxStrokes: 0, maxPoints: 1_000 });
			const refusedIds = Array.from({ length: MAX_DRAWING_OPERATIONS_PER_BATCH + 1 }, (_, index) => `r${index}`);
			for (const strokeId of refusedIds) store.applyOps(RELOADED_CANVAS_ID, 'A', [begin(strokeId)]);
			expect(cancelOf([end('r0')])(store)).toEqual({ cancelled: [erase('r0')], authorNeedsSnapshot: true });
			expect(cancelOf(refusedIds.slice(1).map((strokeId) => end(strokeId)))(store)).toEqual(NO_CANCEL);

			store.reset(RELOADED_CANVAS_ID, 'A');
			expect(cancelOf([end('r1')])(store).cancelled).toEqual([erase('r1')]);
			store.applyOps(RELOADED_CANVAS_ID, 'A', [begin('r2')]);
			store.flush(1);
			store.dropCache();
			expect(cancelOf([end('r2')])(store).cancelled).toEqual([erase('r2')]);
		});
	});
});

describe('applyCanvasEffects', () => {
	const state = { match: null } as unknown as RoomState;
	const opsBy = (origin: 'member' | 'bot', ops: readonly DrawingAction[]): RoomEffect => ({
		type: 'canvas.ops',
		canvasId: RELOADED_CANVAS_ID,
		team: 'A',
		ops,
		origin,
		actorId: 'ana',
	});
	const undoBy = (origin: 'member' | 'bot'): RoomEffect => opsBy(origin, [{ type: 'drawing.undo' }]);

	it('resyncs the member whose undo the canvas refused, and sends no ops', async () => {
		await withSql((sql) => {
			const { changes } = applyCanvasEffects(reloadedCanvasStore(sql), state, state, [undoBy('member')]);
			expect({ batches: changes.batches, resync: changes.resyncAuthorByCanvasId }).toEqual({
				batches: [],
				resync: new Map([[RELOADED_CANVAS_ID, 'ana']]),
			});
		});
	});

	it('never resyncs a bot whose undo the canvas refused', async () => {
		await withSql((sql) => {
			const { changes } = applyCanvasEffects(reloadedCanvasStore(sql), state, state, [undoBy('bot')]);
			expect({ batches: changes.batches, resync: changes.resyncAuthorByCanvasId }).toEqual({ batches: [], resync: new Map() });
		});
	});

	it('sends a batch that only cancels, and resyncs the member whose end named a stroke the canvas never knew', async () => {
		await withSql((sql) => {
			const { changes } = applyCanvasEffects(lostStrokeCanvasStore(sql), state, state, [opsBy('member', [end('lost', 2)])]);
			expect({ batches: changes.batches, resync: changes.resyncAuthorByCanvasId, preview: changes.previewDirtyCanvasIds }).toEqual({
				batches: [{ canvasId: RELOADED_CANVAS_ID, team: 'A', ops: [], authorCorrections: [], cancelled: [erase('lost')], authorId: 'ana' }],
				resync: new Map([[RELOADED_CANVAS_ID, 'ana']]),
				preview: new Set(),
			});
		});
	});

	it('cancels for a bot without resyncing anyone, and never for a bot stroke a full canvas refused', async () => {
		await withSql((sql) => {
			const lost = applyCanvasEffects(lostStrokeCanvasStore(sql), state, state, [opsBy('bot', [end('lost', 2)])]).changes;
			expect({ batches: lost.batches, resync: lost.resyncAuthorByCanvasId }).toEqual({
				batches: [{ canvasId: RELOADED_CANVAS_ID, team: 'A', ops: [], authorCorrections: [], cancelled: [erase('lost')], authorId: null }],
				resync: new Map(),
			});

			const full = new CanvasStore(sql, { maxStrokes: 0, maxPoints: 1_000 });
			const refused = applyCanvasEffects(full, state, state, [opsBy('bot', [begin('b-1'), append('b-1', 1, 2), end('b-1', 3)])]).changes;
			expect({ batches: refused.batches, resync: refused.resyncAuthorByCanvasId }).toEqual({
				batches: [{ canvasId: RELOADED_CANVAS_ID, team: 'A', ops: [], authorCorrections: [erase('b-1')], cancelled: [], authorId: null }],
				resync: new Map(),
			});
		});
	});
});

describe('room schema upgrade', () => {
	it('adds the retired stroke ids table to a room stored by older code and keeps its canvases', async () => {
		await withSql((sql) => {
			let drawing = createDrawingState();
			for (const op of [begin('old'), end('old')]) drawing = drawingReducer(drawing, op);
			sql.exec('DROP TABLE canvas_retired_strokes');
			sql.exec(
				`INSERT INTO canvases (canvas_id, team, document, updated_at) VALUES ('m1-r1-A', 'A', ?, 1)`,
				JSON.stringify(drawing.document),
			);

			upgradeSchemaOfRoomStoredByOlderCode(sql);
			upgradeSchemaOfRoomStoredByOlderCode(sql);

			expect(sql.exec('SELECT canvas_id, team, updated_at FROM canvases').toArray()).toEqual([
				{ canvas_id: 'm1-r1-A', team: 'A', updated_at: 1 },
			]);
			expect(storedCanvas(sql, 'm1-r1-A')).toEqual({ updatedAt: 1, retired: null });
			const store = new CanvasStore(sql);
			expect(store.get('m1-r1-A')?.drawing.document.strokeOrder).toEqual(['old']);
			store.applyOps('m1-r1-A', 'A', [erase('old')]);
			store.flush(2);
			expect(storedCanvas(sql, 'm1-r1-A')).toEqual({ updatedAt: 2, retired: ['old'] });
		});
	});
});

describe('inProgressOps', () => {
	it('replays half-drawn strokes in protocol-sized appends', () => {
		let drawing = createDrawingState();
		for (const op of [begin('a'), append('a', 1, 200)]) drawing = drawingReducer(drawing, op);
		const replay = inProgressOps(drawing);
		expect(replay.map((op) => op.type)).toEqual(['stroke.begin', 'stroke.append', 'stroke.append']);
		let copy = createDrawingState();
		for (const op of replay) copy = drawingReducer(copy, op);
		expect(copy.inProgressById.a?.points).toEqual(drawing.inProgressById.a?.points);
	});
});

describe('PreviewThrottle', () => {
	it('sends at most once per interval with one trailing flush', () => {
		let now = 0;
		const scheduled: { at: number; run: () => void }[] = [];
		const timers: TimerApi = {
			setTimeout: (run, ms) => scheduled.push({ at: now + ms, run }),
			clearTimeout: () => undefined,
		};
		const sent: number[] = [];
		const throttle = new PreviewThrottle(
			() => sent.push(now),
			() => now,
			800,
			timers,
		);

		throttle.request('c');
		now = 100;
		throttle.request('c');
		now = 200;
		throttle.request('c');
		expect(sent).toEqual([0]);
		expect(scheduled.map((entry) => entry.at)).toEqual([800]);

		now = 800;
		scheduled.shift()?.run();
		expect(sent).toEqual([0, 800]);
		now = 900;
		throttle.request('c');
		expect(scheduled.map((entry) => entry.at)).toEqual([1600]);
		throttle.request('other');
		expect(sent).toEqual([0, 800, 900]);
	});
});

describe('mapMemberCommand', () => {
	it('maps wire commands onto reducer commands for the sender', () => {
		expect(mapMemberCommand({ type: 'draft.select', optionId: 'animals/cat' }, 'm_1')).toEqual({
			kind: 'room',
			command: { type: 'draft.select', actorId: 'm_1', wordId: 'animals/cat' },
		});
		expect(mapMemberCommand({ type: 'draft.seen', optionId: 'animals/cat' }, 'm_1')).toEqual({
			kind: 'room',
			command: { type: 'draft.replace', actorId: 'm_1', wordId: 'animals/cat', reason: 'seen-before' },
		});
		expect(mapMemberCommand({ type: 'lobby.team', team: 'B' }, 'm_1')).toMatchObject({ command: { memberId: 'm_1', actorId: 'm_1' } });
		expect(mapMemberCommand({ type: 'lobby.team', team: 'B', memberId: 'bot_1' }, 'm_1')).toMatchObject({ command: { memberId: 'bot_1' } });
		expect(mapMemberCommand({ type: 'lobby.team-name', team: 'B', name: 'Owls' }, 'm_1')).toEqual({
			kind: 'room',
			command: { type: 'lobby.set-team-name', actorId: 'm_1', team: 'B', name: 'Owls' },
		});
		expect(mapMemberCommand({ type: 'room.leave' }, 'm_1')).toEqual({ kind: 'room', command: { type: 'member.leave', memberId: 'm_1' } });
		expect(mapMemberCommand({ type: 'rematch.vote', mode: 'decline' }, 'm_1')).toEqual({ kind: 'ack-only' });
		expect(mapMemberCommand({ type: 'rematch.vote', mode: 'change-settings' }, 'm_1')).toMatchObject({
			command: { type: 'match.rematch', mode: 'change-settings' },
		});
		expect(mapMemberCommand({ type: 'account.link', accountToken: null }, 'm_1')).toEqual({ kind: 'link-account', accountToken: null });
		expect(mapMemberCommand({ type: 'drawing.batch', operations: [begin('a')] }, 'm_1')).toEqual({
			kind: 'room',
			command: { type: 'drawing.ops', actorId: 'm_1', ops: [begin('a')] },
		});
		expect(mapMemberCommand({ type: 'drawing.batch', canvasId: 'm1-r2-A', operations: [begin('a')] }, 'm_1')).toEqual({
			kind: 'room',
			command: { type: 'drawing.ops', actorId: 'm_1', canvasId: 'm1-r2-A', ops: [begin('a')] },
		});
	});
});

describe('startingWordMemory', () => {
	it('merges guest and account memory, newest kept, stored oldest first', () => {
		const memory = startingWordMemory({ avoid: ['a/1', 'a/2'], soft: ['s/1', 'g/1'] }, { soft: ['g/1', 'g/2'] });
		expect(memory).toEqual({ avoid: ['a/2', 'a/1'], soft: ['s/1', 'g/2', 'g/1'] });
	});

	it("puts a guest browser's drawn and seen-it words in avoid, the rest in soft", () => {
		const memory = startingWordMemory(null, { avoid: ['d/2', 'd/1'], soft: ['g/1'] });
		expect(memory).toEqual({ avoid: ['d/1', 'd/2'], soft: ['g/1'] });
		expect(startingWordMemory({ avoid: ['a/1', 'd/1'], soft: [] }, { avoid: ['d/1', 'd/2'] }).avoid).toEqual(['a/1', 'd/2', 'd/1']);
		expect(startingWordMemory(null)).toEqual({ avoid: [], soft: [] });
	});

	it('caps each list to the shared limits', () => {
		const ids = Array.from({ length: WORD_MEMORY_LIMITS.soft + 50 }, (_, index) => `p/w${index}`);
		const memory = startingWordMemory(null, { soft: ids, avoid: ids });
		expect(memory.soft).toHaveLength(WORD_MEMORY_LIMITS.soft);
		expect(memory.soft.at(-1)).toBe('p/w0');
		expect(memory.avoid).toHaveLength(WORD_MEMORY_LIMITS.avoid);
		expect(memory.avoid.at(-1)).toBe('p/w0');
	});
});

describe('envelope decoding', () => {
	it('enforces the byte cap and UTF-8', () => {
		expect(() => decodeClientMessage('x'.repeat(MAX_MESSAGE_BYTES + 1))).toThrow(MessageTooLargeError);
		expect(() => decodeClientMessage(new Uint8Array(MAX_MESSAGE_BYTES + 1).buffer)).toThrow(MessageTooLargeError);
		expect(() => decodeClientMessage(new Uint8Array([0xff, 0xfe]).buffer)).toThrow(SyntaxError);
		expect(() => decodeClientMessage('{nope')).toThrow(SyntaxError);
		expect(decodeClientMessage(new TextEncoder().encode('{"a":1}').buffer)).toEqual({ a: 1 });
	});

	it('recovers a usable commandId from a malformed envelope', () => {
		expect(readCommandId({ commandId: 'c_1', junk: true })).toBe('c_1');
		expect(readCommandId({ commandId: 'has spaces' })).toBeUndefined();
		expect(readCommandId('nope')).toBeUndefined();
	});
});

describe('room codes', () => {
	it('uses the unambiguous alphabet', () => {
		for (let index = 0; index < 200; index += 1) expect(generateRoomCode()).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}$/);
	});
});

describe('state store', () => {
	function startedRoom(): RoomState {
		let state = createRoomState({ roomCode: 'UNIT1', nowMs: 1_000, seed: 7 });
		const apply = (command: Parameters<typeof applyRoomCommand>[1]) => {
			const result = applyRoomCommand(state, command, 2_000);
			if (!result.ok) throw new Error(result.error.message);
			state = result.state;
		};
		apply({ type: 'member.join', memberId: 'm_a', displayName: 'Ana', accountId: null, memory: EMPTY_WORD_MEMORY });
		for (const team of ['A', 'B', 'B'] as const) apply({ type: 'lobby.add-bot', actorId: 'm_a', team });
		apply({ type: 'match.start', actorId: 'm_a' });
		return state;
	}

	it('round-trips the state through its parts', async () => {
		await withSql((sql) => {
			const state = startedRoom();
			saveRoomState(sql, null, state);
			expect(loadRoomState(sql)).toEqual(JSON.parse(JSON.stringify(state)));
		});
	});

	it('rewrites only the parts whose references changed', async () => {
		await withSql((sql) => {
			const before = startedRoom();
			saveRoomState(sql, null, before);
			const after: RoomState = { ...before, seq: before.seq + 1, lastActivityAtMs: 9_999 };
			sql.exec(`UPDATE kv SET value = 'untouched' WHERE key <> 'state.core'`);
			saveRoomState(sql, before, after);
			const rows = sql.exec<{ key: string; value: string }>('SELECT key, value FROM kv ORDER BY key').toArray();
			expect(rows.filter((row) => row.value !== 'untouched').map((row) => row.key)).toEqual(['state.core']);
			expect(JSON.parse(rows.find((row) => row.key === 'state.core')?.value ?? '{}')).toMatchObject({ seq: after.seq });
		});
	});

	it('rewrites only the match when nothing but the match changed', async () => {
		await withSql((sql) => {
			const before = startedRoom();
			const match = before.match;
			if (match === null) throw new Error('the match should have started');
			saveRoomState(sql, null, before);
			sql.exec(`UPDATE kv SET value = 'untouched'`);

			saveRoomState(sql, before, { ...before });
			expect(sql.exec<{ value: string }>(`SELECT value FROM kv WHERE value <> 'untouched'`).toArray()).toEqual([]);

			const after: RoomState = { ...before, match: { ...match } };
			saveRoomState(sql, before, after);
			const rows = sql.exec<{ key: string; value: string }>('SELECT key, value FROM kv ORDER BY key').toArray();
			expect(rows.filter((row) => row.value !== 'untouched').map((row) => row.key)).toEqual(['state.match']);
		});
	});
});

describe('CommandLog', () => {
	function record(commandId: string, memberId: string, seq = 1): CommandRecord {
		return { commandId, memberId, signature: 'sig', clientSeq: seq, roomSeq: seq };
	}

	function storedCommandCount(sql: SqlStorage, memberId: string): number {
		return sql.exec<{ total: number }>('SELECT COUNT(*) AS total FROM commands WHERE member_id = ?', memberId).one().total;
	}

	it('keeps only the newest commands of each member', async () => {
		await withSql((sql) => {
			const log = new CommandLog(sql, 3);
			for (let index = 1; index <= 5; index += 1) log.insert(record(`c${index}`, 'm_a', index), index);
			expect(log.find('c1')).toBeNull();
			expect(log.find('c2')).toBeNull();
			expect(log.find('c5')).toEqual({ commandId: 'c5', memberId: 'm_a', signature: 'sig', clientSeq: 5, roomSeq: 5 });
			expect(storedCommandCount(sql, 'm_a')).toBe(3);
		});
	});

	it("keeps a member's commands however many the other members send", async () => {
		await withSql((sql) => {
			const log = new CommandLog(sql, 3);
			log.insert(record('quiet-1', 'm_quiet'), 1);
			for (let index = 1; index <= 50; index += 1) log.insert(record(`loud-${index}`, 'm_loud', index), index);
			expect(log.find('quiet-1')).toMatchObject({ memberId: 'm_quiet' });
			expect(storedCommandCount(sql, 'm_loud')).toBe(3);

			const afterRestart = new CommandLog(sql, 3);
			afterRestart.insert(record('loud-51', 'm_loud', 51), 51);
			expect(afterRestart.find('quiet-1')).not.toBeNull();
			expect(afterRestart.find('loud-48')).toBeNull();
			expect(storedCommandCount(sql, 'm_loud')).toBe(3);
		});
	});

	it('forgets the commands of members who are no longer in the room', async () => {
		await withSql((sql) => {
			const log = new CommandLog(sql, 3);
			for (const memberId of ['m_a', 'm_b', 'm_c']) log.insert(record(`c-${memberId}`, memberId), 1);
			log.forgetMembers(['m_a']);
			expect(log.find('c-m_a')).toBeNull();
			log.forgetEveryoneExcept(['m_c']);
			expect(log.find('c-m_b')).toBeNull();
			expect(log.find('c-m_c')).not.toBeNull();
			log.forgetEveryoneExcept([]);
			expect(log.find('c-m_c')).toBeNull();
		});
	});

	it('finds a remembered command without storing it', async () => {
		await withSql((sql) => {
			const log = new CommandLog(sql, 3);
			log.remember(record('stroke-1', 'm_a', 4));
			expect(log.find('stroke-1')).toEqual({ commandId: 'stroke-1', memberId: 'm_a', signature: 'sig', clientSeq: 4, roomSeq: 4 });
			expect(sql.exec<{ total: number }>('SELECT COUNT(*) AS total FROM commands').one().total).toBe(0);
		});
	});

	it("remembers only each member's newest commands and leaves other members alone", async () => {
		await withSql((sql) => {
			const log = new CommandLog(sql, 3);
			log.remember(record('quiet-1', 'm_quiet'));
			for (let index = 1; index <= 5; index += 1) log.remember(record(`loud-${index}`, 'm_loud', index));
			expect(['loud-1', 'loud-2', 'loud-3', 'loud-4', 'loud-5'].map((id) => log.find(id) !== null)).toEqual([
				false,
				false,
				true,
				true,
				true,
			]);
			expect(log.find('quiet-1')).toMatchObject({ memberId: 'm_quiet' });
		});
	});

	it('forgets remembered commands with their member and on reset', async () => {
		await withSql((sql) => {
			const log = new CommandLog(sql, 3);
			for (const memberId of ['m_a', 'm_b']) log.remember(record(`c-${memberId}`, memberId));
			log.forgetMembers(['m_a']);
			expect(log.find('c-m_a')).toBeNull();
			expect(log.find('c-m_b')).not.toBeNull();
			log.reset();
			expect(log.find('c-m_b')).toBeNull();
		});
	});

	it('loses remembered commands but keeps stored ones across a new instance', async () => {
		await withSql((sql) => {
			const log = new CommandLog(sql, 3);
			log.insert(record('stored', 'm_a', 1), 1);
			log.remember(record('remembered', 'm_a', 2));
			const afterRestart = new CommandLog(sql, 3);
			expect(afterRestart.find('stored')).toMatchObject({ roomSeq: 1 });
			expect(afterRestart.find('remembered')).toBeNull();
		});
	});
});

describe('needsStoredDedupe', () => {
	it('keeps every command but a batch of only stroke begin, append and end in the stored log', () => {
		const table: readonly (readonly [MemberCommand, boolean])[] = [
			[{ type: 'drawing.batch', operations: [begin('a')] }, false],
			[{ type: 'drawing.batch', operations: [append('a', 1, 2)] }, false],
			[{ type: 'drawing.batch', operations: [begin('a'), append('a', 1, 2), end('a', 3), begin('b')] }, false],
			[{ type: 'drawing.batch', operations: [begin('a'), erase('a')] }, true],
			[{ type: 'drawing.batch', operations: [erase('a')] }, true],
			[{ type: 'drawing.batch', operations: [{ type: 'drawing.clear' }] }, true],
			[{ type: 'drawing.batch', operations: [end('a'), { type: 'drawing.undo' }] }, true],
			[{ type: 'drawing.batch', operations: [{ type: 'drawing.redo' }, begin('b')] }, true],
			[{ type: 'guess.submit', text: 'cat' }, true],
			[{ type: 'canvas.sync' }, true],
			[{ type: 'rematch.vote', mode: 'decline' }, true],
			[{ type: 'lobby.ready', ready: true }, true],
		];
		expect(table.map(([command]) => needsStoredDedupe(command))).toEqual(table.map(([, stored]) => stored));
	});
});

describe('display name limit', () => {
	it('is the same in the protocol schema and the game rules', () => {
		expect(MAX_DISPLAY_NAME_CODE_POINTS).toBe(MAX_DISPLAY_NAME_LENGTH);
	});
});

interface ExecutedStatement {
	readonly rowsWrittenAtExec: number;
	readonly cursor: { readonly rowsRead: number; readonly rowsWritten: number; toArray(): unknown[] };
}

function recordingSql(sql: SqlStorage, executed: ExecutedStatement[]): SqlStorage {
	return {
		exec<T extends Record<string, SqlStorageValue>>(query: string, ...bindings: unknown[]): SqlStorageCursor<T> {
			const cursor = sql.exec<T>(query, ...bindings);
			executed.push({ rowsWrittenAtExec: cursor.rowsWritten, cursor });
			return cursor;
		},
		get databaseSize() {
			return sql.databaseSize;
		},
		get Cursor() {
			return sql.Cursor;
		},
		get Statement() {
			return sql.Statement;
		},
	};
}

function totals(days: readonly DayUsage[]): UsageCounts {
	return days.reduce<UsageCounts>((sum, { counts }) => addUsage(sum, counts), NO_USAGE);
}

const DAY_MS = 24 * 60 * 60 * 1000;

describe('meterSql', () => {
	const ROWS = ROWS_WRITTEN_BY_STATEMENT;

	it("counts each statement's rows, which a write has settled as soon as it runs", async () => {
		await withSql((raw) => {
			createUsageSchema(raw);
			const executed: ExecutedStatement[] = [];
			const tally = new UsageTally(0);
			tally.count('doRequest', Date.UTC(2999, 0, 1));
			const sql = meterSql(recordingSql(raw, executed), tally);
			const canvases = new CanvasStore(sql);
			const log = new CommandLog(sql, 1);
			const room = createRoomState({ roomCode: 'UNIT1', nowMs: 1_000, seed: 7 });
			const usageDay: DayUsage = { day: '2999-01-01', counts: { ...NO_USAGE, rowsWritten: 3 } };
			const command = (commandId: string): CommandRecord => ({ commandId, memberId: 'm_a', signature: 'sig', clientSeq: 1, roomSeq: 1 });
			const shapes: readonly (readonly [string, () => void, readonly number[]])[] = [
				['kv upsert of new keys', () => saveRoomState(sql, null, room), Array<number>(6).fill(ROWS.kvUpsertOfNewKey)],
				['kv upsert of stored keys', () => saveRoomState(sql, null, room), Array<number>(6).fill(ROWS.kvUpsertOfStoredKey)],
				[
					'canvas upsert of a new canvas',
					() => {
						canvases.reset('c1', 'A');
						canvases.flush(1);
					},
					[ROWS.canvasUpsertOfNewCanvas, 0],
				],
				[
					'canvas upsert of a stored canvas',
					() => {
						canvases.applyOps('c1', 'A', [begin('s1'), end('s1')]);
						canvases.flush(2);
					},
					[ROWS.canvasUpsertOfStoredCanvas],
				],
				[
					'retired ids of a canvas with none stored',
					() => {
						canvases.applyOps('c1', 'A', [begin('s2'), erase('s2')]);
						canvases.flush(3);
					},
					[ROWS.retiredIdsUpsert],
				],
				[
					'retired ids of a canvas with some stored',
					() => {
						canvases.applyOps('c1', 'A', [begin('s3'), erase('s3')]);
						canvases.flush(4);
					},
					[ROWS.retiredIdsUpsert],
				],
				[
					'canvas upsert beside stored retired ids',
					() => {
						canvases.applyOps('c1', 'A', [begin('s4'), end('s4')]);
						canvases.flush(5);
					},
					[ROWS.canvasUpsertOfStoredCanvas],
				],
				[
					'retired ids deleted by a reset',
					() => {
						canvases.reset('c1', 'A');
						canvases.flush(6);
					},
					[ROWS.canvasUpsertOfStoredCanvas, ROWS.retiredIdsDelete],
				],
				['command insert', () => log.insert(command('c1'), 1), [ROWS.commandInsert, 0]],
				['command insert with prune', () => log.insert(command('c2'), 2), [ROWS.commandInsert, ROWS.commandPrunePerRow]],
				['commands deleted by member', () => log.forgetMembers(['m_a']), [ROWS.deleteByMemberPerRow]],
				['session of a new member', () => replaceMemberSession(sql, 'token-1', 'm_a', 1), [0, ROWS.sessionInsert]],
				['session replaced', () => replaceMemberSession(sql, 'token-2', 'm_a', 2), [ROWS.deleteByMemberPerRow, ROWS.sessionInsert]],
				['sessions deleted by member', () => deleteMemberSessions(sql, ['m_a']), [ROWS.deleteByMemberPerRow]],
				['usage day insert', () => addDayUsage(sql, usageDay), [ROWS.usageDayUpsert]],
				['usage day update', () => addDayUsage(sql, usageDay), [ROWS.usageDayUpsert]],
			];

			for (const [label, work, rowsWritten] of shapes) {
				const first = executed.length;
				work();
				const statements = executed.slice(first);
				expect(
					statements.map((statement) => statement.rowsWrittenAtExec),
					label,
				).toEqual(rowsWritten);
				for (const statement of statements) statement.cursor.toArray();
				expect(
					statements.map((statement) => statement.cursor.rowsWritten),
					label,
				).toEqual(rowsWritten);
			}

			const tallied = totals(tally.pending());
			expect(tallied.rowsWritten).toBe(executed.reduce((sum, statement) => sum + statement.cursor.rowsWritten, 0));
			expect(tallied.rowsRead).toBe(executed.reduce((sum, statement) => sum + statement.cursor.rowsRead, 0));
			expect(tallied.rowsRead).toBeGreaterThan(0);
		});
	});
});

describe('UsageTally', () => {
	const NOON = Date.UTC(2999, 0, 1, 12);
	const MIDNIGHT = Date.UTC(2999, 0, 2);

	it('keeps rows on the day of the event that ran them, across UTC midnight', () => {
		const tally = new UsageTally(0);
		const lateCursor = { rowsRead: 0, rowsWritten: 0 };
		tally.count('socketMessage', MIDNIGHT - 500);
		tally.track(lateCursor);
		lateCursor.rowsRead = 4;
		lateCursor.rowsWritten = 2;
		tally.count('socketMessage', MIDNIGHT + 200);
		tally.track({ rowsRead: 1, rowsWritten: 1 });

		expect(tally.pending()).toEqual([
			{ day: '2999-01-01', counts: { ...NO_USAGE, socketMessages: 1, activeMs: ACTIVE_GAP_CAP_MS, rowsRead: 4, rowsWritten: 2 } },
			{ day: '2999-01-02', counts: { ...NO_USAGE, socketMessages: 1, activeMs: 700, rowsRead: 1, rowsWritten: 1 } },
		]);
	});

	it('settles rows run before any event into the day of the next event', () => {
		const tally = new UsageTally(0);
		tally.track({ rowsRead: 3, rowsWritten: 1 });
		expect(tally.pending()).toEqual([]);
		tally.count('doRequest', MIDNIGHT + 1);
		expect(tally.pending()).toEqual([
			{ day: '2999-01-02', counts: { ...NO_USAGE, doRequests: 1, activeMs: ACTIVE_GAP_CAP_MS, rowsRead: 3, rowsWritten: 1 } },
		]);
	});

	it('adds counts to a given day without moving the day that rows settle into', () => {
		const tally = new UsageTally(15_000);
		tally.track({ rowsRead: 3, rowsWritten: 1 });
		tally.add({ matchesEnded: 1, matchesFinished: 1 }, MIDNIGHT + 1, '2999-01-01');
		tally.track({ rowsRead: 2, rowsWritten: 2 });
		tally.count('doRequest', MIDNIGHT + 2);

		const report = [
			{ day: '2999-01-01', counts: { ...NO_USAGE, matchesEnded: 1, matchesFinished: 1 } },
			{ day: '2999-01-02', counts: { ...NO_USAGE, doRequests: 1, activeMs: ACTIVE_GAP_CAP_MS, rowsRead: 5, rowsWritten: 3 } },
		];
		expect(tally.pending()).toEqual(report);
		expect(tally.takeReport(MIDNIGHT + 14_999)).toEqual([]);
		expect(tally.takeReport(MIDNIGHT + 15_001)).toEqual(report);
	});

	it('adds the gap since the last object event to the active time, capped, and the cap for the first event', () => {
		const tally = new UsageTally(0);
		tally.count('doRequest', NOON);
		tally.count('socketMessage', NOON + 300);
		tally.count('workerRequest', NOON + 400);
		tally.count('socketMessage', NOON + 5_000);
		tally.count('doRequest', NOON + 4_000);

		expect(tally.pending()).toEqual([
			{
				day: '2999-01-01',
				counts: { ...NO_USAGE, doRequests: 2, socketMessages: 2, workerRequests: 1, activeMs: ACTIVE_GAP_CAP_MS + 300 + ACTIVE_GAP_CAP_MS },
			},
		]);
	});

	it('adds no active time for Worker requests', () => {
		const tally = new UsageTally(0);
		for (const atMs of [NOON, NOON + 10, NOON + 5_000]) tally.count('workerRequest', atMs);
		expect(tally.pending()).toEqual([{ day: '2999-01-01', counts: { ...NO_USAGE, workerRequests: 3 } }]);
	});

	it('reports at most once per interval, counted from the first event and then from the last report', () => {
		const tally = new UsageTally(15_000);
		tally.count('doRequest', NOON);
		expect(tally.takeReport(NOON)).toEqual([]);
		expect(tally.takeReport(NOON + 14_999)).toEqual([]);
		expect(tally.takeReport(NOON + 15_000)).toEqual([
			{ day: '2999-01-01', counts: { ...NO_USAGE, doRequests: 1, activeMs: ACTIVE_GAP_CAP_MS } },
		]);
		expect(tally.pending()).toEqual([]);
		expect(tally.takeReport(NOON + 60_000)).toEqual([]);

		tally.count('doRequest', NOON + 70_000);
		expect(tally.takeReport(NOON + 70_000)).toHaveLength(1);
		tally.count('doRequest', NOON + 71_000);
		expect(tally.takeReport(NOON + 84_999)).toEqual([]);
		expect(tally.takeReport(NOON + 85_000)).toHaveLength(1);
	});

	it('starts the report clock at the first event, not when it is made', () => {
		const tally = new UsageTally(15_000);
		tally.count('doRequest', NOON);
		expect(tally.takeReport(NOON + 1)).toEqual([]);
	});

	it('reports at once when forced, but never an empty report', () => {
		const tally = new UsageTally(15_000);
		expect(tally.takeReport(NOON, true)).toEqual([]);
		tally.track({ rowsRead: 0, rowsWritten: 0 });
		tally.add({}, NOON);
		expect(tally.takeReport(NOON, true)).toEqual([]);

		tally.add({ matchesStarted: 1 }, NOON);
		expect(tally.takeReport(NOON, true)).toEqual([{ day: '2999-01-01', counts: { ...NO_USAGE, matchesStarted: 1 } }]);
		expect(tally.takeReport(NOON, true)).toEqual([]);

		tally.count('doRequest', NOON + 1_000);
		expect(tally.takeReport(NOON + 14_999)).toEqual([]);
		expect(tally.takeReport(NOON + 15_000)).toHaveLength(1);
	});
});

describe('summarizeUsage', () => {
	const NOW = Date.UTC(2999, 5, 15, 13, 30);
	const TODAY = '2999-06-15';
	const SPENT_BY_A_MATCH = ['rowsWritten', 'rowsRead', 'doRequests', 'socketMessages', 'workerRequests', 'activeMs'] as const;

	function onDay(daysFromToday: number, counts: Partial<UsageCounts>): DayUsage {
		return { day: utcDay(NOW + daysFromToday * DAY_MS), counts: { ...NO_USAGE, ...counts } };
	}

	function spentBy(matches: number, shareOfFallback: number): Partial<UsageCounts> {
		const spent: Partial<Record<keyof UsageCounts, number>> = {};
		for (const name of SPENT_BY_A_MATCH) spent[name] = Math.round(matches * shareOfFallback * FALLBACK_MATCH_USAGE[name]);
		return spent;
	}

	function finished(matches: number, shareOfFallback = 1): Partial<UsageCounts> {
		return { ...spentBy(matches, shareOfFallback), matchesStarted: matches, matchesEnded: matches, matchesFinished: matches };
	}

	function cheapBotStarts(matches: number): Partial<UsageCounts> {
		return {
			matchesStarted: matches,
			matchesEnded: matches,
			doRequests: 4 * matches,
			socketMessages: 6 * matches,
			rowsWritten: 81 * matches,
			rowsRead: 33 * matches,
			activeMs: 1_200 * matches,
			workerRequests: 3 * matches,
		};
	}

	it(`assumes ${FALLBACK_WEIGHT} fallback matches before any match finishes`, () => {
		const summary = summarizeUsage([], NOW);

		expect(usageTodaySchema.parse(summary)).toEqual(summary);
		expect(summary).toMatchObject({
			day: TODAY,
			matchesLeft: 8,
			limitedBy: 'doRequests',
			matchesToday: 0,
			matchesMeasured: 0,
			socketMessages: 0,
			socketMessagesPerRequest: SOCKET_MESSAGES_PER_FREE_REQUEST,
		});
		expect(summary.used).toEqual({ rowsWritten: 0, rowsRead: 0, doRequests: 0, workerRequests: 0, gbSeconds: 0 });
		expect(summary.limits).toEqual(FREE_PLAN_DAILY_LIMITS);
		expect(summary.perMatch).toEqual({
			rowsWritten: 4_500,
			rowsRead: 50_000,
			doRequests: 250 + 12_100,
			workerRequests: 150,
			gbSeconds: (FALLBACK_MATCH_USAGE.activeMs / 1000) * GB_PER_ACTIVE_OBJECT,
		});
	});

	it('moves toward the finished matches as they add up', () => {
		const measured = (matches: number) => [
			onDay(-3, {
				matchesStarted: matches - 1,
				matchesEnded: matches - 1,
				matchesFinished: matches - 1,
				rowsWritten: (matches - 1) * 3_000,
			}),
			onDay(0, { matchesStarted: 1, matchesEnded: 1, matchesFinished: 1, rowsWritten: 3_000 }),
		];

		expect(summarizeUsage(measured(9), NOW).perMatch.rowsWritten).toBe((9 * 3_000 + FALLBACK_WEIGHT * 4_500) / (9 + FALLBACK_WEIGHT));
		const many = summarizeUsage(measured(99), NOW);
		expect(many.perMatch.rowsWritten).toBe((99 * 3_000 + FALLBACK_WEIGHT * 4_500) / (99 + FALLBACK_WEIGHT));
		expect(many).toMatchObject({ matchesMeasured: 99, matchesToday: 1 });
		expect(many.used.rowsWritten).toBe(3_000);
	});

	it('measures only finished matches, and reports the matches started today', () => {
		const summary = summarizeUsage(
			[
				onDay(-1, { matchesStarted: 4, matchesEnded: 4, matchesFinished: 3 }),
				onDay(0, { matchesStarted: 6, matchesEnded: 2, matchesFinished: 1 }),
			],
			NOW,
		);

		expect(summary).toMatchObject({ matchesMeasured: 4, matchesToday: 6 });
	});

	it(`counts only the last ${USAGE_WINDOW_DAYS} days up to today`, () => {
		const summary = summarizeUsage(
			[
				onDay(-USAGE_WINDOW_DAYS, finished(100, 0)),
				onDay(1 - USAGE_WINDOW_DAYS, finished(2, 0)),
				onDay(0, { ...finished(1, 0), rowsWritten: 10 }),
				onDay(0, { ...finished(1, 0), rowsWritten: 5 }),
				onDay(1, { ...finished(50, 0), rowsWritten: 90_000 }),
			],
			NOW,
		);

		expect(summary).toMatchObject({ matchesMeasured: 4, matchesToday: 2 });
		expect(summary.used.rowsWritten).toBe(15);
	});

	it('names the tightest limit, breaks ties in limit order, and never goes below zero', () => {
		const rowsNearlyUsedUp = summarizeUsage([onDay(0, { rowsWritten: 99_000 })], NOW);
		expect(rowsNearlyUsedUp).toMatchObject({ matchesLeft: 0, limitedBy: 'rowsWritten' });

		const overTheLimit = summarizeUsage([onDay(0, { rowsWritten: 250_000, doRequests: 1 })], NOW);
		expect(overTheLimit).toMatchObject({ matchesLeft: 0, limitedBy: 'rowsWritten' });
		expect(usageTodaySchema.safeParse(overTheLimit).success).toBe(true);

		const tied = summarizeUsage([onDay(0, { doRequests: 100_000, activeMs: 13_000_000 / GB_PER_ACTIVE_OBJECT })], NOW);
		expect(tied).toMatchObject({ matchesLeft: 0, limitedBy: 'doRequests' });
		expect(USAGE_LIMIT_NAMES.indexOf('doRequests')).toBeLessThan(USAGE_LIMIT_NAMES.indexOf('gbSeconds'));

		const liveAndOverTheLimit = summarizeUsage([onDay(0, { rowsWritten: 250_000, matchesStarted: 30 })], NOW);
		expect(liveAndOverTheLimit).toMatchObject({ matchesLeft: 0, limitedBy: 'rowsWritten' });
		expect(usageTodaySchema.safeParse(liveAndOverTheLimit).success).toBe(true);
	});

	it('counts socket messages as requests at the free-plan ratio, and at 20 to 1', () => {
		expect(SOCKET_MESSAGES_PER_FREE_REQUEST).toBe(1);
		const today = [onDay(0, { doRequests: 100, socketMessages: 2_000 })];
		const blendedRequests = (100 + FALLBACK_WEIGHT * 250) / FALLBACK_WEIGHT;
		const blendedMessages = (2_000 + FALLBACK_WEIGHT * 12_100) / FALLBACK_WEIGHT;

		const oneToOne = summarizeUsage(today, NOW);
		expect(oneToOne).toMatchObject({ socketMessages: 2_000, socketMessagesPerRequest: 1 });
		expect(oneToOne.used.doRequests).toBe(2_100);
		expect(oneToOne.perMatch.doRequests).toBe(blendedRequests + Math.ceil(blendedMessages));

		const twentyToOne = summarizeUsage(today, NOW, 20);
		expect(twentyToOne).toMatchObject({ socketMessages: 2_000, socketMessagesPerRequest: 20, limitedBy: 'rowsWritten' });
		expect(twentyToOne.used.doRequests).toBe(100 + 100);
		expect(twentyToOne.perMatch.doRequests).toBe(blendedRequests + Math.ceil(blendedMessages / 20));
	});

	it('resets at the next UTC midnight', () => {
		expect(summarizeUsage([], NOW).resetsAtMs).toBe(Date.UTC(2999, 5, 16));
		expect(summarizeUsage([], Date.UTC(2999, 5, 16)).resetsAtMs).toBe(Date.UTC(2999, 5, 17));
		expect(summarizeUsage([], Date.UTC(2999, 5, 16) - 1).day).toBe(TODAY);
	});

	it('never estimates a match below half the fallback, however cheap the finished ones were', () => {
		expect(PER_MATCH_FLOOR_OF_FALLBACK).toBe(0.5);
		const idle = summarizeUsage([], NOW);
		const summary = summarizeUsage([onDay(-1, finished(500, 0))], NOW);

		expect(summary.perMatch).toEqual({
			rowsWritten: 2_250,
			rowsRead: 25_000,
			doRequests: 125 + 6_050,
			workerRequests: 75,
			gbSeconds: (375_000 / 1000) * GB_PER_ACTIVE_OBJECT,
		});
		expect(summary.matchesLeft).toBe(16);
		expect(summary.matchesLeft).toBeLessThanOrEqual(idle.matchesLeft / PER_MATCH_FLOOR_OF_FALLBACK);
		expect(usageTodaySchema.parse(summary)).toEqual(summary);
	});

	it('never raises matchesLeft above the idle number when a match starts', () => {
		const histories: readonly (readonly DayUsage[])[] = [
			[],
			[onDay(-2, finished(18))],
			[onDay(-2, finished(6)), onDay(0, finished(2))],
			[onDay(-1, finished(30, 0.6)), onDay(0, finished(3, 0.6))],
		];
		for (const history of histories) {
			const idle = summarizeUsage(history, NOW).matchesLeft;
			for (const started of [{ matchesStarted: 1 }, { matchesStarted: 1, doRequests: 25 }, { matchesStarted: 1, ...spentBy(1, 0.3) }]) {
				const summary = summarizeUsage([...history, onDay(0, started)], NOW);
				expect(summary.matchesLeft, JSON.stringify({ history, started })).toBeLessThan(idle);
				expect(summary.matchesLeft, JSON.stringify({ history, started })).toBeGreaterThanOrEqual(idle - 2);
			}
		}
	});

	it('sets aside one match for each live match', () => {
		const history = [onDay(-1, finished(6)), onDay(0, finished(1))];
		const idle = summarizeUsage(history, NOW).matchesLeft;
		expect(idle).toBe(7);

		for (const live of [1, 2, 3]) {
			expect(summarizeUsage([...history, onDay(0, { matchesStarted: live })], NOW).matchesLeft).toBe(idle - live);
			const underway = summarizeUsage([...history, onDay(0, { matchesStarted: live, ...spentBy(live, 0.1) })], NOW).matchesLeft;
			expect(underway).toBeLessThanOrEqual(idle - live);
			expect(underway).toBeGreaterThanOrEqual(idle - live - 1);
		}

		const steadyWeek = [onDay(-3, finished(18)), onDay(0, finished(2)), onDay(0, { matchesStarted: 3, ...spentBy(3, 0.1) })];
		expect(summarizeUsage(steadyWeek, NOW).matchesLeft).toBe(2);
	});

	it('lets live matches set aside at most half of what is left, so idle matches cannot pin the line at 0', () => {
		expect(LIVE_MATCHES_RESERVE_AT_MOST).toBe(0.5);
		const idle = summarizeUsage([], NOW).matchesLeft;
		expect(idle).toBe(8);
		for (const live of [4, 8, 30, 1_000]) {
			const summary = summarizeUsage([onDay(0, { matchesStarted: live })], NOW);
			expect(summary, `${live} live`).toMatchObject({ matchesLeft: 4, limitedBy: 'doRequests' });
			expect(usageTodaySchema.safeParse(summary).success).toBe(true);
		}

		const history = [onDay(-1, finished(6)), onDay(0, finished(1))];
		expect(summarizeUsage(history, NOW).matchesLeft).toBe(7);
		expect(summarizeUsage([...history, onDay(0, { matchesStarted: 3 })], NOW).matchesLeft).toBe(4);
		for (const live of [4, 100]) {
			expect(summarizeUsage([...history, onDay(0, { matchesStarted: live })], NOW).matchesLeft, `${live} live`).toBe(3);
		}

		const oneLeft = [onDay(0, finished(7))];
		expect(summarizeUsage(oneLeft, NOW).matchesLeft).toBe(1);
		expect(summarizeUsage([...oneLeft, onDay(0, { matchesStarted: 50 })], NOW).matchesLeft).toBe(0);
	});

	it('does not reserve abandoned or ended matches as live, and never reserves fewer than none', () => {
		const history = [onDay(-1, finished(6)), onDay(0, finished(1))];
		const idle = summarizeUsage(history, NOW).matchesLeft;

		expect(summarizeUsage([...history, onDay(0, { matchesStarted: 5, matchesEnded: 5 })], NOW).matchesLeft).toBe(idle);
		expect(summarizeUsage([...history, onDay(0, { matchesStarted: 5, matchesEnded: 2 })], NOW).matchesLeft).toBe(idle - 3);
		expect(summarizeUsage([...history, onDay(0, { matchesEnded: 4 })], NOW).matchesLeft).toBe(idle);
	});

	it('does not let 300 cheap abandoned bot starts raise matchesLeft', () => {
		const history = [onDay(0, finished(5))];
		const idle = summarizeUsage(history, NOW);
		expect(idle.matchesLeft).toBe(3);

		for (const day of [-1, 0]) {
			for (const starts of [50, 300]) {
				const summary = summarizeUsage([...history, onDay(day, cheapBotStarts(starts))], NOW);
				expect(summary.matchesLeft, `${starts} starts on day ${day}`).toBeLessThanOrEqual(idle.matchesLeft);
				expect(summary.matchesMeasured).toBe(5);
				for (const name of USAGE_LIMIT_NAMES) expect(summary.perMatch[name], name).toBeGreaterThanOrEqual(idle.perMatch[name]);
			}
		}
	});

	it('stays steady on day 1 while the first match runs and finishes', () => {
		const idle = summarizeUsage([], NOW).matchesLeft;
		expect(idle).toBe(8);

		const underway = [{ doRequests: 25 }, spentBy(1, 0.1), spentBy(1, 0.5), spentBy(1, 0.9)];
		for (const spent of underway) {
			expect(summarizeUsage([onDay(0, { matchesStarted: 1, ...spent })], NOW).matchesLeft, JSON.stringify(spent)).toBeLessThan(idle);
		}
		expect(summarizeUsage([onDay(0, finished(1))], NOW).matchesLeft).toBe(idle - 1);
		expect(summarizeUsage([onDay(0, finished(1, 0.5))], NOW).matchesLeft).toBeLessThanOrEqual(idle);
		expect(summarizeUsage([onDay(0, finished(1, 0.25))], NOW).matchesLeft).toBeLessThanOrEqual(idle + 1);
	});
});

describe('rowsWrittenByDeletingRoom', () => {
	it('counts every stored row once for the row and once for each of its indexes, and writes nothing', async () => {
		await withSql((raw) => {
			const indexes = raw
				.exec<{ table_name: string; total: number }>(
					`SELECT tables.name AS table_name, COUNT(indexes.name) AS total FROM sqlite_master AS tables
					 LEFT JOIN sqlite_master AS indexes ON indexes.type = 'index' AND indexes.tbl_name = tables.name
					 WHERE tables.type = 'table' GROUP BY tables.name`,
				)
				.toArray();
			expect(Object.fromEntries(indexes.map((row) => [row.table_name, row.total]))).toEqual(ROOM_TABLE_INDEXES);

			saveRoomState(raw, null, createRoomState({ roomCode: 'UNIT1', nowMs: 1_000, seed: 7 }));
			for (const memberId of ['m_a', 'm_b']) replaceMemberSession(raw, `token-${memberId}`, memberId, 1);
			const canvases = new CanvasStore(raw);
			for (const canvasId of ['c1', 'c2', 'c3']) canvases.reset(canvasId, 'A');
			canvases.flush(1);
			for (const canvasId of ['c1', 'c2']) canvases.applyOps(canvasId, 'A', [begin(`s-${canvasId}`), erase(`s-${canvasId}`)]);
			canvases.flush(2);
			const log = new CommandLog(raw);
			for (const commandId of ['k1', 'k2', 'k3', 'k4']) {
				log.insert({ commandId, memberId: 'm_a', signature: 'sig', clientSeq: 1, roomSeq: 1 }, 1);
			}

			const tally = new UsageTally(0);
			tally.count('doRequest', Date.UTC(2999, 0, 1));
			expect(rowsWrittenByDeletingRoom(meterSql(raw, tally))).toBe(6 * 2 + 2 * 3 + 3 * 2 + 2 * 1 + 4 * 3);
			expect(totals(tally.pending()).rowsWritten).toBe(0);
		});
	});
});
