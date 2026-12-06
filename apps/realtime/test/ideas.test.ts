import {
	IDEA_LIMITS,
	ideaCommentListSchema,
	ideaCommentSchema,
	ideaLikeSchema,
	ideaListSchema,
	ideaLookupSchema,
	ideaMergeResultSchema,
	ideaSchema,
	ideaSimilarListSchema,
	ideaSuggestionListSchema,
	type Idea,
	type IdeaComment,
	type IdeaPage,
	type IdeaSuggestion,
	type IdeaTopic,
} from '@drawing-games/protocol';
import { describe, expect, it } from 'vitest';

import { CLIENT_RATE_LIMITS } from '../src/client-limits';
import {
	LOOKS_ALIKE_SCORE,
	MERGE_SUGGESTION_SCORE,
	ideaWords,
	matchStrength,
	similarity,
	suggestPairs,
	wordsOf,
} from '../src/ideas/similarity';
import { signup, uniqueUsername } from './accounts/helpers';
import { uniqueAddress } from './community/helpers';
import { fetchWorker } from './room/harness';
import { WEB_APP_ORIGIN } from './web-origin';

const ADMIN_KEY = 'admin-key-used-only-by-the-realtime-tests';

function randomLetters(length: number): string {
	return Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) => 'bcdfghjklmnpqrstvwxz'[byte % 20]).join('');
}

function newId(): string {
	return `t_${crypto.randomUUID().replace(/-/g, '').slice(0, 18)}`;
}

function newDevice(): string {
	return `device_${crypto.randomUUID().replace(/-/g, '')}`;
}

/** A made-up word no other test uses, so ideas from other tests never look alike. */
function madeUpWord(): string {
	return `zq${randomLetters(10)}`;
}

interface CallOptions {
	readonly device?: string;
	readonly body?: unknown;
	readonly admin?: boolean;
	readonly token?: string;
	readonly address?: string;
	readonly origin?: string;
}

/**
 * Each call comes from its own made-up address unless a test names one, so
 * the per-network caps and rankings act like the per-browser ones did before
 * networks counted. Tests about networks pass `address`.
 */
function call(method: string, path: string, options: CallOptions = {}): Promise<Response> {
	const headers = new Headers();
	if (options.origin !== undefined) headers.set('Origin', options.origin);
	if (options.device !== undefined) headers.set('X-Device', options.device);
	if (options.admin) headers.set('Authorization', `Bearer ${ADMIN_KEY}`);
	if (options.token !== undefined) headers.set('Authorization', `Bearer ${options.token}`);
	headers.set('CF-Connecting-IP', options.address ?? uniqueAddress());
	if (options.body !== undefined) headers.set('Content-Type', 'application/json');
	return fetchWorker(path, { method, headers, body: options.body === undefined ? undefined : JSON.stringify(options.body) });
}

interface DraftOptions {
	readonly title?: string;
	readonly details?: string;
	readonly topic?: IdeaTopic;
	readonly id?: string;
}

function draftOf(options: DraftOptions = {}) {
	return {
		id: options.id ?? newId(),
		title: options.title ?? `${madeUpWord()} ${madeUpWord()}`,
		details: options.details ?? '',
		topic: options.topic ?? 'other',
		showName: false,
	};
}

async function postIdea(device: string, options: DraftOptions = {}): Promise<Idea> {
	const response = await call('POST', '/ideas', { device, body: draftOf(options) });
	expect(response.status).toBe(201);
	return ideaSchema.parse(await response.json());
}

async function like(id: string, device: string, liked = true) {
	const response = await call('PUT', `/ideas/${id}/like`, { device, body: { liked } });
	expect(response.status).toBe(200);
	return ideaLikeSchema.parse(await response.json());
}

async function comment(ideaId: string, device: string, text: string): Promise<IdeaComment> {
	const response = await call('POST', `/ideas/${ideaId}/comments`, { device, body: { id: newId(), text, showName: false } });
	expect(response.status).toBe(201);
	return ideaCommentSchema.parse(await response.json());
}

async function lookup(id: string, options: CallOptions = {}) {
	const response = await call('GET', `/ideas/${id}`, options);
	expect(response.status).toBe(200);
	return ideaLookupSchema.parse(await response.json());
}

async function page(id: string, options: CallOptions = {}): Promise<IdeaPage> {
	const found = await lookup(id, options);
	if ('movedTo' in found) throw new Error(`Idea ${id} was merged into ${found.movedTo}`);
	return found;
}

async function listed(query: string, options: CallOptions = {}) {
	const response = await call('GET', `/ideas?${query}`, options);
	expect(response.status).toBe(200);
	return ideaListSchema.parse(await response.json());
}

async function merge(a: string, b: string) {
	const response = await call('POST', '/ideas/admin/merge', { admin: true, body: { a, b } });
	expect(response.status).toBe(200);
	return ideaMergeResultSchema.parse(await response.json());
}

