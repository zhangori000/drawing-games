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

/**
 * One line of visible text. Invisible format characters (zero-width spaces
 * and joiners, the soft hyphen) are removed rather than turned into spaces,
 * so "fu\u200Bck" cannot slip past the word filter as two harmless pieces.
 */
function oneLine(raw: string): string {
	return raw
		.replace(/\p{Cf}/gu, '')
		.replace(/\p{Cc}/gu, ' ')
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

/**
 * The most characters of a pack kept for search. Title, description, topics
 * and maker always fit (about 370 characters at most); words fill the rest in
 * order and stop at the first one that does not fit, so a 300-word pack does
 * not make every search read 10 KB of text.
 */
export const MAX_SEARCH_TEXT_LENGTH = 1000;

export function searchTextOf(pack: Pick<CleanPack, 'title' | 'description' | 'topics' | 'words'>, maker: string | null): string {
	const head = [pack.title, pack.description, pack.topics.join(' '), maker ?? ''].filter((part) => part.length > 0).join(' ');
	let text = head.toLowerCase();
	for (const word of pack.words) {
		const next = `${text} ${word.term.toLowerCase()}`;
		if (next.length > MAX_SEARCH_TEXT_LENGTH) break;
		text = next;
	}
	return text;
}

export function cleanQuery(raw: string | null): string {
	return capped(oneLine(raw ?? '').toLowerCase(), COMMUNITY_LIMITS.maxQueryLength);
}

/**
 * Cloudflare's SQLite-backed Durable Objects refuse a LIKE pattern over 50
 * bytes. The local test runtime does not, so only this cap keeps a long
 * search from failing in production (live-data review finding F3).
 */
export const MAX_LIKE_PATTERN_BYTES = 50;

/**
 * Escapes a search so `%` and `_` typed by a player match themselves, and
 * keeps the whole pattern within MAX_LIKE_PATTERN_BYTES of UTF-8. A longer
 * search is cut between characters, never inside one or inside an escape, so
 * it still finds packs that contain its start.
 */
export function likePattern(query: string): string {
	const encoder = new TextEncoder();
	let pattern = '';
	let bytes = 2;
	for (const character of query) {
		const piece = character === '\\' || character === '%' || character === '_' ? `\\${character}` : character;
		const size = encoder.encode(piece).length;
		if (bytes + size > MAX_LIKE_PATTERN_BYTES) break;
		pattern += piece;
		bytes += size;
	}
	return `%${pattern}%`;
}
