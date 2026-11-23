import type { WordPackData } from '../play/types'

/**
 * Curated `history` pack, a subcategory of Society. Ids derive from
 * `history/<slug(term)>`; never rename a term in place — deactivate it and add a
 * new entry instead.
 */
export const HISTORY_PACK: WordPackData = {
  id: 'history',
  words: [
    // Easy
    {
      term: 'toga',
      difficulty: 'easy',
      definition:
        'A big white sheet wrapped around the body and over one shoulder, worn in ancient times.',
    },
    {
      term: 'quill',
      difficulty: 'easy',
      definition:
        'A long feather with a sharpened tip, dipped in ink to write letters long ago.',
      aliases: ['feather pen'],
    },
    {
      term: 'stone wheel',
      difficulty: 'easy',
      definition: 'A chunky round wheel chiseled out of rock by cave people.',
    },
    {
      term: 'torch',
      difficulty: 'easy',
      definition:
        'A wooden stick with a flame burning on top, carried through dark castle halls.',
    },
    {
      term: 'covered wagon',
      difficulty: 'easy',
      definition:
        'A wooden cart with a round white cloth roof, pulled across the prairie by oxen.',
    },
    {
      term: 'anvil',
      difficulty: 'easy',
      definition:
        'A heavy iron block that a blacksmith hammers glowing hot metal on.',
    },
    {
      term: 'goblet',
      difficulty: 'easy',
      definition:
        'A fancy metal cup with a long stem that kings drank from at feasts.',
    },
    {
      term: 'lasso',
      difficulty: 'easy',
      definition:
        'A rope with a big loop that a cowboy twirls over his head to catch a calf.',
    },
    {
      term: 'stone tablet',
      difficulty: 'easy',
      definition:
        'A flat slab of rock with words chiseled into it, the oldest kind of notebook.',
    },
    {
      term: 'pocket watch',
      difficulty: 'easy',
      definition:
        'A round clock on a chain that a gentleman pulls out of his vest pocket.',
    },
    {
      term: 'lantern',
      difficulty: 'easy',
      definition:
        'A metal box with glass sides and a candle glowing inside, carried by its handle.',
    },
    {
      term: 'carriage',
      difficulty: 'easy',
      definition:
        'A fancy box on big wheels pulled by horses, with a driver perched up front.',
    },
    {
      term: 'ice age',
      difficulty: 'easy',
      definition:
        'Shivering cave people in furs beside a woolly mammoth, back when snow covered the world.',
    },
    {
      term: 'wild west',
      difficulty: 'easy',
      definition:
        'Cowboys, tumbleweeds, cacti and a dusty frontier town with a sheriff, long ago.',
      aliases: ['old west'],
    },
    {
      term: 'family tree',
      difficulty: 'easy',
      definition:
        'A tree with little framed faces of grandparents and cousins hanging from its branches.',
    },
    {
      term: 'abacus',
      difficulty: 'easy',
      definition:
        'An old counting frame with rows of beads that slide along wires.',
    },
    {
      term: 'hieroglyphics',
      difficulty: 'easy',
      definition:
        'Ancient picture writing of birds, eyes and snakes carved on tomb walls.',
      aliases: ['hieroglyphs'],
    },
    // Medium
    {
      term: 'powdered wig',
      difficulty: 'medium',
      definition:
        'A tall curly white wig with a ponytail bow, worn by fancy gentlemen long ago.',
    },
    {
      term: 'papyrus',
      difficulty: 'medium',
      definition:
        'Paper made long ago from river reeds, rolled up and painted with pictures.',
    },
    {
      term: 'butter churn',
      difficulty: 'medium',
      definition:
        'A tall wooden bucket with a stick you pump up and down to turn cream into butter.',
    },
    {
      term: 'washboard',
      difficulty: 'medium',
      definition:
        'A ridged metal board that people scrubbed dirty clothes on before washing machines.',
    },
    {
      term: 'gramophone',
      difficulty: 'medium',
      definition:
        'A wind-up music player with a giant flower-shaped horn on top.',
      aliases: ['phonograph'],
    },
    {
      term: 'carrier pigeon',
      difficulty: 'medium',
      definition:
        'A pigeon flying off with a tiny rolled-up note tied to its leg.',
    },
    {
      term: 'laurel wreath',
      difficulty: 'medium',
      definition:
        'A ring of leaves worn on the head by ancient champions and emperors.',
    },
    {
      term: 'stone circle',
      difficulty: 'medium',
      definition:
        'A ring of giant standing stones in a grassy field, set up by ancient people.',
    },
    {
      term: 'philosopher',
      difficulty: 'medium',
      definition:
        'A bearded thinker in a toga, stroking his chin and pondering big questions.',
    },
    {
      term: 'dunce cap',
      difficulty: 'medium',
      definition:
        'A tall pointy paper hat that a naughty student had to wear in the corner of old classrooms.',
    },
    {
      term: 'stone age',
      difficulty: 'medium',
      definition:
        'Cave people with rock tools, chunky wheels and fur clothes, long before metal.',
    },
    {
      term: 'steam engine',
      difficulty: 'medium',
      definition:
        'A huge puffing iron machine that boils water to power old trains and factories.',
      aliases: ['steam locomotive'],
    },
    {
      term: 'bell-bottoms',
      difficulty: 'medium',
      definition:
        'Groovy old pants that flare out wide at the ankle like a bell.',
    },
    {
      term: 'hoop skirt',
      difficulty: 'medium',
      definition:
        'A giant round skirt held out by rings underneath, too wide to fit through doors.',
    },
    {
      term: 'steamboat',
      difficulty: 'medium',
      definition:
        'A riverboat with a big paddle wheel at the back and tall chimneys puffing smoke.',
      aliases: ['paddle steamer'],
    },
    {
      term: 'medieval feast',
      difficulty: 'medium',
      definition:
        "A long candlelit castle table piled with roast meat, bread and goblets for the king's guests.",
      aliases: ['feast'],
    },
    {
      term: 'flying machine',
      difficulty: 'medium',
      definition:
        'A rickety old contraption with flapping cloth wings and pedals, built before airplanes.',
    },
    {
      term: 'camel caravan',
      difficulty: 'medium',
      definition:
        'A long line of camels loaded with bags and rugs, trudging across the desert to trade.',
    },
    {
      term: 'organ grinder',
      difficulty: 'medium',
      definition:
        'A street musician cranking a music box on wheels while a little monkey collects coins.',
    },
    {
      term: 'general store',
      difficulty: 'medium',
      definition:
        'An old wooden shop with barrels, candy jars and a stove where a whole town bought supplies.',
    },
    {
      term: 'ear trumpet',
      difficulty: 'medium',
      definition:
        'A big horn-shaped tube held up to one ear that helped people hear before hearing aids.',
    },
    {
      term: 'tapestry',
      difficulty: 'medium',
      definition:
        'A huge woven picture of knights and unicorns hanging on a cold castle wall.',
    },
    {
      term: 'loom',
      difficulty: 'medium',
      definition:
        'A big wooden frame with crisscrossing threads for weaving cloth by hand.',
    },
    {
      term: 'poodle skirt',
      difficulty: 'medium',
      definition:
        'A swishy old-fashioned skirt with a fluffy dog stitched on it, worn to dance in.',
    },
    {
      term: 'prospector',
      difficulty: 'medium',
      definition:
        'A scruffy old miner with a pickaxe, a mule and a pan for sifting gold from a stream.',
    },
    {
      term: 'handlebar mustache',
      difficulty: 'medium',
      definition:
        'A big curly mustache whose ends twist up like the grips on a bike.',
    },
    {
      term: 'phone book',
      difficulty: 'medium',
      definition:
        "A fat paper book listing everybody's number, from the days before smartphones.",
    },
    {
      term: 'antique',
      difficulty: 'medium',
      definition:
        'A dusty old clock or vase worth a fortune just because it is so very old.',
    },
    {
      term: 'royal portrait',
      difficulty: 'medium',
      definition:
        'A stiff king in a puffy collar posing inside a giant gold picture frame.',
    },
    {
      term: 'old photo',
      difficulty: 'medium',
      definition:
        'A stiff, unsmiling family in a faded brownish picture from long ago.',
      aliases: ['old photograph'],
    },
    // Hard
    {
      term: 'telegraph',
      difficulty: 'hard',
      definition:
        'An old machine that tapped out messages in beeps and dots along a long wire.',
    },
    {
      term: 'silent movie',
      difficulty: 'hard',
      definition:
        'An old black and white film with no talking, just title cards and a piano playing.',
    },
    {
      term: 'timeline',
      difficulty: 'hard',
      definition:
        'A long line across the page with dates and tiny pictures marking events in order.',
    },
    {
      term: 'dark ages',
      difficulty: 'hard',
      definition:
        'Knights and peasants groping around a gloomy old village by candlelight.',
    },
    {
      term: 'gold rush',
      difficulty: 'hard',
      definition:
        'Crowds of miners racing to a river with pans, all hoping to strike it rich.',
    },
    {
      term: 'discovering fire',
      difficulty: 'hard',
      definition:
        'A cave person jumping back in amazement as sparks from two sticks burst into flames.',
    },
    {
      term: 'good old days',
      difficulty: 'hard',
      definition:
        'Grandpa in a rocking chair telling everyone how much better things were back then.',
    },
    {
      term: 'horseless carriage',
      difficulty: 'hard',
      definition:
        'One of the very first cars, which looked like a buggy someone forgot to hitch a horse to.',
    },
    {
      term: 'aqueduct',
      difficulty: 'hard',
      definition:
        'A long stone bridge of arches that carried water across valleys to ancient cities.',
    },
    {
      term: 'lamplighter',
      difficulty: 'hard',
      definition:
        'A worker climbing a ladder at dusk to light each street lamp by hand.',
    },
    {
      term: 'land ho',
      difficulty: 'hard',
      definition:
        "A sailor in the crow's nest pointing and shouting as an island appears on the horizon.",
    },
    {
      term: 'flat earth',
      difficulty: 'hard',
      definition:
        'The old idea that the world is a flat plate, with ships tumbling off the edge.',
    },
    {
      term: 'first flight',
      difficulty: 'hard',
      definition:
        'A wobbly wooden plane hopping off a sandy hill for a few seconds in the air.',
    },
    {
      term: 'here be dragons',
      difficulty: 'hard',
      definition:
        'The warning on an old sea map, with a dragon doodled where nobody had explored yet.',
    },
    {
      term: 'reading by candlelight',
      difficulty: 'hard',
      definition:
        'Someone squinting at a book by the flicker of one tiny flame before light bulbs.',
    },
    {
      term: 'printing press',
      difficulty: 'hard',
      definition:
        'A big wooden machine that squashed inked letters onto paper to make the first books.',
    },
    {
      term: 'coat of arms',
      difficulty: 'hard',
      definition:
        'A decorated shield with lions, crowns and a motto that stands for a noble family.',
      aliases: ['family crest'],
    },
    {
      term: 'old school',
      difficulty: 'hard',
      definition:
        "Old-fashioned but still cool, like Grandpa's boombox in a creaky one-room schoolhouse.",
    },
    {
      term: 'cattle drive',
      difficulty: 'hard',
      definition:
        'Cowboys on horseback herding a huge line of cows across the dusty plains.',
    },
    {
      term: 'snake oil',
      difficulty: 'hard',
      definition:
        'A fake cure-all potion sold off the back of a wagon by a fast-talking salesman.',
    },
    {
      term: 'sea shanty',
      difficulty: 'hard',
      definition:
        'Sailors singing a loud song together while hauling ropes on the deck of an old ship.',
    },
    {
      term: 'history buff',
      difficulty: 'hard',
      definition:
        'A super-muscly bodybuilder in a toga with his nose buried in dusty old books.',
    },
    {
      term: 'hunter-gatherer',
      difficulty: 'hard',
      definition:
        'A cave person carrying a basket of berries in one hand and a fish in the other.',
    },
    {
      term: 'museum piece',
      difficulty: 'hard',
      definition:
        'Something so old-fashioned it belongs in a glass display case with a little label.',
    },
    {
      term: 'quilting bee',
      difficulty: 'hard',
      definition:
        'Neighbors sitting around one big patchwork blanket, all stitching and chatting at once.',
    },
    {
      term: 'family heirloom',
      difficulty: 'hard',
      definition:
        'A precious old treasure handed down from great-grandma to grandma to mom to you.',
    },
    {
      term: 'time traveler',
      difficulty: 'hard',
      definition:
        "A kid in sneakers and a hoodie stepping out of a glowing doorway into a knight's castle.",
    },
  ],
}