async function unmerge(id: string): Promise<void> {
	const response = await call('POST', '/ideas/admin/unmerge', { admin: true, body: { id } });
	expect(response.status).toBe(200);
}

async function suggestionsFor(ids: readonly string[]): Promise<IdeaSuggestion[]> {
	const found: IdeaSuggestion[] = [];
	for (let offset: number | null = 0; offset !== null;) {
		const response = await call('GET', `/ideas/admin/suggestions?offset=${offset}`, { admin: true });
		expect(response.status).toBe(200);
		const list = ideaSuggestionListSchema.parse(await response.json());
		found.push(...list.pairs.filter((pair) => ids.includes(pair.keep.id) && ids.includes(pair.merge.id)));
		offset = list.nextOffset;
	}
	return found;
}

async function errorCode(response: Response): Promise<string> {
	return ((await response.json()) as { code: string }).code;
}

describe('idea similarity', () => {
	const fill = ideaWords('A fill bucket', 'Coloring in a big shape takes forever with the pen.');
	const paint = ideaWords('Paint bucket tool', 'Tap inside a shape to fill it with one color.');
	const voice = ideaWords('Team voice chat', "Talking is faster than typing guesses when we're all on phones.");

	it('drops filler words and folds plurals and -ing endings', () => {
		expect(wordsOf('Please add MORE words to the game!')).toEqual(['word']);
		expect(wordsOf('Coloring big shapes')).toEqual(['color', 'big', 'shape']);
	});

	it('scores the same idea 1, unrelated ideas 0, and is the same both ways', () => {
		expect(similarity(fill, fill)).toBe(1);
		expect(similarity(fill, voice)).toBe(0);
		expect(similarity(fill, paint)).toBe(similarity(paint, fill));
	});

	it('suggests a merge for two ideas asking for the same thing, and not for ideas sharing one word', () => {
		expect(similarity(fill, paint)).toBeGreaterThanOrEqual(MERGE_SUGGESTION_SCORE);
		const tablet = ideaWords('Bigger canvas on tablets', 'On my iPad the drawing area only uses half the screen.');
		const shape = ideaWords('Shape stamps', 'Circles and squares I can drop onto the canvas.');
		expect(similarity(tablet, shape)).toBeGreaterThan(0);
		expect(similarity(tablet, shape)).toBeLessThan(MERGE_SUGGESTION_SCORE);
	});

	it('matches a short draft to a longer idea, below the merge threshold', () => {
		const draft = ideaWords('more science words', '');
		const science = ideaWords('Split science into topics', 'Biology, chemistry, physics and space as separate packs to pick from.');
		expect(similarity(draft, science)).toBeGreaterThanOrEqual(LOOKS_ALIKE_SCORE);
		expect(similarity(draft, science)).toBeLessThan(MERGE_SUGGESTION_SCORE);
		expect(similarity(draft, voice)).toBeLessThan(LOOKS_ALIKE_SCORE);
	});

	it('lists pairs at or above the threshold, best first, and leaves out pairs marked apart', () => {
		const ideas = new Map([
			['fill', fill],
			['paint', paint],
			['voice', voice],
			['copy', ideaWords('Paint bucket tool', 'Tap inside a shape to fill it with one color.')],
		]);
		const pairs = suggestPairs(ideas, new Set());
		expect(pairs.map((pair) => `${pair.a}+${pair.b}`)).toEqual(['copy+paint', 'copy+fill', 'fill+paint']);
		expect(pairs.every((pair) => pair.score >= MERGE_SUGGESTION_SCORE)).toBe(true);
		expect(matchStrength(pairs[0]?.score ?? 0)).toBe('strong');
		expect(suggestPairs(ideas, new Set(['copy|paint'])).map((pair) => `${pair.a}+${pair.b}`)).toEqual(['copy+fill', 'fill+paint']);
	});
});

