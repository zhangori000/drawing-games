/**
 * A first, blunt check for text that anyone can read: public word packs and
 * the idea board. It only catches plain unkind words; reports and the
 * developer's review catch the rest.
 */
const UNKIND_WORDS: readonly string[] = [
	'asshole',
	'bastard',
	'bitch',
	'blowjob',
	'chink',
	'cock',
	'cunt',
	'dick',
	'dyke',
	'fag',
	'faggot',
	'fuck',
	'fucker',
	'fucking',
	'gook',
	'handjob',
	'kike',
	'motherfucker',
	'nazi',
	'nigga',
	'nigger',
	'paki',
	'penis',
	'porn',
	'pussy',
	'rape',
	'rapist',
	'retard',
	'retarded',
	'shit',
	'slut',
	'spic',
	'tranny',
	'twat',
	'vagina',
	'wank',
	'wetback',
	'whore',
];

const UNKIND = new Set(UNKIND_WORDS);

const LOOKALIKES: Readonly<Record<string, string>> = {
	'0': 'o',
	'1': 'i',
	'3': 'e',
	'4': 'a',
	'5': 's',
	'7': 't',
	$: 's',
	'@': 'a',
	'!': 'i',
};

function plainWords(text: string): string[] {
	const folded = text
		.normalize('NFKD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(/[013457$@!]/g, (character) => LOOKALIKES[character] ?? character);
	return folded.split(/[^a-z]+/).filter((word) => word.length > 0);
}

/** The first unkind word found in any of the texts, or null when all are fine. */
export function findUnkindWord(texts: readonly string[]): string | null {
	for (const text of texts) {
		for (const word of plainWords(text)) {
			if (UNKIND.has(word) || (word.endsWith('s') && UNKIND.has(word.slice(0, -1)))) return word;
		}
	}
	return null;
}
