import { describe, expect, it } from 'vitest';

import { cleanPackDraft } from '../../src/community/clean';
import { findUnkindWord } from '../../src/moderation';
import { packDraft } from './helpers';

describe('the word filter', () => {
	it('catches words dressed up with Cyrillic and Greek look-alike letters', () => {
		expect(findUnkindWord(['fuсk'])).toBe('fuck'); // Cyrillic с
		expect(findUnkindWord(['ѕhit happens'])).toBe('shit'); // Cyrillic ѕ
		expect(findUnkindWord(['СОСK'])).toBe('cock'); // Cyrillic С О С
		expect(findUnkindWord(['bιtch'])).toBe('bitch'); // Greek ι
		expect(findUnkindWord(['ΝΑΖΙ'])).toBe('nazi'); // Greek capitals Ν Α Ζ Ι
		expect(findUnkindWord(['ｆｕｃｋ'])).toBe('fuck'); // full-width letters
	});

	it('catches words split by invisible characters', () => {
		expect(findUnkindWord(['fu​ck'])).toBe('fuck'); // zero-width space
		expect(findUnkindWord(['sh‍i⁠t'])).toBe('shit'); // joiner, word joiner
		expect(findUnkindWord(['wh­ore'])).toBe('whore'); // soft hyphen
		expect(findUnkindWord(['﻿cunt'])).toBe('cunt'); // byte-order mark
	});

	it('catches words spelled out one letter at a time', () => {
		expect(findUnkindWord(['f u c k'])).toBe('fuck');
		expect(findUnkindWord(['what a s.h.i.t day'])).toBe('shit');
		expect(findUnkindWord(['s-h-1-t'])).toBe('shit');
		expect(findUnkindWord(['you are a b i t c h'])).toBe('bitch');
		expect(findUnkindWord(['F_U_C_K_I_N_G'])).toBe('fucking');
		expect(findUnkindWord(['s h i t s'])).toBe('shits');
		expect(findUnkindWord(['f​u​c​k'])).toBe('fuck');
	});

	it('leaves ordinary words, other languages and initials alone', () => {
		const fine = [
			'Scunthorpe',
			'cockatoo',
			'grape',
			'assess',
			'c.o.c.k.a.t.o.o',
			'A B C D E F',
			'J. R. R. Tolkien',
			'U.S.A.',
			'a.k.a. the dish',
			'e.g. a cup',
			'I am a pianist',
			'Shiitake mushrooms',
			'peacock feathers',
			'Dickens and Austen',
			'Ηλιος και θάλασσα',
			'Собака и кошка',
			'Москва',
			'x y z',
			'vitamin b c',
			'P.S. see you',
			'1 3 5 7 9',
			'emoji 👨‍👩‍👧 family',
		];
		for (const text of fine) expect(findUnkindWord([text]), text).toBeNull();
	});

	it('catches the next dodges a script tries: fancy text, stretched words, other endings and invisible fillers', () => {
		expect(findUnkindWord(['ꜰᴜᴄᴋ'])).toBe('fuck'); // small capitals from a fancy-text site
		expect(findUnkindWord(['ʙɪᴛᴄʜ'])).toBe('bitch');
		expect(findUnkindWord(['sʜɪᴛ'])).toBe('shit');
		expect(findUnkindWord(['shıt'])).toBe('shit'); // dotless ı
		expect(findUnkindWord(['ƒuck'])).toBe('fuck'); // f with a hook
		expect(findUnkindWord(['fսck'])).toBe('fuck'); // Armenian ս
		expect(findUnkindWord(['🅵🆄🅲🅺'])).toBe('fuck'); // letters in black squares
		expect(findUnkindWord(['🅟🅞🅡🅝'])).toBe('porn'); // letters in black circles
		expect(findUnkindWord(['fuᅠck'])).toBe('fuck'); // Hangul filler, drawn as nothing
		expect(findUnkindWord(['shㅤit'])).toBe('shit');
		expect(findUnkindWord(['8itch'])).toBe('bitch');
		expect(findUnkindWord(['sh|t'])).toBe('shit');
		expect(findUnkindWord(['sh!t'])).toBe('shit');
		expect(findUnkindWord(['What the shit!'])).toBe('shit'); // "!" after a word used to read as "shiti"
		expect(findUnkindWord(['fuck!!!'])).toBe('fuck');
		expect(findUnkindWord(['b!tch!'])).toBe('bitch');
		expect(findUnkindWord(['s|h|i|t'])).toBe('shit');
		expect(findUnkindWord(['f!u!c!k'])).toBe('fuck');
		expect(findUnkindWord(['fuuuuuck this'])).toBe('fuck');
		expect(findUnkindWord(['shiiiiit'])).toBe('shit');
		expect(findUnkindWord(['niggggger'])).toBe('nigger');
		for (const word of ['bitches', 'fucked', 'fuckin', 'pussies', 'bullshit', 'shitty', 'dickhead', 'raped', 'wanker']) {
			expect(findUnkindWord([`you ${word}`]), word).toBe(word);
		}
		expect(findUnkindWord(['b i t c h e s'])).toBe('bitches');
	});

	it('still leaves real words alone after those rules', () => {
		const fine = [
			'Niger and Nigeria',
			'Moby and Dickens',
			'draped curtains',
			'scraping the bowl',
			'spiced apples',
			'Brrr it is cold',
			'Shhh, the baby sleeps',
			'zzz',
			'Wooow',
			'Route 8',
			'8 ball',
			'1984',
			'Cats | Dogs | Birds',
			'A | B | C',
			'Yahoo!Mail',
			'Wow! Great! Fun!',
			'Hi!!! I like cats!',
			'Հայաստան',
			'Ευχαριστώ πολύ',
			'Привет, как дела?',
			'🅰 team and 🅱 team',
			'한국어 단어',
			'❤️ love',
		];
		for (const text of fine) expect(findUnkindWord([text]), text).toBeNull();
	});

	it('catches words joined to others, camelCase names and -ing and -ies forms (review finding F8)', () => {
		const caught = [
			'FuckYou',
			'fuckyou',
			'fuckface',
			'dumbfuck',
			'shithole',
			'Shithole countries',
			'fuckfuckfuck',
			'shitting',
			'trannies',
			'wanking',
			'whoring',
			'SillyCunt',
			'fuuuckface',
			'faggots',
		];
		for (const text of caught) expect(findUnkindWord([text]), text).not.toBeNull();
		expect(findUnkindWord(['dumbfuck'])).toBe('fuck');
		expect(findUnkindWord(['shithole'])).toBe('shithole');
		expect(findUnkindWord(['fuCk'])).toBe('fuck');
	});

	it('leaves real words and names that hold those pieces alone', () => {
		const fine = [
			'Scunthorpe United',
			'Yamashita',
			'Kinoshita and Matsushita',
			'shitake and shiitake mushrooms',
			'my shitzu puppy',
			// Japanese words and names with "shit" inside (security finding F5).
			'Aishiteru',
			'Kuroshitsuji',
			'Yoshitsune and Yoshitsugu',
			'Shitsurei shimasu',
			'Doushite?',
			'Shitteru, shitta, shitte',
			'Oshite and otoshite',
			'Hoshitsuki',
			'a mishit ball',
			'the Shittim wood',
			'a niggling doubt',
			'niggardly',
			'stop sniggering',
			'spicing the soup',
			'cocking an ear',
			'peacock',
			'MobyDickens',
			'McDonald iPhone',
			'Niger and Nigeria',
		];
		for (const text of fine) expect(findUnkindWord([text]), text).toBeNull();
	});

	it('still refuses the common compounds of a word it matches whole', () => {
		for (const word of [
			'shithole',
			'shitholes',
			'shithead',
			'shitty',
			'shitface',
			'bullshit',
			'dumbshit',
			'horseshit',
			'shitting',
			'shits',
		]) {
			expect(findUnkindWord([word]), word).not.toBeNull();
		}
	});

	it('runs on shared packs after zero-width characters are taken out, not turned into spaces', () => {
		expect(cleanPackDraft(packDraft({ title: 'Fu​ck list' }))).toMatchObject({ ok: false, code: 'UNKIND' });
		const cleaned = cleanPackDraft(packDraft({ title: 'Kit​chen things' }));
		expect(cleaned.ok && cleaned.pack.title).toBe('Kitchen things');
	});
});