describe('posting ideas', { timeout: 30_000 }, () => {
	it('posts an anonymous idea that its browser can recognise as its own', async () => {
		const device = newDevice();
		const idea = await postIdea(device, { title: `  Relay   ${madeUpWord()} `, details: ' one  two \n\n\n\n three ', topic: 'modes' });

		expect(idea).toMatchObject({ topic: 'modes', status: 'posted', author: null, likes: 0, comments: 0, mine: true, likedByMe: false });
		expect(idea.title).toMatch(/^Relay zq[a-z]+$/);
		expect(idea.details).toBe('one two\n\nthree');

		const found = await page(idea.id, { device: newDevice() });
		expect(found.idea.mine).toBe(false);
		expect(found.history).toEqual([{ status: 'posted', at: idea.createdAt, note: '' }]);
	});

	it('makes one idea when the same post is sent twice, and refuses the id to another browser', async () => {
		const device = newDevice();
		const draft = draftOf({ topic: 'rooms' });
		const first = await call('POST', '/ideas', { device, body: draft });
		const retry = await call('POST', '/ideas', { device, body: draft });
		expect(first.status).toBe(201);
		expect(retry.status).toBe(201);
		expect(ideaSchema.parse(await retry.json()).id).toBe(draft.id);

		const stolen = await call('POST', '/ideas', { device: newDevice(), body: draft });
		expect(stolen.status).toBe(409);
		expect(await errorCode(stolen)).toBe('CONFLICT');
	});

	it('needs a browser id, a real title and a known shape', async () => {
		const noDevice = await call('POST', '/ideas', { body: draftOf() });
		expect(noDevice.status).toBe(400);
		expect(await errorCode(noDevice)).toBe('DEVICE_NEEDED');

		const device = newDevice();
		const short = await call('POST', '/ideas', { device, body: draftOf({ title: ' ab ' }) });
		expect(short.status).toBe(422);
		const long = await call('POST', '/ideas', { device, body: draftOf({ title: 'a'.repeat(IDEA_LIMITS.maxTitleLength + 1) }) });
		expect(long.status).toBe(422);
		const withName = await call('POST', '/ideas', { device, body: { ...draftOf(), author: 'someone' } });
		expect(withName.status).toBe(400);
		const notJson = await fetchWorker('/ideas', {
			method: 'POST',
			headers: { 'X-Device': device, 'Content-Type': 'application/json' },
			body: 'nope',
		});
		expect(notJson.status).toBe(400);
		const plainText = await fetchWorker('/ideas', { method: 'POST', headers: { 'X-Device': device }, body: JSON.stringify(draftOf()) });
		expect(plainText.status).toBe(415);
	});

	it('shows a username only for a signed-in account, taken from the account and never from the request', async () => {
		const device = newDevice();
		const unsigned = await call('POST', '/ideas', { device, body: { ...draftOf(), showName: true } });
		expect(unsigned.status).toBe(401);
		expect(await errorCode(unsigned)).toBe('SIGN_IN_NEEDED');

		const session = await signup(uniqueUsername('idea'), undefined, 'Mira K');
		const named = await call('POST', '/ideas', { device, token: session.token, body: { ...draftOf(), showName: true } });
		expect(named.status).toBe(201);
		expect(ideaSchema.parse(await named.json()).author).toBe('Mira K');

		const anonymous = await call('POST', '/ideas', { device, token: session.token, body: draftOf() });
		expect(ideaSchema.parse(await anonymous.json()).author).toBeNull();
	});

	it('refuses unkind titles, details and comments, and stores none of them', async () => {
		const device = newDevice();
		const word = madeUpWord();
		const title = await call('POST', '/ideas', { device, body: draftOf({ title: `${word} sh1t mode` }) });
		expect(title.status).toBe(422);
		expect(await errorCode(title)).toBe('UNKIND');
		const details = await call('POST', '/ideas', { device, body: draftOf({ title: `${word} mode`, details: 'this game is for retards' }) });
		expect(details.status).toBe(422);
		expect(await errorCode(details)).toBe('UNKIND');

		const idea = await postIdea(device, { title: `${word} kind mode`, topic: 'accounts' });
		const unkind = await call('POST', `/ideas/${idea.id}/comments`, {
			device,
			body: { id: newId(), text: 'what a Fucking idea', showName: false },
		});
		expect(unkind.status).toBe(422);
		expect(await errorCode(unkind)).toBe('UNKIND');
		expect((await page(idea.id)).comments.total).toBe(0);
		const mine = (await listed('sort=new', { device })).ideas.filter((listedIdea) => listedIdea.mine);
		expect(mine.map((listedIdea) => listedIdea.id)).toEqual([idea.id]);
	});

	it(`lets one browser post ${IDEA_LIMITS.maxIdeasPerBrowserPerDay} ideas a day`, async () => {
		const device = newDevice();
		for (let index = 0; index < IDEA_LIMITS.maxIdeasPerBrowserPerDay; index += 1) await postIdea(device);
		const extra = await call('POST', '/ideas', { device, body: draftOf() });
		expect(extra.status).toBe(429);
		expect(await errorCode(extra)).toBe('TOO_MANY');
	});

	it('limits posts per network address, with Retry-After', async () => {
		const address = '203.0.113.77';
		const { capacity } = CLIENT_RATE_LIMITS.ideasWrite;
		for (let index = 0; index < capacity; index += 1) {
			const response = await call('POST', '/ideas', { address, body: draftOf() });
			expect(response.status).toBe(400);
		}
		const limited = await call('POST', '/ideas', { address, device: newDevice(), body: draftOf() });
		expect(limited.status).toBe(429);
		expect(limited.headers.get('Retry-After')).not.toBeNull();
		expect(await errorCode(limited)).toBe('RATE_LIMITED');
		expect((await call('GET', '/ideas', { address })).status).toBe(200);
	});
});

