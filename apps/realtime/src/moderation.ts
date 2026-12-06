/**
 * A first, blunt check for text that anyone can read: public word packs, the
 * idea board and display names. It catches plain unkind words, including ones
 * dressed up with look-alike letters, invisible characters or spaced-out
 * spellings; reports and the developer's review catch the rest.
 */
const UNKIND_WORDS: readonly string[] = [
	'asshole',
	'bastard',
	'bitch',
	'bitches',
	'bitching',
	'blowjob',
	'bullshit',
	'chink',
	'cock',
	'cunt',
	'dick',
	'dickhead',
	'dumbshit',
	'dyke',
	'fag',
	'faggot',
	'fuck',
	'fucked',
	'fucker',
	'fuckin',
	'fucking',
	'gook',
	'handjob',
	'horseshit',
	'kike',
	'motherfucker',
	'motherfucking',
	'nazi',
	'nigga',
	'nigger',
	'paki',
	'penis',
	'porn',
	'pussies',
	'pussy',
	'rape',
	'raped',
	'raping',
	'rapist',
	'retard',
	'retarded',
	'shit',
	'shitface',
	'shithead',
	'shithole',
	'shitty',
	'slut',
	'spic',
	'trannies',
	'tranny',
	'twat',
	'vagina',
	'wank',
	'wanker',
	'wetback',
	'whore',
];

const UNKIND = new Set(UNKIND_WORDS);

/**
 * Pieces that are unkind wherever they appear inside a word, so "dumbfuck"
 * and "fuckface" are caught without listing every compound (review finding
 * F8). Ambiguous words such as cock, dick, spic and paki stay whole-word
 * only, or "peacock" and "Dickens" would be refused. "shit" is whole-word
 * only too, with its compounds listed above: as a piece it refused common
 * Japanese words and names such as Aishiteru, Kuroshitsuji and Yoshitsune
 * (security finding F5).
 */
const UNKIND_STEMS: readonly string[] = ['fuck', 'cunt', 'nigg', 'faggot'];

/**
 * Real words and names that contain a stem: Scunthorpe, niggle, niggard and
 * snigger. These parts are taken out before the stems are looked for.
 */
const STEM_ALLOWED_PARTS = /scunt|niggl|niggard|snigg/g;

/** Words whose -ing form is as unkind as the word ("wanking", "shitting", "whoring"). Not "spic" or "cock", whose -ing forms are real words. */
const UNKIND_WITH_ING: ReadonlySet<string> = new Set(['wank', 'shit', 'twat', 'whore', 'slut', 'bitch', 'fuck', 'cunt']);

const LOOKALIKES: Readonly<Record<string, string>> = {
	'0': 'o',
	'1': 'i',
	'3': 'e',
	'4': 'a',
	'5': 's',
	'7': 't',
	'8': 'b',
	$: 's',
	'@': 'a',
};

/**
 * Cyrillic and Greek letters that look like Latin ones. Someone can type
 * "fuсk" with a Cyrillic "с" and it reads the same; these fold it back. Only
 * letters that really look alike are listed. Capitals come first, because a
 * capital and its small letter can look like different Latin letters (Greek
 * "Η" looks like H, "η" like n).
 */
const CAPITAL_LOOKALIKES: Readonly<Record<string, string>> = {
	// Cyrillic
	А: 'a',
	В: 'b',
	Е: 'e',
	К: 'k',
	М: 'm',
	Н: 'h',
	О: 'o',
	Р: 'p',
	С: 'c',
	Т: 't',
	У: 'y',
	Х: 'x',
	І: 'i',
	Ј: 'j',
	Ѕ: 's',
	// Greek
	Α: 'a',
	Β: 'b',
	Ε: 'e',
	Ζ: 'z',
	Η: 'h',
	Ι: 'i',
	Κ: 'k',
	Μ: 'm',
	Ν: 'n',
	Ο: 'o',
	Ρ: 'p',
	Τ: 't',
	Υ: 'y',
	Χ: 'x',
};

