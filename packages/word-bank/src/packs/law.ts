import type { WordPackData } from '../play/types'

/**
 * Curated `law` pack, a subcategory of Society. Ids derive from
 * `law/<slug(term)>`; never rename a term in place — deactivate it and add a
 * new entry instead.
 */
export const LAW_PACK: WordPackData = {
  id: 'law',
  words: [
    // Easy
    {
      term: 'gavel',
      difficulty: 'easy',
      definition:
        'A small wooden hammer a judge bangs on the desk to make everyone quiet.',
    },
    {
      term: 'handcuffs',
      difficulty: 'easy',
      definition:
        "Two shiny metal rings joined by a short chain that lock around a robber's wrists.",
    },
    {
      term: 'badge',
      difficulty: 'easy',
      definition:
        "A shiny metal star or shield pinned to a sheriff's or officer's shirt.",
    },
    {
      term: 'ball and chain',
      difficulty: 'easy',
      definition:
        "A heavy iron ball locked to a prisoner's ankle so he can only shuffle along.",
    },
    {
      term: 'siren',
      difficulty: 'easy',
      definition:
        'The flashing red and blue light on a police car roof that wails loudly.',
    },
    {
      term: 'rule book',
      difficulty: 'easy',
      definition:
        'A thick, serious book listing every single thing you are not allowed to do.',
    },
    {
      term: 'police dog',
      difficulty: 'easy',
      definition:
        'A brave German shepherd in a vest that sniffs out clues for officers.',
      aliases: ['sniffer dog'],
    },
    {
      term: 'police horse',
      difficulty: 'easy',
      definition:
        'A tall horse carrying an officer through the crowd at a parade.',
    },
    {
      term: 'police hat',
      difficulty: 'easy',
      definition:
        'A dark blue cap with a shiny badge on the front and a stiff black brim.',
      aliases: ['police cap'],
    },
    {
      term: 'wanted poster',
      difficulty: 'easy',
      definition:
        'A paper nailed to a post showing a scowling face and a big reward.',
    },
    {
      term: 'time-out',
      difficulty: 'easy',
      definition:
        'A grumpy kid sitting on a stool in the corner until they calm down.',
    },
    {
      term: 'hands up',
      difficulty: 'easy',
      definition:
        'A sneaky robber caught in a spotlight, raising both arms high in the air.',
    },
    {
      term: 'guard dog',
      difficulty: 'easy',
      definition:
        'A big barking dog behind a fence with a beware sign hanging on the gate.',
    },
    {
      term: 'mugshot',
      difficulty: 'easy',
      definition:
        'A photo of a grumpy suspect holding a number board in front of a height chart.',
    },
    {
      term: 'scales of justice',
      difficulty: 'easy',
      definition:
        'A balance with two hanging pans that weighs both sides of an argument fairly.',
    },
    {
      term: 'cops and robbers',
      difficulty: 'easy',
      definition:
        'A playground chase game where one team pretends to be officers and the other runs off with loot.',
    },
    {
      term: 'jury',
      difficulty: 'easy',
      definition:
        'Twelve ordinary people sitting in a box who decide if someone did it.',
    },
    // Medium
    {
      term: 'jailbird',
      difficulty: 'medium',
      definition:
        'A bird in a black and white striped outfit peeking out from behind bars.',
    },
    {
      term: 'witness stand',
      difficulty: 'medium',
      definition:
        'The little boxed seat beside the judge where someone tells what they saw.',
    },
    {
      term: 'lie detector',
      difficulty: 'medium',
      definition:
        'A machine with wires and a wiggly needle that jumps whenever someone fibs.',
    },
    {
      term: 'police lineup',
      difficulty: 'medium',
      definition:
        'A row of suspects against a height chart while a witness points at one.',
    },
    {
      term: 'orange jumpsuit',
      difficulty: 'medium',
      definition:
        'The bright one-piece outfit that everybody wears inside a prison.',
    },
    {
      term: 'evidence bag',
      difficulty: 'medium',
      definition:
        'A small clear plastic pouch holding a clue, like a muddy sock or a cookie crumb.',
    },
    {
      term: 'police tape',
      difficulty: 'medium',
      definition:
        'A yellow ribbon strung between poles that says do not cross.',
    },
    {
      term: 'speeding ticket',
      difficulty: 'medium',
      definition:
        'A slip of paper an officer hands to a driver who zoomed past the limit.',
    },
    {
      term: 'no trespassing',
      difficulty: 'medium',
      definition:
        'A sign nailed to a fence telling strangers to keep out of the yard.',
    },
    {
      term: 'litterbug',
      difficulty: 'medium',
      definition:
        'Someone tossing a candy wrapper on the ground right next to a trash can.',
    },
    {
      term: 'tattletale',
      difficulty: 'medium',
      definition:
        'A kid whispering to the teacher and pointing at a classmate who broke a rule.',
    },
    {
      term: 'detention',
      difficulty: 'medium',
      definition:
        'Kids stuck at their desks after school, writing the same line over and over.',
    },
    {
      term: 'grounded',
      difficulty: 'medium',
      definition:
        'A sad kid stuck in their bedroom, staring out the window while friends play outside.',
    },
    {
      term: 'contract',
      difficulty: 'medium',
      definition:
        'A long paper full of tiny words with a line at the bottom for two signatures.',
    },
    {
      term: 'ballot box',
      difficulty: 'medium',
      definition:
        'A locked box with a slot on top where people drop their folded votes.',
    },
    {
      term: 'under arrest',
      difficulty: 'medium',
      definition:
        'A sheepish robber being led away by an officer with cuffs on his wrists.',
    },
    {
      term: 'guilty dog',
      difficulty: 'medium',
      definition:
        'A dog with droopy ears and a sheepish face sitting beside a chewed-up shoe.',
    },
    {
      term: 'cheese thief',
      difficulty: 'medium',
      definition:
        'A tiny mouse in a bandit mask tiptoeing away with a big wedge of cheddar.',
    },
    {
      term: 'eyewitness',
      difficulty: 'medium',
      definition:
        'A giant eyeball with legs pointing at the robber it saw sneaking away.',
    },
    {
      term: 'courthouse',
      difficulty: 'medium',
      definition:
        'A grand stone building with tall columns and wide steps where trials take place.',
    },
    {
      term: 'cat burglar',
      difficulty: 'medium',
      definition:
        'A sneaky thief dressed all in black, creeping across the rooftops at night.',
    },
    {
      term: 'pickpocket',
      difficulty: 'medium',
      definition:
        "A sneaky hand slipping a wallet out of a stranger's back pocket in a crowd.",
    },
    {
      term: 'safecracker',
      difficulty: 'medium',
      definition:
        "A burglar pressing a stethoscope to a vault's dial, listening for the clicks.",
    },
    {
      term: 'burglar alarm',
      difficulty: 'medium',
      definition:
        'A loud bell on a house wall that rings when someone sneaks in through a window.',
    },
    {
      term: 'police sketch',
      difficulty: 'medium',
      definition:
        "A drawing of a suspect's face made by an artist from a witness's description.",
    },
    {
      term: 'speed trap',
      difficulty: 'medium',
      definition:
        'A police car hiding behind a billboard, waiting to catch drivers going too fast.',
    },
    {
      term: 'tally marks',
      difficulty: 'medium',
      definition:
        'Groups of four lines crossed by a fifth, scratched on a cell wall to count the days.',
    },
    {
      term: 'top secret',
      difficulty: 'medium',
      definition:
        'A folder stamped in big red letters that nobody is allowed to peek inside.',
    },
    {
      term: 'getaway car',
      difficulty: 'medium',
      definition:
        'A car screeching off with two robbers and a bag of loot in the back seat.',
    },
    {
      term: 'neighborhood watch',
      difficulty: 'medium',
      definition:
        'Nosy neighbors peeking through binoculars and curtains to keep an eye on the street.',
    },
    // Hard
    {
      term: 'alibi',
      difficulty: 'hard',
      definition:
        'Proof you were somewhere else, like a photo of you at the beach when the cake vanished.',
    },
    {
      term: 'fine print',
      difficulty: 'hard',
      definition:
        'Teeny tiny words at the bottom of a deal that you need a magnifying glass to read.',
    },
    {
      term: 'loophole',
      difficulty: 'hard',
      definition:
        'A tiny gap in a wall of rules that a sneaky person squeezes right through.',
    },
    {
      term: 'red tape',
      difficulty: 'hard',
      definition:
        'Endless forms and rules wrapping a simple task up so tight that nothing gets done.',
    },
    {
      term: 'jailbreak',
      difficulty: 'hard',
      definition:
        'A prisoner digging a tunnel out of a cell with nothing but a spoon.',
    },
    {
      term: 'stakeout',
      difficulty: 'hard',
      definition:
        'Two detectives in a parked car with snacks and binoculars, watching a house all night.',
    },
    {
      term: 'undercover',
      difficulty: 'hard',
      definition:
        'A detective in a silly fake mustache and sunglasses, blending in with the crowd.',
    },
    {
      term: 'cold case',
      difficulty: 'hard',
      definition:
        'An old unsolved mystery file sitting frozen inside a block of ice.',
    },
    {
      term: 'case closed',
      difficulty: 'hard',
      definition:
        'A detective slamming a folder shut and stamping it after solving the mystery.',
    },
    {
      term: 'lawsuit',
      difficulty: 'hard',
      definition:
        'Taking someone to court, drawn as a business suit sewn out of legal papers.',
    },
    {
      term: 'witness protection',
      difficulty: 'hard',
      definition:
        'Someone who saw a crime getting a new name, a new house and a silly disguise.',
    },
    {
      term: 'curfew',
      difficulty: 'hard',
      definition:
        'A kid sneaking home past a clock striking ten while a parent waits with crossed arms.',
    },
    {
      term: 'verdict',
      difficulty: 'hard',
      definition:
        "The jury's final decision, read out while everyone in the courtroom holds their breath.",
    },
    {
      term: 'objection',
      difficulty: 'hard',
      definition:
        'A lawyer leaping up from the table and pointing a finger to protest.',
    },
    {
      term: 'community service',
      difficulty: 'hard',
      definition:
        'Someone in an orange vest picking up litter by the road to make up for breaking a rule.',
    },
    {
      term: 'house arrest',
      difficulty: 'hard',
      definition:
        'Someone stuck at home on the couch with a beeping tracker strapped to one ankle.',
    },
    {
      term: 'diamond heist',
      difficulty: 'hard',
      definition:
        'Robbers dangling from a rope to snatch a giant jewel while dodging red laser beams.',
    },
    {
      term: 'dusting for prints',
      difficulty: 'hard',
      definition:
        'A detective brushing powder on a cookie jar to find out who touched it.',
    },
    {
      term: 'bending the rules',
      difficulty: 'hard',
      definition:
        'Twisting a rule book like a pretzel so it lets you do what you wanted anyway.',
    },
    {
      term: 'crime wave',
      difficulty: 'hard',
      definition:
        'A giant ocean wave full of tiny robbers crashing down over a town.',
    },
    {
      term: 'partner in crime',
      difficulty: 'hard',
      definition:
        'Two sneaky raccoons high-fiving after raiding the trash can together.',
    },
    {
      term: 'jury duty',
      difficulty: 'hard',
      definition:
        'A grumpy person opening a letter that orders them to spend the week in a courtroom box.',
    },
    {
      term: 'noise complaint',
      difficulty: 'hard',
      definition:
        'A neighbor in pajamas pounding on the wall while the party next door blasts music.',
    },
    {
      term: 'doing time',
      difficulty: 'hard',
      definition:
        'A prisoner in stripes juggling clocks while serving years behind bars.',
    },
    {
      term: 'taking an oath',
      difficulty: 'hard',
      definition:
        'Someone with one hand raised and the other on a book, promising to tell the truth.',
    },
    {
      term: 'framed',
      difficulty: 'hard',
      definition:
        'Wrongly blamed for something, drawn as a confused person stuck inside a picture frame.',
    },
  ],
}