describe('likes', { timeout: 30_000 }, () => {
	it('counts one like per browser, and setting a like twice changes nothing', async () => {
		const idea = await postIdea(newDevice());
		const ana = newDevice();
		const ben = newDevice();

		expect(await like(idea.id, ana)).toEqual({ id: idea.id, likes: 1, likedByMe: true });
		expect(await like(idea.id, ana)).toEqual({ id: idea.id, likes: 1, likedByMe: true });
		expect(await like(idea.id, ben)).toEqual({ id: idea.id, likes: 2, likedByMe: true });

		expect((await page(idea.id, { device: ana })).idea).toMatchObject({ likes: 2, likedByMe: true });
		expect((await page(idea.id, { device: newDevice() })).idea).toMatchObject({ likes: 2, likedByMe: false });

		expect(await like(idea.id, ana, false)).toEqual({ id: idea.id, likes: 1, likedByMe: false });
		expect(await like(idea.id, ana, false)).toEqual({ id: idea.id, likes: 1, likedByMe: false });
		expect((await page(idea.id, { device: ben })).idea).toMatchObject({ likes: 1, likedByMe: true });
	});

	it('needs a browser id and an idea that exists', async () => {
		const idea = await postIdea(newDevice());
		const noDevice = await call('PUT', `/ideas/${idea.id}/like`, { body: { liked: true } });
		expect(noDevice.status).toBe(400);
		const missing = await call('PUT', `/ideas/${newId()}/like`, { device: newDevice(), body: { liked: true } });
		expect(missing.status).toBe(404);
		const wrongShape = await call('PUT', `/ideas/${idea.id}/like`, { device: newDevice(), body: { liked: 'yes' } });
		expect(wrongShape.status).toBe(400);
		expect((await page(idea.id)).idea.likes).toBe(0);
	});

	it('sorts the most liked ideas first', async () => {
		const topic = 'drawing';
		const quiet = await postIdea(newDevice(), { topic });
		const loved = await postIdea(newDevice(), { topic });
		const fine = await postIdea(newDevice(), { topic });
		for (const device of [newDevice(), newDevice(), newDevice()]) await like(loved.id, device);
		await like(fine.id, newDevice());

		const order = (await listed(`sort=liked&topic=${topic}`)).ideas.map((idea) => idea.id);
		expect(order.indexOf(loved.id)).toBeLessThan(order.indexOf(fine.id));
		expect(order.indexOf(fine.id)).toBeLessThan(order.indexOf(quiet.id));
	});
});

describe('comments', { timeout: 30_000 }, () => {
	it('adds comments, newest first, that only their own browser can delete', async () => {
		const idea = await postIdea(newDevice());
		const ana = newDevice();
		const ben = newDevice();
		const first = await comment(idea.id, ana, ' Same  problem here. ');
		const second = await comment(idea.id, ben, 'Plus one.');
		expect(first).toMatchObject({ text: 'Same problem here.', author: null, developer: false, mine: true });

		const seenByAna = (await page(idea.id, { device: ana })).comments;
		expect(seenByAna.total).toBe(2);
		expect(seenByAna.comments.map((entry) => [entry.id, entry.mine])).toEqual(
			expect.arrayContaining([
				[first.id, true],
				[second.id, false],
			]),
		);
		expect((await page(idea.id)).idea.comments).toBe(2);

		const notMine = await call('DELETE', `/ideas/${idea.id}/comments/${first.id}`, { device: ben });
		expect(notMine.status).toBe(403);
		const removed = await call('DELETE', `/ideas/${idea.id}/comments/${first.id}`, { device: ana });
		expect(removed.status).toBe(200);
		const left = (await page(idea.id)).comments;
		expect(left.total).toBe(1);
		expect(left.comments.map((entry) => entry.id)).toEqual([second.id]);
	});

	it('pages comments', async () => {
		const idea = await postIdea(newDevice());
		const count = IDEA_LIMITS.commentPageSize + 2;
		for (let index = 0; index < count; index += 1) await comment(idea.id, newDevice(), `Comment number ${index}`);

		const first = (await page(idea.id)).comments;
		expect(first.comments).toHaveLength(IDEA_LIMITS.commentPageSize);
		expect(first).toMatchObject({ total: count, nextOffset: IDEA_LIMITS.commentPageSize });
		const response = await call('GET', `/ideas/${idea.id}/comments?offset=${first.nextOffset}`);
		const rest = ideaCommentListSchema.parse(await response.json());
		expect(rest.comments).toHaveLength(2);
		expect(rest.nextOffset).toBeNull();
		expect(new Set([...first.comments, ...rest.comments].map((entry) => entry.id)).size).toBe(count);
	});

	it('refuses empty and oversized comments', async () => {
		const idea = await postIdea(newDevice());
		const device = newDevice();
		const empty = await call('POST', `/ideas/${idea.id}/comments`, { device, body: { id: newId(), text: '  ', showName: false } });
		expect(empty.status).toBe(422);
		const long = 'a'.repeat(IDEA_LIMITS.maxCommentLength + 1);
		const tooLong = await call('POST', `/ideas/${idea.id}/comments`, { device, body: { id: newId(), text: long, showName: false } });
		expect(tooLong.status).toBe(422);
		const missing = await call('POST', `/ideas/${newId()}/comments`, {
			device,
			body: { id: newId(), text: 'Hello there', showName: false },
		});
		expect(missing.status).toBe(404);
	});

	it('shows a developer reply first, and only the developer can post one', async () => {
		const idea = await postIdea(newDevice());
		await comment(idea.id, newDevice(), 'Would love this.');
		const reply = { id: newId(), text: 'Planned for next week.', showName: false, asDeveloper: true };

		const pretend = await call('POST', `/ideas/${idea.id}/comments`, { device: newDevice(), body: reply });
		expect(pretend.status).toBe(404);
		const posted = await call('POST', `/ideas/${idea.id}/comments`, { admin: true, body: reply });
		expect(posted.status).toBe(201);
		await comment(idea.id, newDevice(), 'Thank you!');

		const comments = (await page(idea.id)).comments.comments;
		expect(comments).toHaveLength(3);
		expect(comments[0]).toMatchObject({ id: reply.id, developer: true, author: null, mine: false });
		expect(comments.slice(1).every((entry) => !entry.developer)).toBe(true);
	});
});

