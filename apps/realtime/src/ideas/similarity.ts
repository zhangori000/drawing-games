import type { IdeaMatchStrength } from '@drawing-games/protocol';

/**
 * How alike two ideas read, from plain word overlap. No model and no service:
 * the same score feeds "Looks like these" while someone types an idea and the
 * developer's merge suggestions.
 */

/** A draft and an idea this alike are shown under "Looks like these". */
export const LOOKS_ALIKE_SCORE = 0.15;
/** Two posted ideas this alike are suggested to the developer as a merge. */
export const MERGE_SUGGESTION_SCORE = 0.33;
const LIKELY_SCORE = 0.45;
const STRONG_SCORE = 0.6;

const WORDS_A_SHORT_TEXT_IS_COUNTED_AS_HAVING = 3;
const WHOLE_TEXT_OVERLAP_WEIGHT = 0.5;
const SHORTER_TEXT_COVERED_WEIGHT = 0.3;
const TITLE_OVERLAP_WEIGHT = 0.2;

const STOP_WORDS = new Set(
	(
		'a about after again all also am an and any are as at be because been before being but by can could did do does doing done down ' +
		'each even every few for from get gets got had has have having he her here him his how i if in into is it its just let lets like ' +
		'make makes many me might more most much my need needs new no not now of off on one only or other our out over please really same ' +
		'she should so some such than that the their them then there these they thing things this those to too up us use very want wants ' +
		'was way we were what when where which while who why will with would you your ' +
		// Words nearly every idea on this board uses, so they say nothing about which idea it is.
		'add app draw dual game idea option play player'
	).split(' '),
);

export interface IdeaWords {
	readonly title: ReadonlySet<string>;
	readonly all: ReadonlySet<string>;
}

function stem(word: string): string {
	if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
	if (word.length > 5 && word.endsWith('ing')) return word.slice(0, -3);
	if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
	return word;
}

export function wordsOf(text: string): string[] {
	return text
		.normalize('NFKD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.split(/[^\p{L}\p{N}]+/u)
		.filter((word) => word.length > 1)
		.map(stem)
		.filter((word) => !STOP_WORDS.has(word));
}

export function ideaWords(title: string, details: string): IdeaWords {
	const titleWords = new Set(wordsOf(title));
	return { title: titleWords, all: new Set([...titleWords, ...wordsOf(details)]) };
}

function shared(left: ReadonlySet<string>, right: ReadonlySet<string>): number {
	const [small, large] = left.size <= right.size ? [left, right] : [right, left];
	let count = 0;
	for (const word of small) if (large.has(word)) count += 1;
	return count;
}

function jaccard(left: ReadonlySet<string>, right: ReadonlySet<string>): number {
	const both = shared(left, right);
	const either = left.size + right.size - both;
	return either === 0 ? 0 : both / either;
}

/**
 * 0 (nothing in common) to 1 (the same words). Mostly the share of words the
 * two texts have in common, plus how much of the shorter text the longer one
 * covers (so a three-word draft can match a long idea), plus a little extra
 * when the titles themselves overlap.
 */
export function similarity(left: IdeaWords, right: IdeaWords): number {
	const both = shared(left.all, right.all);
	if (both === 0) return 0;
	const shorter = Math.max(Math.min(left.all.size, right.all.size), WORDS_A_SHORT_TEXT_IS_COUNTED_AS_HAVING);
	const score =
		WHOLE_TEXT_OVERLAP_WEIGHT * jaccard(left.all, right.all) +
		SHORTER_TEXT_COVERED_WEIGHT * (both / shorter) +
		TITLE_OVERLAP_WEIGHT * jaccard(left.title, right.title);
	return Math.min(1, Math.round(score * 1000) / 1000);
}

export function matchStrength(score: number): IdeaMatchStrength {
	if (score >= STRONG_SCORE) return 'strong';
	return score >= LIKELY_SCORE ? 'likely' : 'maybe';
}

export interface ScoredPair {
	readonly a: string;
	readonly b: string;
	readonly score: number;
}

export function pairKey(a: string, b: string): string {
	return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/**
 * Every pair of ideas at or above the merge score, best first. Only ideas that
 * share a word are compared, so the work grows with overlap, not with the
 * square of the board.
 */
export function suggestPairs(ideas: ReadonlyMap<string, IdeaWords>, apart: ReadonlySet<string>): ScoredPair[] {
	const idsByWord = new Map<string, string[]>();
	for (const [id, words] of ideas) {
		for (const word of words.all) {
			const ids = idsByWord.get(word);
			if (ids) ids.push(id);
			else idsByWord.set(word, [id]);
		}
	}
	const seen = new Set<string>();
	const pairs: ScoredPair[] = [];
	for (const ids of idsByWord.values()) {
		for (let left = 0; left < ids.length; left += 1) {
			for (let right = left + 1; right < ids.length; right += 1) {
				const a = ids[left] as string;
				const b = ids[right] as string;
				const key = pairKey(a, b);
				if (seen.has(key)) continue;
				seen.add(key);
				if (apart.has(key)) continue;
				const score = similarity(ideas.get(a) as IdeaWords, ideas.get(b) as IdeaWords);
				if (score >= MERGE_SUGGESTION_SCORE) pairs.push(a < b ? { a, b, score } : { a: b, b: a, score });
			}
		}
	}
	return pairs.sort((x, y) => y.score - x.score || (x.a < y.a ? -1 : x.a > y.a ? 1 : x.b < y.b ? -1 : 1));
}
