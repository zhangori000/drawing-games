import {
	COMMUNITY_LIMITS,
	COMMUNITY_TOPICS,
	type CommunityPackDraft,
	type CommunityTopic,
	type CommunityWord,
} from '@drawing-games/protocol';
import { cleanCustomDefinition, createSameWordSet } from '@drawing-games/word-bank';

import { findUnkindWord } from '../moderation';

export interface CleanPack {
	readonly title: string;
	readonly description: string;
	readonly topics: readonly CommunityTopic[];
	readonly kidFriendly: boolean;
	readonly showName: boolean;
	readonly words: readonly CommunityWord[];
}

export type CleanPackResult =
	| { readonly ok: true; readonly pack: CleanPack }
	| { readonly ok: false; readonly code: 'TITLE' | 'WORDS' | 'UNKIND' | 'TOO_LARGE'; readonly message: string };

function oneLine(raw: string): string {
	return raw
		.replace(/[\p{Cc}\p{Cf}]/gu, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

function capped(text: string, max: number): string {
	const characters = Array.from(text);
	return characters.length <= max ? text : characters.slice(0, max).join('').trimEnd();
}

function cleanTerm(raw: string): string | null {
	const term = oneLine(raw.replace(/\|/g, ' '));
	const length = Array.from(term).length;
	return length >= COMMUNITY_LIMITS.minTermLength && length <= COMMUNITY_LIMITS.maxTermLength ? term : null;
}

export function cleanWords(raw: readonly CommunityWord[]): CommunityWord[] {
	const seen = createSameWordSet();
	const words: CommunityWord[] = [];
	for (const entry of raw) {
		const term = cleanTerm(entry.term);
		if (term === null || seen.has(term)) continue;
		seen.add(term);
		words.push({ term, definition: entry.definition === null ? null : cleanCustomDefinition(entry.definition) });
		if (words.length >= COMMUNITY_LIMITS.maxWords) break;
	}
	return words;
}

/**
 * Turns what a player sent into what may go in the public library, or says in
 * plain words why it cannot. Nothing a client sends is stored as it came.
 */
export function cleanPackDraft(draft: CommunityPackDraft): CleanPackResult {
	const title = capped(oneLine(draft.title), COMMUNITY_LIMITS.maxTitleLength);
	if (Array.from(title).length < COMMUNITY_LIMITS.minTitleLength) {
		return { ok: false, code: 'TITLE', message: `Give the pack a title of at least ${COMMUNITY_LIMITS.minTitleLength} characters.` };
	}
	const description = capped(oneLine(draft.description), COMMUNITY_LIMITS.maxDescriptionLength);
	const words = cleanWords(draft.words);
	if (words.length < COMMUNITY_LIMITS.minWords) {
		return { ok: false, code: 'WORDS', message: `A shared pack needs at least ${COMMUNITY_LIMITS.minWords} words.` };
	}
	const unkind = findUnkindWord([title, description, ...words.flatMap((word) => [word.term, word.definition ?? ''])]);
	if (unkind !== null) {
		return { ok: false, code: 'UNKIND', message: `“${unkind}” can’t go in a shared pack. Take it out and try again.` };
	}
	const topics = COMMUNITY_TOPICS.filter((topic) => draft.topics.includes(topic)).slice(0, COMMUNITY_LIMITS.maxTopics);
	const pack: CleanPack = { title, description, topics, kidFriendly: draft.kidFriendly, showName: draft.showName, words };
	if (new TextEncoder().encode(JSON.stringify(words)).byteLength > COMMUNITY_LIMITS.maxPackBytes) {
		return { ok: false, code: 'TOO_LARGE', message: 'This pack is too large to share. Shorten some definitions.' };
	}
	return { ok: true, pack };
}

export function searchTextOf(pack: Pick<CleanPack, 'title' | 'description' | 'topics' | 'words'>): string {
	return [pack.title, pack.description, pack.topics.join(' '), pack.words.map((word) => word.term).join(' ')].join(' ').toLowerCase();
}

export function cleanQuery(raw: string | null): string {
	return capped(oneLine(raw ?? '').toLowerCase(), COMMUNITY_LIMITS.maxQueryLength);
}

/** Escapes a search so `%` and `_` typed by a player match themselves. */
export function likePattern(query: string): string {
	return `%${query.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
}