describe('merging ideas', { timeout: 30_000 }, () => {
	async function twoIdeasWithLikesAndComments() {
		const shared = newDevice();
		const big = await postIdea(newDevice());
		const small = await postIdea(newDevice());
		await like(big.id, newDevice());
		await like(big.id, shared);
		await like(small.id, shared);
		await like(small.id, newDevice());
		await like(big.id, newDevice());
		const bigComment = await comment(big.id, newDevice(), 'On the big idea.');
		const smallComment = await comment(small.id, newDevice(), 'On the small idea.');
		return { big, small, shared, bigComment, smallComment };
	}

	it('keeps the idea with more likes and moves the other one’s likes and comments to it', async () => {
		const { big, small, shared, bigComment, smallComment } = await twoIdeasWithLikesAndComments();

		expect(await merge(small.id, big.id)).toEqual({ keptId: big.id, mergedId: small.id });

		const kept = await page(big.id, { device: shared });
		expect(kept.idea).toMatchObject({ likes: 4, comments: 2, likedByMe: true });
		expect(kept.ownLikes).toBe(3);
		expect(kept.merged).toEqual([{ id: small.id, title: small.title, author: null, createdAt: small.createdAt, likes: 2 }]);
		expect(kept.comments.comments.map((entry) => entry.id).sort()).toEqual([bigComment.id, smallComment.id].sort());

		expect(await lookup(small.id)).toEqual({ movedTo: big.id });
		const ids = (await listed('sort=new')).ideas.map((idea) => idea.id);
		expect(ids).toContain(big.id);
		expect(ids).not.toContain(small.id);
	});

	it('sends likes and comments on a merged idea to the idea that was kept', async () => {
		const { big, small, shared } = await twoIdeasWithLikesAndComments();
		await merge(big.id, small.id);

		const late = newDevice();
		expect(await like(small.id, late)).toEqual({ id: big.id, likes: 5, likedByMe: true });
		expect(await like(big.id, shared, false)).toEqual({ id: big.id, likes: 4, likedByMe: false });
		await comment(small.id, late, 'Posted after the merge.');
		expect((await page(big.id, { device: shared })).idea).toMatchObject({ likes: 4, comments: 3, likedByMe: false });
	});

	it('undoes a merge: the likes and comments each idea brought come back to it', async () => {
		const { big, small, shared, bigComment, smallComment } = await twoIdeasWithLikesAndComments();
		await merge(big.id, small.id);
		await unmerge(small.id);

		const bigAgain = await page(big.id, { device: shared });
		expect(bigAgain.idea).toMatchObject({ likes: 3, comments: 1, likedByMe: true });
		expect(bigAgain.merged).toEqual([]);
		expect(bigAgain.comments.comments.map((entry) => entry.id)).toEqual([bigComment.id]);

		const smallAgain = await page(small.id, { device: shared });
		expect(smallAgain.idea).toMatchObject({ likes: 2, comments: 1, likedByMe: true });
		expect(smallAgain.comments.comments.map((entry) => entry.id)).toEqual([smallComment.id]);
		expect((await listed('sort=new')).ideas.map((idea) => idea.id)).toEqual(expect.arrayContaining([big.id, small.id]));

		const again = await call('POST', '/ideas/admin/unmerge', { admin: true, body: { id: small.id } });
		expect(again.status).toBe(409);
	});

	it('undoes a merge of an idea that already had another idea merged into it', async () => {
		const first = await postIdea(newDevice());
		const second = await postIdea(newDevice());
		const third = await postIdea(newDevice());
		await like(first.id, newDevice());
		await like(second.id, newDevice());
		await like(second.id, newDevice());
		for (let index = 0; index < 4; index += 1) await like(third.id, newDevice());

		expect((await merge(first.id, second.id)).keptId).toBe(second.id);
		expect((await merge(second.id, third.id)).keptId).toBe(third.id);
		const all = await page(third.id);
		expect(all.idea.likes).toBe(7);
		expect(all.merged.map((idea) => idea.id).sort()).toEqual([first.id, second.id].sort());
		expect(await lookup(first.id)).toEqual({ movedTo: third.id });

		await unmerge(second.id);
		expect((await page(third.id)).idea.likes).toBe(4);
		const middle = await page(second.id);
		expect(middle.idea.likes).toBe(3);
		expect(middle.merged.map((idea) => idea.id)).toEqual([first.id]);
	});

	it('refuses to merge an idea with itself, a missing idea or an idea that is already merged', async () => {
		const { big, small } = await twoIdeasWithLikesAndComments();
		const same = await call('POST', '/ideas/admin/merge', { admin: true, body: { a: big.id, b: big.id } });
		expect(same.status).toBe(422);
		const missing = await call('POST', '/ideas/admin/merge', { admin: true, body: { a: big.id, b: newId() } });
		expect(missing.status).toBe(404);
		await merge(big.id, small.id);
		const twice = await call('POST', '/ideas/admin/merge', { admin: true, body: { a: big.id, b: small.id } });
		expect(twice.status).toBe(404);
	});

	it('suggests look-alike pairs until they are merged or marked not the same, and undo brings them back', async () => {
		const [fill, bucket, shape] = [madeUpWord(), madeUpWord(), madeUpWord()];
		const liked = await postIdea(newDevice(), { title: `A ${fill} ${bucket}`, details: `Coloring a big ${shape} takes forever.` });
		const other = await postIdea(newDevice(), { title: `${fill} ${bucket} tool`, details: `Tap inside a ${shape} to color it.` });
		const unrelated = await postIdea(newDevice());
		await like(liked.id, newDevice());
		const ids = [liked.id, other.id, unrelated.id];

		const pairs = await suggestionsFor(ids);
		expect(pairs).toHaveLength(1);
		expect(pairs[0]?.keep.id).toBe(liked.id);
		expect(pairs[0]?.merge.id).toBe(other.id);
		expect(pairs[0]?.score).toBeGreaterThanOrEqual(MERGE_SUGGESTION_SCORE);

		const apart = await call('PUT', '/ideas/admin/apart', { admin: true, body: { a: other.id, b: liked.id, apart: true } });
		expect(apart.status).toBe(200);
		expect(await suggestionsFor(ids)).toEqual([]);
		await call('PUT', '/ideas/admin/apart', { admin: true, body: { a: liked.id, b: other.id, apart: false } });
		expect(await suggestionsFor(ids)).toHaveLength(1);

		await merge(liked.id, other.id);
		expect(await suggestionsFor(ids)).toEqual([]);
		await unmerge(other.id);
		expect(await suggestionsFor(ids)).toHaveLength(1);
	});

	it('finds look-alikes for a draft while it is typed', async () => {
		const [word, second] = [madeUpWord(), madeUpWord()];
		const device = newDevice();
		const idea = await postIdea(device, { title: `${word} ${second} packs`, details: 'Biology, chemistry and physics as separate packs.' });
		await like(idea.id, device);

		const found = await call('POST', '/ideas/similar', { device, body: { title: `more ${word} please` } });
		expect(found.status).toBe(200);
		const matches = ideaSimilarListSchema.parse(await found.json()).ideas;
		expect(matches.map((match) => match.id)).toEqual([idea.id]);
		expect(matches[0]).toMatchObject({ likedByMe: true, likes: 1 });
		expect(matches.length).toBeLessThanOrEqual(IDEA_LIMITS.maxSimilar);

		const none = await call('POST', '/ideas/similar', { body: { title: `${madeUpWord()} ${madeUpWord()}` } });
		expect(ideaSimilarListSchema.parse(await none.json()).ideas).toEqual([]);
		const tooShort = await call('POST', '/ideas/similar', { body: { title: 'ab' } });
		expect(ideaSimilarListSchema.parse(await tooShort.json()).ideas).toEqual([]);
	});
});