const SMALL_LOOKALIKES: Readonly<Record<string, string>> = {
	// Cyrillic
	а: 'a',
	в: 'b',
	е: 'e',
	һ: 'h',
	н: 'h',
	і: 'i',
	ӏ: 'l',
	ј: 'j',
	к: 'k',
	м: 'm',
	о: 'o',
	р: 'p',
	с: 'c',
	ѕ: 's',
	т: 't',
	у: 'y',
	х: 'x',
	ԁ: 'd',
	ԛ: 'q',
	ԝ: 'w',
	// Greek
	α: 'a',
	β: 'b',
	ε: 'e',
	η: 'n',
	ι: 'i',
	κ: 'k',
	ν: 'v',
	ο: 'o',
	ρ: 'p',
	τ: 't',
	υ: 'u',
	χ: 'x',
	ζ: 'z',
	// Armenian
	հ: 'h',
	ո: 'n',
	ս: 'u',
	ց: 'g',
	օ: 'o',
	// "Small capital" letters, which fancy-text sites use for "ꜰᴜᴄᴋ"
	ᴀ: 'a',
	ʙ: 'b',
	ᴄ: 'c',
	ᴅ: 'd',
	ᴇ: 'e',
	ꜰ: 'f',
	ɢ: 'g',
	ʜ: 'h',
	ɪ: 'i',
	ᴊ: 'j',
	ᴋ: 'k',
	ʟ: 'l',
	ᴍ: 'm',
	ɴ: 'n',
	ᴏ: 'o',
	ᴘ: 'p',
	ʀ: 'r',
	ꜱ: 's',
	ᴛ: 't',
	ᴜ: 'u',
	ᴠ: 'v',
	ᴡ: 'w',
	ʏ: 'y',
	ᴢ: 'z',
	// Other Latin letters that read as plain ones
	ı: 'i',
	ȷ: 'j',
	ƒ: 'f',
	ɑ: 'a',
	ɡ: 'g',
	ɩ: 'i',
};

function lookalikePattern(table: Readonly<Record<string, string>>): RegExp {
	return new RegExp(`[${Object.keys(table).join('')}]`, 'gu');
}

const CAPITALS = lookalikePattern(CAPITAL_LOOKALIKES);
const SMALLS = lookalikePattern(SMALL_LOOKALIKES);

/**
 * Letters in white-on-black circles and squares ("🅵🆄🅲🅺"). Unlike the plain
 * circled and squared letters, Unicode gives them no plain form, so they are
 * folded by hand: each block runs A to Z.
 */
const CIRCLED_A = 0x1f150;
const SQUARED_A = 0x1f170;
const ENCLOSED_LETTERS = /[\u{1F150}-\u{1F169}\u{1F170}-\u{1F189}]/gu;

function enclosedLetter(character: string): string {
	const code = character.codePointAt(0) ?? CIRCLED_A;
	return String.fromCharCode(97 + code - (code >= SQUARED_A ? SQUARED_A : CIRCLED_A));
}

/**
 * Characters that show nothing: zero-width spaces and joiners, the soft
 * hyphen and other format characters, and the "default ignorable" ones such
 * as the Hangul fillers, which many apps draw as nothing at all.
 */
