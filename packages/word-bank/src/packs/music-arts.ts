import type { WordPackData } from '../play/types'

/**
 * Curated `music-arts` pack. Ids derive from `music-arts/<slug(term)>`; never rename a
 * term in place — deactivate it and add a new entry instead.
 */
export const MUSIC_ARTS_PACK: WordPackData = {
  id: 'music-arts',
  words: [
    // Easy
    {
      term: 'guitar',
      difficulty: 'easy',
      definition:
        'An instrument with six strings and a long neck that you strum or pluck.',
    },
    {
      term: 'drum',
      difficulty: 'easy',
      definition:
        'A hollow, round instrument you beat with sticks or your hands.',
    },
    {
      term: 'piano',
      difficulty: 'easy',
      definition:
        'A large instrument with rows of black and white keys you press to play.',
    },
    {
      term: 'violin',
      difficulty: 'easy',
      definition:
        'A small wooden stringed instrument held under the chin and played with a bow.',
    },
    {
      term: 'trumpet',
      difficulty: 'easy',
      definition:
        'A shiny brass horn with three buttons that you blow into to play loud notes.',
    },
    {
      term: 'flute',
      difficulty: 'easy',
      definition:
        'A long, thin metal instrument held sideways and played by blowing across a hole.',
    },
    {
      term: 'harp',
      difficulty: 'easy',
      definition:
        'A tall, curved frame strung with many strings that you pluck with your fingers.',
    },
    {
      term: 'microphone',
      difficulty: 'easy',
      definition: 'A device you speak or sing into to make your voice louder.',
      aliases: ['mic'],
    },
    {
      term: 'music note',
      difficulty: 'easy',
      definition:
        'A symbol shaped like a dot with a stem and a flag, used to write down a song.',
      aliases: ['musical note', 'note'],
    },
    {
      term: 'headphones',
      difficulty: 'easy',
      definition:
        'A pair of small speakers worn over your ears so you can listen privately.',
    },
    {
      term: 'radio',
      difficulty: 'easy',
      definition:
        'A box with an antenna and dials that plays songs and news sent through the air.',
    },
    {
      term: 'paintbrush',
      difficulty: 'easy',
      definition:
        'A stick with soft bristles at one end, used to spread color on paper or canvas.',
    },
    {
      term: 'crayon',
      difficulty: 'easy',
      definition: 'A stick of colored wax that kids use to color in pictures.',
    },
    {
      term: 'palette',
      difficulty: 'easy',
      definition:
        'A flat board with a thumb hole where a painter mixes blobs of color.',
      aliases: ['paint palette'],
    },
    {
      term: 'glue',
      difficulty: 'easy',
      definition: 'A sticky liquid that holds paper and craft pieces together.',
    },
    {
      term: 'ball of yarn',
      difficulty: 'easy',
      definition:
        'A round bundle of soft, thick thread used for knitting and loved by kittens.',
      aliases: ['yarn'],
    },
    {
      term: 'coloring book',
      difficulty: 'easy',
      definition:
        'Pages of black outline pictures waiting to be filled in with crayons.',
    },
    {
      term: 'triangle',
      difficulty: 'easy',
      definition:
        'A metal bar bent into a three-sided shape that rings when tapped with a rod.',
    },
    {
      term: 'xylophone',
      difficulty: 'easy',
      definition:
        'An instrument with a row of wooden or metal bars you hit with little mallets.',
    },
    {
      term: 'maraca',
      difficulty: 'easy',
      definition:
        'A rattle on a handle, filled with beads, that you shake to keep the beat.',
    },
    {
      term: 'tambourine',
      difficulty: 'easy',
      definition:
        'A small hand drum with metal jingles around its edge that you shake or tap.',
    },
    {
      term: 'clown',
      difficulty: 'easy',
      definition:
        'A circus performer with a red nose, face paint, giant shoes, and silly tricks.',
    },
    {
      term: 'ballerina',
      difficulty: 'easy',
      definition:
        'A dancer in a tutu who spins and balances on the tips of her toes.',
      aliases: ['ballet dancer'],
    },
    {
      term: 'puppet',
      difficulty: 'easy',
      definition:
        'A doll that a performer moves with a hand inside it or with strings.',
    },
    {
      term: 'magician',
      difficulty: 'easy',
      definition:
        'A performer in a top hat who pulls rabbits out of hats and makes things vanish.',
    },
    {
      term: 'disco ball',
      difficulty: 'easy',
      definition:
        'A spinning sphere covered in tiny mirrors that scatters sparkles across a dance floor.',
      aliases: ['mirror ball'],
    },
    {
      term: 'spotlight',
      difficulty: 'easy',
      definition:
        'A bright, narrow beam of light that follows a performer around a stage.',
    },
    {
      term: 'cymbal',
      difficulty: 'easy',
      definition:
        'A thin, round brass plate that crashes loudly when struck with a stick.',
    },
    {
      term: 'drum set',
      difficulty: 'easy',
      definition:
        'A whole kit of drums and crashing brass plates arranged around one stool.',
      aliases: ['drum kit'],
    },
    {
      term: 'sock puppet',
      difficulty: 'easy',
      definition:
        'A sock pulled over your hand with button eyes so it can chat and sing.',
    },
    {
      term: 'tutu',
      difficulty: 'easy',
      definition:
        'A puffy, frilly skirt that sticks straight out, worn by ballet dancers.',
    },
    {
      term: 'clown nose',
      difficulty: 'easy',
      definition:
        'A squishy red ball stuck on the end of your face for a goofy circus look.',
    },
    {
      term: 'stick figure',
      difficulty: 'easy',
      definition:
        'The simplest person you can sketch, just a circle head and five straight lines.',
    },
    {
      term: 'smiley face',
      difficulty: 'easy',
      definition: 'A yellow circle with two dot eyes and a big curved grin.',
    },
    {
      term: 'pinwheel',
      difficulty: 'easy',
      definition:
        'A paper star on a stick that spins around when the wind blows on it.',
    },
    {
      term: 'paper boat',
      difficulty: 'easy',
      definition:
        'A little folded sailing craft made from a sheet of notebook paper.',
    },
    {
      term: 'ballet shoes',
      difficulty: 'easy',
      definition:
        "Soft pink slippers with ribbons that wrap up a dancer's ankles.",
      aliases: ['ballet slippers'],
    },
    {
      term: 'banjo',
      difficulty: 'easy',
      definition:
        'A twangy stringed instrument with a round, drum-like body and a long neck.',
    },
    {
      term: 'concert',
      difficulty: 'easy',
      definition:
        'A big show where a band plays music on stage for a cheering crowd.',
    },

    // Medium
    {
      term: 'saxophone',
      difficulty: 'medium',
      definition: 'A curved metal horn with many keys, famous in jazz music.',
      aliases: ['sax'],
    },
    {
      term: 'trombone',
      difficulty: 'medium',
      definition: 'A brass horn you play by sliding a long tube in and out.',
    },
    {
      term: 'tuba',
      difficulty: 'medium',
      definition:
        'A huge, deep-sounding brass horn with a wide bell that points up.',
    },
    {
      term: 'accordion',
      difficulty: 'medium',
      definition:
        'A boxy instrument with pleated folds that you squeeze in and out while pressing keys.',
    },
    {
      term: 'harmonica',
      difficulty: 'medium',
      definition:
        'A small instrument with a row of holes that you slide across your lips and blow into.',
    },
    {
      term: 'bagpipe',
      difficulty: 'medium',
      definition:
        'An instrument with a puffy air sack and several long tubes, played by blowing and squeezing.',
    },
    {
      term: 'gong',
      difficulty: 'medium',
      definition:
        'A giant metal disc hanging in a frame that booms when struck with a mallet.',
    },
    {
      term: 'jukebox',
      difficulty: 'medium',
      definition:
        'A big, glowing machine in a diner that plays the song you pick after you drop in a coin.',
    },
    {
      term: 'record player',
      difficulty: 'medium',
      definition:
        'A machine with a spinning platter and a needle that plays big black vinyl discs.',
      aliases: ['turntable'],
    },
    {
      term: 'boombox',
      difficulty: 'medium',
      definition:
        'A large portable stereo with two big speakers and a handle, often carried on a shoulder.',
    },
    {
      term: 'cassette tape',
      difficulty: 'medium',
      definition:
        'A small plastic case holding two little reels of ribbon that stores recorded songs.',
      aliases: ['cassette'],
    },
    {
      term: 'sheet music',
      difficulty: 'medium',
      definition:
        'Pages printed with lines and notes that tell musicians what to play.',
    },
    {
      term: 'music box',
      difficulty: 'medium',
      definition:
        'A little wind-up case that plays a tinkly tune, often with a tiny dancer spinning on top.',
    },
    {
      term: 'easel',
      difficulty: 'medium',
      definition:
        'A tall three-legged stand that holds a canvas while an artist paints.',
    },
    {
      term: 'sketchbook',
      difficulty: 'medium',
      definition:
        'A bound pad of blank pages for doodling and practicing drawings.',
    },
    {
      term: 'sculpture',
      difficulty: 'medium',
      definition:
        'A work of art carved or molded from stone, clay, or metal into a solid shape.',
      aliases: ['statue'],
    },
    {
      term: 'pottery wheel',
      difficulty: 'medium',
      definition:
        'A spinning round table where you shape wet clay into bowls and vases with your hands.',
    },
    {
      term: 'origami',
      difficulty: 'medium',
      definition:
        'The art of folding a single sheet of paper into shapes like cranes and frogs.',
    },
    {
      term: 'quilt',
      difficulty: 'medium',
      definition:
        'A warm bed cover made by sewing many colorful fabric squares together.',
    },
    {
      term: 'glitter',
      difficulty: 'medium',
      definition:
        'Tiny shiny flakes that kids sprinkle onto glue to make their crafts sparkle.',
    },
    {
      term: 'googly eye',
      difficulty: 'medium',
      definition:
        'A little plastic circle with a loose black pupil that wobbles, stuck onto crafts for fun.',
    },
    {
      term: 'sidewalk chalk',
      difficulty: 'medium',
      definition:
        'Fat, colorful sticks kids use to draw pictures on the pavement outside.',
      aliases: ['chalk'],
    },
    {
      term: 'finger painting',
      difficulty: 'medium',
      definition:
        'Making a messy picture by dipping your hands straight into wet colors.',
    },
    {
      term: 'face painting',
      difficulty: 'medium',
      definition:
        "Brushing colorful designs like tiger stripes or butterflies onto someone's cheeks.",
    },
    {
      term: 'comic strip',
      difficulty: 'medium',
      definition:
        'A short story told in a row of drawn boxes with speech bubbles.',
    },
    {
      term: 'tie-dye',
      difficulty: 'medium',
      definition:
        'Twisting and banding a white shirt, then soaking it in colors to make swirly patterns.',
    },
    {
      term: 'wind chime',
      difficulty: 'medium',
      definition:
        'Hanging metal tubes that ring softly when a breeze knocks them together.',
    },
    {
      term: 'friendship bracelet',
      difficulty: 'medium',
      definition:
        'A woven band of colorful string that you make and give to a buddy.',
    },
    {
      term: 'scrapbook',
      difficulty: 'medium',
      definition:
        'An album where you glue photos, tickets, and stickers to save memories.',
    },
    {
      term: 'rock star',
      difficulty: 'medium',
      definition:
        'A famous, wild performer who plays loud guitar music for screaming fans.',
    },
    {
      term: 'bongo drums',
      difficulty: 'medium',
      definition:
        'A pair of small joined drums held between the knees and slapped with your hands.',
      aliases: ['bongos'],
    },
    {
      term: 'cello',
      difficulty: 'medium',
      definition:
        'A big wooden stringed instrument you sit behind and play with a bow, like a giant violin.',
    },
    {
      term: 'ukulele',
      difficulty: 'medium',
      definition: 'A tiny four-stringed guitar that sounds sunny and cheerful.',
      aliases: ['uke'],
    },
    {
      term: 'kazoo',
      difficulty: 'medium',
      definition: 'A small tube you hum into to make a silly buzzing sound.',
    },
    {
      term: 'recorder',
      difficulty: 'medium',
      definition:
        'A plastic school instrument you blow into while covering holes with your fingers.',
    },
    {
      term: 'cowbell',
      difficulty: 'medium',
      definition:
        "A metal bell from a farm animal's neck that drummers clonk with a stick.",
    },
    {
      term: 'slide whistle',
      difficulty: 'medium',
      definition:
        'A tube with a plunger you slide up and down to make zany wheee sounds.',
    },
    {
      term: 'french horn',
      difficulty: 'medium',
      definition:
        'A brass instrument whose tube coils around in circles and ends in a wide bell.',
    },
    {
      term: 'clarinet',
      difficulty: 'medium',
      definition:
        'A long black woodwind with silver keys and a reed you blow into.',
    },
    {
      term: 'pan flute',
      difficulty: 'medium',
      definition:
        'A row of hollow tubes of different lengths tied together and blown across the top.',
      aliases: ['pan pipes'],
    },
    {
      term: 'music stand',
      difficulty: 'medium',
      definition:
        'A tall, skinny metal holder that props up pages of notes for a player.',
    },
    {
      term: 'pipe organ',
      difficulty: 'medium',
      definition:
        'A giant keyboard instrument with rows of tall metal tubes that make booming notes.',
    },
    {
      term: 'guitar pick',
      difficulty: 'medium',
      definition: 'A small plastic triangle used to strum or pluck strings.',
    },
    {
      term: 'conductor',
      difficulty: 'medium',
      definition:
        'The leader who waves a baton in front of an orchestra to keep everyone in time.',
    },
    {
      term: 'glue gun',
      difficulty: 'medium',
      definition:
        'A trigger tool that melts sticks of goo to stick crafts together.',
      aliases: ['hot glue gun'],
    },
    {
      term: 'pipe cleaner',
      difficulty: 'medium',
      definition:
        'A fuzzy, bendy wire that kids twist into animals and shapes.',
    },
    {
      term: 'macaroni necklace',
      difficulty: 'medium',
      definition:
        'A string of dry noodles, maybe painted, made by a kid as a gift.',
    },
    {
      term: 'paper doll',
      difficulty: 'medium',
      definition:
        'A flat cutout person you can dress up in paper outfits with folding tabs.',
    },
    {
      term: 'paper fan',
      difficulty: 'medium',
      definition:
        'A sheet folded back and forth like an accordion and spread out to cool your face.',
    },
    {
      term: 'color wheel',
      difficulty: 'medium',
      definition:
        'A circle split into rainbow slices that shows how colors mix.',
    },
    {
      term: 'watercolor',
      difficulty: 'medium',
      definition:
        'A tray of little paint cakes you wet with a brush for soft, runny pictures.',
    },
    {
      term: 'graffiti',
      difficulty: 'medium',
      definition:
        'Bright spray-painted words and pictures covering a city wall.',
    },
    {
      term: 'dance floor',
      difficulty: 'medium',
      definition:
        'A glowing checkered square under a disco ball where everyone shows off their moves.',
    },
    {
      term: 'connect the dots',
      difficulty: 'medium',
      definition:
        'A puzzle where you join numbered points with lines to reveal a picture.',
    },
    {
      term: 'shadow puppet',
      difficulty: 'medium',
      definition:
        'A bunny or bird shape made by hands held in front of a light and cast on the wall.',
      aliases: ['hand shadow'],
    },
    {
      term: 'theater masks',
      difficulty: 'medium',
      definition:
        'The pair of smiling and frowning faces that stand for comedy and tragedy.',
      aliases: ['drama masks'],
    },
    {
      term: "director's chair",
      difficulty: 'medium',
      definition:
        "A folding canvas seat with the boss's name on the back, used on a movie set.",
    },
    {
      term: 'clown car',
      difficulty: 'medium',
      definition:
        'A tiny circus auto that somehow keeps letting out one clown after another.',
    },
    {
      term: 'rubber chicken',
      difficulty: 'medium',
      definition:
        'A floppy, squeaky fake bird that comedians wave around for laughs.',
    },
    {
      term: 'trapeze',
      difficulty: 'medium',
      definition:
        'A swinging bar hung high under a circus tent where acrobats fly and flip.',
    },
    {
      term: 'chicken dance',
      difficulty: 'medium',
      definition:
        'A goofy party routine of flapping your arms like wings, wiggling, and clapping.',
    },
    {
      term: 'bubble machine',
      difficulty: 'medium',
      definition:
        'A little box with a fan that fills a party with floating soap globes.',
    },
    {
      term: 'opera glasses',
      difficulty: 'medium',
      definition:
        'Tiny fancy binoculars on a stick for seeing the stage from a faraway seat.',
    },
    {
      term: 'strongman',
      difficulty: 'medium',
      definition:
        'A mustached circus performer lifting a huge barbell high over his head.',
    },
    {
      term: 'squirting flower',
      difficulty: 'medium',
      definition:
        "A fake bloom pinned to a clown's jacket that sprays water when you sniff it.",
    },

    // Hard
    {
      term: 'orchestra',
      difficulty: 'hard',
      definition:
        'A large group of musicians playing violins, horns, and drums together, led by a conductor.',
    },
    {
      term: 'choir',
      difficulty: 'hard',
      definition:
        'A group of singers who perform together, often in matching robes.',
    },
    {
      term: 'marching band',
      difficulty: 'hard',
      definition:
        'Musicians in matching uniforms who play while stepping in rows, like in a parade.',
    },
    {
      term: 'breakdancing',
      difficulty: 'hard',
      definition:
        'A street dance with fast spins on the floor, sometimes even on your head.',
      aliases: ['breakdance'],
    },
    {
      term: 'tap dancing',
      difficulty: 'hard',
      definition:
        'Stepping to music in special shoes with metal plates that click on the floor.',
      aliases: ['tap dance'],
    },
    {
      term: 'mime',
      difficulty: 'hard',
      definition:
        'A silent performer with a white painted face who pretends to be stuck in an invisible box.',
    },
    {
      term: 'air guitar',
      difficulty: 'hard',
      definition:
        'Pretending to rock out on a stringed instrument that is not really there.',
    },
    {
      term: 'one-man band',
      difficulty: 'hard',
      definition:
        'A single performer playing many instruments strapped to their body at once.',
      aliases: ['one-person band'],
    },
    {
      term: 'lullaby',
      difficulty: 'hard',
      definition: 'A soft, gentle song sung to help a baby fall asleep.',
    },
    {
      term: 'karaoke',
      difficulty: 'hard',
      definition:
        'Singing along to the words of a song shown on a screen, just for fun.',
    },
    {
      term: 'opera singer',
      difficulty: 'hard',
      definition:
        'A performer who sings dramatic stories in a powerful voice, often hitting very high notes.',
    },
    {
      term: 'standing ovation',
      difficulty: 'hard',
      definition: 'When a whole audience rises to its feet and claps loudly.',
    },
    {
      term: 'stage fright',
      difficulty: 'hard',
      definition:
        'Feeling scared and shaky right before you perform in front of a crowd.',
    },
    {
      term: 'jazz hands',
      difficulty: 'hard',
      definition:
        'Spreading your fingers wide and wiggling them at the audience while you perform.',
    },
    {
      term: 'conga line',
      difficulty: 'hard',
      definition:
        'A party dance where a long chain of people hold the waist of the person ahead.',
    },
    {
      term: 'talent show',
      difficulty: 'hard',
      definition:
        'An event where people take turns on stage showing off singing, dancing, or tricks.',
    },
    {
      term: 'paint by numbers',
      difficulty: 'hard',
      definition:
        'An art kit where each small area of a picture is labeled with the color to fill in.',
    },
    {
      term: 'self-portrait',
      difficulty: 'hard',
      definition:
        'A picture an artist makes of their own face, often while looking in a mirror.',
    },
    {
      term: 'mural',
      difficulty: 'hard',
      definition:
        'A huge painting made right on the side of a wall or building.',
    },
    {
      term: 'stained glass',
      difficulty: 'hard',
      definition:
        'Colorful see-through pieces joined with dark lines to form a picture in a window.',
    },
    {
      term: 'ventriloquist',
      difficulty: 'hard',
      definition:
        'A performer with a wooden dummy on their knee who talks without moving their lips.',
    },
    {
      term: 'metronome',
      difficulty: 'hard',
      definition:
        'A ticking pyramid box with a swinging arm that keeps a steady beat for practice.',
    },
    {
      term: 'drum roll',
      difficulty: 'hard',
      definition:
        'A fast, rumbling rat-a-tat on a snare that builds suspense before a big reveal.',
    },
    {
      term: 'audition',
      difficulty: 'hard',
      definition:
        'Nervously singing or acting for a row of judges to try to win a part.',
    },
    {
      term: 'ballroom dancing',
      difficulty: 'hard',
      definition:
        'A fancy pair gliding and twirling across a shiny floor in a gown and tuxedo.',
    },
    {
      term: 'line dancing',
      difficulty: 'hard',
      definition:
        'A row of people in cowboy boots stepping and stomping in the same pattern.',
    },
    {
      term: 'dance-off',
      difficulty: 'hard',
      definition:
        'Two people taking turns busting out their best moves to see who wins.',
    },
    {
      term: 'flash mob',
      difficulty: 'hard',
      definition:
        'A crowd of strangers suddenly bursting into the same routine in a public place.',
    },
    {
      term: 'duet',
      difficulty: 'hard',
      definition:
        'Two singers sharing one song, sometimes sharing a microphone too.',
    },
    {
      term: 'barbershop quartet',
      difficulty: 'hard',
      definition:
        'Four singers in striped vests and straw hats harmonizing together.',
    },
    {
      term: 'masterpiece',
      difficulty: 'hard',
      definition:
        'A famous, priceless painting in a fancy gold frame behind a velvet rope.',
    },
    {
      term: 'still life',
      difficulty: 'hard',
      definition: 'A painting of a bowl of fruit and a vase set on a table.',
    },
    {
      term: 'abstract art',
      difficulty: 'hard',
      definition:
        'A picture of wild splatters, blobs, and shapes that does not look like anything real.',
    },
    {
      term: 'mosaic',
      difficulty: 'hard',
      definition:
        'A picture made by gluing together lots of tiny colored tiles or glass bits.',
    },
    {
      term: 'living statue',
      difficulty: 'hard',
      definition:
        'A street performer painted head to toe in silver who stands perfectly still.',
    },
    {
      term: 'disappearing act',
      difficulty: 'hard',
      definition:
        'A magician waves a wand and the assistant in the box is suddenly gone.',
    },
    {
      term: 'stand-up comedy',
      difficulty: 'hard',
      definition:
        'A performer with a microphone telling jokes on stage while the audience laughs.',
    },
    {
      term: 'clapperboard',
      difficulty: 'hard',
      definition:
        'The black-and-white striped board snapped shut right before a movie scene starts.',
      aliases: ['clapboard'],
    },
    {
      term: 'rap battle',
      difficulty: 'hard',
      definition:
        'Two rhymers trading clever lines into microphones while the crowd cheers.',
    },
    {
      term: 'curtain call',
      difficulty: 'hard',
      definition:
        'Actors stepping back out in front of the stage drapes to bow after the show.',
    },
    {
      term: 'caricature',
      difficulty: 'hard',
      definition:
        'A funny portrait that draws someone with a giant head and exaggerated features.',
    },
    {
      term: 'silhouette',
      difficulty: 'hard',
      definition:
        'A solid black outline of a face or shape against a bright background.',
    },
    {
      term: 'cave painting',
      difficulty: 'hard',
      definition:
        'Ancient pictures of hunters and animals drawn on rock walls long ago.',
    },
    {
      term: 'flip book',
      difficulty: 'hard',
      definition:
        'A pad of pages with slightly different doodles that seem to move when you thumb through fast.',
    },
    {
      term: 'pop-up book',
      difficulty: 'hard',
      definition:
        'A storybook whose paper scenes spring up and stand tall when you open the pages.',
    },
    {
      term: 'school play',
      difficulty: 'hard',
      definition:
        'Kids on a stage dressed as trees, animals, and kings while parents film.',
    },
    {
      term: 'piano recital',
      difficulty: 'hard',
      definition:
        'A nervous kid playing the keys on stage for a room of proud families.',
    },
    {
      term: 'campfire song',
      difficulty: 'hard',
      definition:
        'Everyone singing along around the flames while someone strums a guitar.',
    },
    {
      term: 'plate spinning',
      difficulty: 'hard',
      definition:
        'Keeping dishes twirling on top of tall sticks, a classic circus act.',
    },
    {
      term: 'invisible box',
      difficulty: 'hard',
      definition:
        'A mime pressing flat palms against pretend walls, trapped inside nothing at all.',
    },
  ],
}