describe('the developer’s tools', { timeout: 30_000 }, () => {
	it('answer "not found" to anyone without the key', async () => {
		const idea = await postIdea(newDevice());
		const other = await postIdea(newDevice());
		const posted = await comment(idea.id, newDevice(), 'A comment.');
		const pair = { a: idea.id, b: other.id };
		const attempts: [string, string, unknown?][] = [
			['GET', '/ideas/admin/suggestions'],
			['POST', '/ideas/admin/merge', pair],
			['POST', '/ideas/admin/unmerge', { id: idea.id }],
			['PUT', '/ideas/admin/apart', { ...pair, apart: true }],
			['PUT', `/ideas/${idea.id}/status`, { status: 'shipped', note: '' }],
			['PUT', `/ideas/${idea.id}/hidden`, { hidden: true }],
			['PUT', `/ideas/${idea.id}/comments/${posted.id}/hidden`, { hidden: true }],
			['GET', '/ideas?view=all'],
			['GET', `/ideas/${idea.id}?view=all`],
			['GET', `/ideas/${idea.id}/comments?view=all`],
		];
		for (const [method, path, body] of attempts) {
			const anonymous = await call(method, path, { device: newDevice(), body });
			expect([method, path, anonymous.status]).toEqual([method, path, 404]);
			const wrongKey = await call(method, path, { token: 'not-the-admin-key-at-all', body });
			expect([method, path, wrongKey.status]).toEqual([method, path, 404]);
		}

		const unchanged = await page(idea.id);
		expect(unchanged.idea).toMatchObject({ status: 'posted', hidden: false, comments: 1 });
		expect(await lookup(other.id)).not.toHaveProperty('movedTo');
	});

	it('sets a status with a note, and keeps the steps as a timeline', async () => {
		const topic = 'rooms';
		const idea = await postIdea(newDevice(), { topic });
		const planned = await call('PUT', `/ideas/${idea.id}/status`, { admin: true, body: { status: 'planned', note: ' Next  month. ' } });
		expect(planned.status).toBe(200);
		await call('PUT', `/ideas/${idea.id}/status`, { admin: true, body: { status: 'planned', note: 'In two weeks.' } });
		await call('PUT', `/ideas/${idea.id}/status`, { admin: true, body: { status: 'shipped', note: 'Out now.' } });

		const found = await page(idea.id);
		expect(found.idea.status).toBe('shipped');
		expect(found.history.map(({ status, note }) => [status, note])).toEqual([
			['posted', ''],
			['planned', 'In two weeks.'],
			['shipped', 'Out now.'],
		]);

		expect((await listed(`status=shipped,building&topic=${topic}&sort=new`)).ideas.map((listedIdea) => listedIdea.id)).toContain(idea.id);
		expect((await listed(`status=planned&topic=${topic}&sort=new`)).ideas.map((listedIdea) => listedIdea.id)).not.toContain(idea.id);

		const unknown = await call('PUT', `/ideas/${idea.id}/status`, { admin: true, body: { status: 'merged', note: '' } });
		expect(unknown.status).toBe(400);
		const longNote = 'a'.repeat(IDEA_LIMITS.maxNoteLength + 1);
		const tooLong = await call('PUT', `/ideas/${idea.id}/status`, { admin: true, body: { status: 'declined', note: longNote } });
		expect(tooLong.status).toBe(422);
	});

	it('hides an idea from everyone else, and shows it again', async () => {
		const idea = await postIdea(newDevice());
		const hide = await call('PUT', `/ideas/${idea.id}/hidden`, { admin: true, body: { hidden: true } });
		expect(hide.status).toBe(200);

		expect((await call('GET', `/ideas/${idea.id}`)).status).toBe(404);
		expect((await listed('sort=new')).ideas.map((listedIdea) => listedIdea.id)).not.toContain(idea.id);
		expect((await call('PUT', `/ideas/${idea.id}/like`, { device: newDevice(), body: { liked: true } })).status).toBe(404);
		const everything = await listed('sort=new&view=all', { admin: true });
		expect(everything.ideas.find((listedIdea) => listedIdea.id === idea.id)).toMatchObject({ hidden: true });
		expect((await page(`${idea.id}?view=all`, { admin: true })).idea.hidden).toBe(true);

		await call('PUT', `/ideas/${idea.id}/hidden`, { admin: true, body: { hidden: false } });
		expect((await page(idea.id)).idea.hidden).toBe(false);
	});

	it('hides a comment and takes it out of the count', async () => {
		const idea = await postIdea(newDevice());
		const kept = await comment(idea.id, newDevice(), 'Stays visible.');
		const gone = await comment(idea.id, newDevice(), 'Gets hidden.');
		const hide = await call('PUT', `/ideas/${idea.id}/comments/${gone.id}/hidden`, { admin: true, body: { hidden: true } });
		expect(hide.status).toBe(200);
		await call('PUT', `/ideas/${idea.id}/comments/${gone.id}/hidden`, { admin: true, body: { hidden: true } });

		const seen = await page(idea.id);
		expect(seen.idea.comments).toBe(1);
		expect(seen.comments.comments.map((entry) => entry.id)).toEqual([kept.id]);
		const all = await call('GET', `/ideas/${idea.id}/comments?view=all`, { admin: true });
		const everything = ideaCommentListSchema.parse(await all.json());
		expect(everything.total).toBe(2);
		expect(everything.comments.find((entry) => entry.id === gone.id)?.hidden).toBe(true);

		await call('PUT', `/ideas/${idea.id}/comments/${gone.id}/hidden`, { admin: true, body: { hidden: false } });
		expect((await page(idea.id)).idea.comments).toBe(2);
	});
});

