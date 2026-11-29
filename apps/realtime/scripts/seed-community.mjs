// Puts a few example word packs into a LOCAL community library so the pages
// have something to show. Usage: node apps/realtime/scripts/seed-community.mjs [baseUrl]
// It refuses any address that is not this computer.

const base = (process.argv[2] ?? 'http://localhost:8787').replace(/\/+$/, '');
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) {
	console.error('This script only seeds a local worker, for example http://localhost:8787');
	process.exit(1);
}

const plain = (terms) => terms.map((term) => ({ term, definition: null }));
const defined = (pairs) => Object.entries(pairs).map(([term, definition]) => ({ term, definition }));

const PACKS = [
	{
		title: 'Family game night classics',
		description: 'Easy words for kids and grandparents playing on the same team.',
		topics: ['game-night'],
		kidFriendly: true,
		words: plain([
			'birthday cake',
			'snowman',
			'rainbow',
			'kite',
			'sandcastle',
			'umbrella',
			'teddy bear',
			'bicycle',
			'lighthouse',
			'pancakes',
			'treehouse',
			'goldfish',
			'roller skates',
			'picnic',
			'scarecrow',
			'hot air balloon',
			'campfire',
			'ice cream cone',
			'ladder',
			'snail',
		]),
	},
	{
		title: 'Office party words',
		description: 'Safe for work and easy to draw.',
		topics: ['fun'],
		kidFriendly: true,
		words: plain([
			'stapler',
			'coffee run',
			'reply all',
			'sticky note',
			'standing desk',
			'video call',
			'whiteboard',
			'paper jam',
			'lunch thief',
			'name badge',
			'swivel chair',
			'water cooler',
			'out of office',
			'spreadsheet',
			'fire drill',
		]),
	},
	{
		title: 'BIO 110: cell parts',
		description: 'Organelles and what they do, for the first unit test.',
		topics: ['school'],
		kidFriendly: true,
		words: defined({
			nucleus: "Holds the cell's DNA and tells the rest of the cell what to do.",
			mitochondria: 'Turns food into energy the cell can use.',
			'cell membrane': 'A thin, bendy wall around the cell that lets food and water in and keeps harmful things out.',
			ribosome: 'Builds proteins by reading instructions copied from DNA.',
			chloroplast: 'Catches sunlight to make sugar. Only plant cells have them.',
			vacuole: 'A storage sac for water, food and waste.',
			'Golgi apparatus': 'Packs proteins and sends them where they need to go.',
			cytoplasm: 'The jelly that fills the cell and holds the parts in place.',
			lysosome: 'Breaks down waste and worn-out parts.',
			'cell wall': 'A stiff outer layer in plant cells that keeps their shape.',
			'endoplasmic reticulum': 'Folded tubes that move proteins and fats around the cell.',
			centriole: 'Helps pull the chromosomes apart when a cell divides.',
		}),
	},
	{
		title: 'Spanish 2: kitchen',
		description: 'Kitchen words in Spanish, with the English as the definition.',
		topics: ['languages', 'school'],
		kidFriendly: true,
		words: defined({
			'la sartén': 'frying pan',
			'el horno': 'oven',
			'la cuchara': 'spoon',
			'la nevera': 'fridge',
			'el tenedor': 'fork',
			'el cuchillo': 'knife',
			'la olla': 'pot',
			'el vaso': 'glass',
			'la taza': 'cup',
			'el plato': 'plate',
			'la estufa': 'stove',
			'el fregadero': 'sink',
		}),
	},
	{
		title: 'Road trip',
		description: 'Things you see out the car window.',
		topics: ['game-night', 'fun'],
		kidFriendly: true,
		words: plain([
			'gas station',
			'billboard',
			'toll booth',
			'windmill',
			'rest stop',
			'tractor',
			'speed bump',
			'water tower',
			'detour sign',
			'cow field',
			'tunnel',
			'motorhome',
			'roadside diner',
			'flat tire',
			'bridge',
		]),
	},
	{
		title: 'War and Peace, Part 1',
		description: 'People, places and things from Part 1 only, so nobody gets spoiled.',
		topics: ['books'],
		kidFriendly: false,
		words: defined({
			'Pierre Bezukhov': 'Awkward, kind, and newly back from abroad.',
			'Anna Pavlovna': 'Hosts the soirée that opens the book.',
			soirée: 'An evening party in a drawing room.',
			'Prince Andrei': 'Tired of society and about to leave for the war.',
			'Natasha Rostova': 'Thirteen, lively, and at her own name-day party.',
			'the bear': 'Tied to a policeman in a prank that gets people sent away.',
			'name day': 'The feast of the saint you are named after.',
			inheritance: 'What everyone is waiting for at the old count’s bedside.',
			'Bald Hills': 'The old prince’s country estate.',
			'the portfolio': 'The case with the will that people fight over.',
		}),
	},
	{
		title: 'The Wind-Up Bird Chronicle, Book 1',
		description: 'For our book club. Book 1 only.',
		topics: ['books'],
		kidFriendly: false,
		words: plain([
			'the missing cat',
			'the dry well',
			'wind-up bird',
			'spaghetti',
			'the alley',
			'blue tissue',
			'polka-dot tie',
			'the phone call',
			'wig survey',
			'the empty house',
			'bird statue',
			'lemon drops',
		]),
	},
	{
		title: 'French 1: around town',
		description: 'Places in a town, in French.',
		topics: ['languages'],
		kidFriendly: true,
		words: defined({
			'la boulangerie': 'bakery',
			'la gare': 'train station',
			'la bibliothèque': 'library',
			'le marché': 'market',
			'la pharmacie': 'pharmacy',
			'le pont': 'bridge',
			'la mairie': 'town hall',
			"l'école": 'school',
			'le musée': 'museum',
			'la poste': 'post office',
		}),
	},
];

let shared = 0;
for (const [index, pack] of PACKS.entries()) {
	const response = await fetch(`${base}/community/packs`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', 'X-Device': `seed-device-number-${String(index).padStart(4, '0')}` },
		body: JSON.stringify({ draft: { ...pack, showName: false } }),
	});
	const body = await response.json().catch(() => ({}));
	if (response.ok) shared += 1;
	console.log(response.ok ? `shared: ${pack.title}` : `skipped: ${pack.title} (${body.error ?? response.status})`);
}
console.log(`${shared} of ${PACKS.length} packs shared to ${base}`);