const INVISIBLE = /[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu;

/** The only one-letter English words, which can stand next to a spaced-out word ("a b i t c h"). */
const ONE_LETTER_WORDS: ReadonlySet<string> = new Set(['a', 'i']);

/**
 * Lower-case Latin letters only: accents dropped, wide and fancy letters made
 * plain (NFKD), invisible characters removed so they cannot split a word, and
 * look-alike digits, symbols and letters from other scripts folded back.
 */
function folded(text: string): string {
	return text
		.normalize('NFKD')
		.replace(INVISIBLE, '')
		.replace(/\p{M}/gu, '')
		.replace(ENCLOSED_LETTERS, enclosedLetter)
		.replace(CAPITALS, (character) => CAPITAL_LOOKALIKES[character] ?? character)
		.toLowerCase()
		.replace(SMALLS, (character) => SMALL_LOOKALIKES[character] ?? character)
		.replace(/[0134578$@]/g, (character) => LOOKALIKES[character] ?? character);
}

/**
 * "!" and "|" stand for an "i" inside a word ("sh!t", "b|tch") but are
 * punctuation and separators everywhere else ("shit!", "s|h|i|t"). The text
 * is read both ways: with each one that comes before a letter read as "i",
 * and with all of them read as gaps.
 */
function readings(text: string): string[] {
	return [text, camelCaseSplit(text)].flatMap((variant) => {
		const letters = folded(variant);
		return [letters.replace(/[!|](?=[a-z])/g, 'i'), letters];
	});
}

/** "FuckYou" as "Fuck You": a capital after a small letter starts a new word. The text is read both ways, so "fuCk" is still caught. */
function camelCaseSplit(text: string): string {
	return text.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2');
}

function plainWords(letters: string): string[] {
	return letters.split(/[^a-z]+/).filter((word) => word.length > 0);
}

function listed(word: string): boolean {
	if (UNKIND.has(word) || (word.endsWith('s') && UNKIND.has(word.slice(0, -1)))) return true;
	if (word.endsWith('ies') && UNKIND.has(`${word.slice(0, -3)}y`)) return true;
	if (!word.endsWith('ing')) return false;
	const base = word.slice(0, -3);
	const undoubled = base.length > 1 && base.at(-1) === base.at(-2) ? base.slice(0, -1) : null;
	return [base, `${base}e`, undoubled].some((candidate) => candidate !== null && UNKIND_WITH_ING.has(candidate));
}

/** The stem hidden inside this word, once the allowed real-word parts are taken out, or null. */
function stemWithin(word: string): string | null {
	const rest = word.replace(STEM_ALLOWED_PARTS, '_');
	return UNKIND_STEMS.find((stem) => rest.includes(stem)) ?? null;
}

/** Three or more of the same letter in a row, as in "fuuuuck". Real words almost never have them. */
const STRETCHED = /([a-z])\1{2,}/g;
const HAS_STRETCH = /([a-z])\1{2,}/;

/**
 * The unkind word this word is, or the unkind stem inside it, or null. A
 * stretched-out word counts too:
 * its long runs are read as one letter and as two, so "fuuuck" is "fuck" and
 * "niggggger" is the word it hides. Doubled letters are left alone, because
 * shortening them would turn the country "Niger" into a slur.
 */
function unkindForm(word: string): string | null {
	const forms = HAS_STRETCH.test(word) ? [word, word.replace(STRETCHED, '$1'), word.replace(STRETCHED, '$1$1')] : [word];
	return forms.find(listed) ?? forms.map(stemWithin).find((found) => found !== null) ?? null;
}

/**
 * Words spelled out one letter at a time, "f u c k" or "s.h.i.t": a run of
 * one-letter pieces joined back together. The whole run must be the word, so
 * "c.o.c.k.a.t.o.o" stays a cockatoo; a lone "a" or "i" at either end may be
 * a real word standing next to it.
 */
function spelledOut(words: readonly string[]): string | null {
	let run: string[] = [];
	const check = (): string | null => {
		if (run.length < 3) return null;
		const joined = run.join('');
		const candidates = [joined];
		if (ONE_LETTER_WORDS.has(run[0] ?? '')) candidates.push(joined.slice(1));
		if (ONE_LETTER_WORDS.has(run[run.length - 1] ?? '')) candidates.push(joined.slice(0, -1));
		if (ONE_LETTER_WORDS.has(run[0] ?? '') && ONE_LETTER_WORDS.has(run[run.length - 1] ?? '')) candidates.push(joined.slice(1, -1));
		for (const candidate of candidates) {
			const form = unkindForm(candidate);
			if (form !== null) return form;
		}
		return null;
	};
	for (const word of words) {
		if (word.length === 1) {
			run.push(word);
			continue;
		}
		const found = check();
		if (found !== null) return found;
		run = [];
	}
	return check();
}

/** The first unkind word found in any of the texts, or null when all are fine. */
export function findUnkindWord(texts: readonly string[]): string | null {
	for (const text of texts) {
		for (const reading of readings(text)) {
			const words = plainWords(reading);
			for (const word of words) {
				const form = unkindForm(word);
				if (form !== null) return form;
			}
			const spelled = spelledOut(words);
			if (spelled !== null) return spelled;
		}
	}
	return null;
}