describe('reading the board', { timeout: 30_000 }, () => {
	it('pages the list, newest first, without repeating or skipping an idea', async () => {
		const topic = 'accounts';
		const before = (await listed(`topic=${topic}&sort=new`)).total;
		const posted: string[] = [];
		const count = IDEA_LIMITS.pageSize + 3;
		for (let index = 0; index < count; index += 1) posted.push((await postIdea(newDevice(), { topic })).id);

		const first = await listed(`topic=${topic}&sort=new`);
		expect(first.ideas).toHaveLength(IDEA_LIMITS.pageSize);
		expect(first.total).toBe(before + count);
		expect(first.nextOffset).toBe(IDEA_LIMITS.pageSize);
		const second = await listed(`topic=${topic}&sort=new&offset=${first.nextOffset}`);
		const seen = [...first.ideas, ...second.ideas].map((idea) => idea.id);
		expect(new Set(seen).size).toBe(seen.length);
		expect(seen.slice(0, count).sort()).toEqual([...posted].sort());
		expect(first.ideas.every((idea) => idea.topic === topic)).toBe(true);
		const times = first.ideas.map((idea) => idea.createdAt);
		expect(times).toEqual([...times].sort((left, right) => right - left));

		const past = await listed(`topic=${topic}&sort=new&offset=100000`);
		expect(past).toMatchObject({ ideas: [], nextOffset: null });
	});

	it('lets shared reads be cached briefly, and never a read that depends on the browser', async () => {
		const idea = await postIdea(newDevice());
		for (const path of ['/ideas', `/ideas/${idea.id}`, `/ideas/${idea.id}/comments`]) {
			expect((await call('GET', path)).headers.get('Cache-Control')).toBe('public, max-age=20');
			expect((await call('GET', path, { device: newDevice() })).headers.get('Cache-Control')).toBe('no-store');
		}
		const everything = await call('GET', '/ideas?view=all', { admin: true, origin: WEB_APP_ORIGIN });
		expect(everything.headers.get('Cache-Control')).toBe('no-store');
		expect(everything.headers.get('Access-Control-Allow-Origin')).toBe(WEB_APP_ORIGIN);
	});

	it('answers unknown paths and methods plainly', async () => {
		const idea = await postIdea(newDevice());
		expect((await call('GET', '/ideas/not-an-id')).status).toBe(404);
		expect((await call('GET', `/ideas/${newId()}`)).status).toBe(404);
		expect((await call('PATCH', '/ideas')).status).toBe(405);
		expect((await call('POST', `/ideas/${idea.id}/like`, { device: newDevice(), body: { liked: true } })).status).toBe(405);
		expect((await call('GET', `/ideas/${idea.id}/comments/${newId()}/hidden/more`)).status).toBe(404);
		expect((await call('OPTIONS', '/ideas')).status).toBe(204);
	});
});

