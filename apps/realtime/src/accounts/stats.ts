import {
	EMPTY_ACCOUNT_STATS,
	WORD_MEMORY_LIMITS,
	type AccountStats,
	type MatchSummaryRecord,
	type PlayerWordMemory,
	type WordHistoryRole,
} from '@drawing-games/game-core';

function minNullable(a: number | null, b: number | null): number | null {
	if (a === null) return b;
	if (b === null) return a;
	return Math.min(a, b);
}

export function foldMatchIntoStats(stats: AccountStats, summary: MatchSummaryRecord): AccountStats {
	const match = summary.stats;
	return {
		matchesPlayed: stats.matchesPlayed + 1,
		wins: stats.wins + (summary.result === 'win' ? 1 : 0),
		losses: stats.losses + (summary.result === 'loss' ? 1 : 0),
		ties: stats.ties + (summary.result === 'tie' ? 1 : 0),
		roundsDrawn: stats.roundsDrawn + match.roundsDrawn,
		drawingsSolved: stats.drawingsSolved + match.drawingsSolved,
		drawerSolveMsTotal: stats.drawerSolveMsTotal + match.drawerSolveMsTotal,
		guessesSubmitted: stats.guessesSubmitted + match.guessesSubmitted,
		correctGuesses: stats.correctGuesses + match.correctGuesses,
		closeGuesses: stats.closeGuesses + match.closeGuesses,
		timeToCorrectMsTotal: stats.timeToCorrectMsTotal + match.timeToCorrectMsTotal,
		fastestCorrectMs: minNullable(stats.fastestCorrectMs, match.fastestCorrectMs),
		hardWordsSolved: stats.hardWordsSolved + match.hardWordsSolved,
		pointsWon: stats.pointsWon + match.pointsWon,
		showdownCardsDrawn: stats.showdownCardsDrawn + match.showdownCardsDrawn,
		showdownCardsGuessed: stats.showdownCardsGuessed + match.showdownCardsGuessed,
		distinctWordsDrawn: stats.distinctWordsDrawn,
	};
}

export function parseStoredStats(json: string): AccountStats {
	let stored: unknown;
	try {
		stored = JSON.parse(json);
	} catch {
		return EMPTY_ACCOUNT_STATS;
	}
	if (typeof stored !== 'object' || stored === null) return EMPTY_ACCOUNT_STATS;
	const merged: Record<string, number | null> = { ...EMPTY_ACCOUNT_STATS };
	for (const key of Object.keys(EMPTY_ACCOUNT_STATS)) {
		const value: unknown = Reflect.get(stored, key);
		if (typeof value === 'number' && Number.isFinite(value)) merged[key] = value;
	}
	return merged as unknown as AccountStats;
}

const AVOID_ROLES: ReadonlySet<WordHistoryRole> = new Set<WordHistoryRole>(['drew', 'seen-report']);

export interface WordRoleEntry {
	readonly wordId: string;
	readonly role: WordHistoryRole;
}

export function deriveWordMemory(avoidNewestFirst: readonly string[], eventsNewestFirst: readonly WordRoleEntry[]): PlayerWordMemory {
	const avoid = [...new Set(avoidNewestFirst)].slice(0, WORD_MEMORY_LIMITS.avoid);
	const soft = new Set<string>();
	for (const { wordId, role } of eventsNewestFirst) {
		if (soft.size >= WORD_MEMORY_LIMITS.soft) break;
		if (!AVOID_ROLES.has(role)) soft.add(wordId);
	}
	return { avoid, soft: [...soft] };
}