describe('deleting an idea', { timeout: 30_000 }, () => {
	it('is only for the browser that posted it', async () => {
		const owner = newDevice();
		const idea = await postIdea(owner);
		await like(idea.id, newDevice());
		await comment(idea.id, newDevice(), 'A comment.');

		expect((await call('DELETE', `/ideas/${idea.id}`, { device: newDevice() })).status).toBe(403);
		expect((await call('DELETE', `/ideas/${idea.id}`)).status).toBe(400);
		expect((await call('DELETE', `/ideas/${idea.id}`, { device: owner })).status).toBe(200);
		expect((await call('GET', `/ideas/${idea.id}`)).status).toBe(404);
		expect((await call('GET', `/ideas/${idea.id}/comments`)).status).toBe(404);
	});

	it('gives ideas that were merged into it their own place back', async () => {
		const owner = newDevice();
		const kept = await postIdea(owner);
		const merged = await postIdea(newDevice());
		await like(kept.id, newDevice());
		await like(kept.id, newDevice());
		await like(merged.id, newDevice());
		await comment(merged.id, newDevice(), 'On the merged idea.');
		expect((await merge(kept.id, merged.id)).keptId).toBe(kept.id);

		expect((await call('DELETE', `/ideas/${kept.id}`, { device: owner })).status).toBe(200);

		expect((await page(merged.id)).idea).toMatchObject({ likes: 1, comments: 1 });
		expect((await call('GET', `/ideas/${kept.id}`)).status).toBe(404);
	});
});
