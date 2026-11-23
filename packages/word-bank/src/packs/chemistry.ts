import type { WordPackData } from '../play/types'

/**
 * Curated `chemistry` pack, a subcategory of Science. Ids derive from
 * `chemistry/<slug(term)>`; never rename a term in place — deactivate it and add a
 * new entry instead. Words that came from `space-science` keep their old ids
 * through `LEGACY_WORD_IDS`.
 */
export const CHEMISTRY_PACK: WordPackData = {
  id: 'chemistry',
  words: [
    // Easy
    {
      term: 'test tube',
      difficulty: 'easy',
      definition:
        'A thin, round-bottomed glass vial that scientists fill with liquids.',
    },

    {
      term: 'beaker',
      difficulty: 'easy',
      definition:
        'A glass lab cup with a little spout and measuring lines up the side.',
    },
    {
      term: 'flask',
      difficulty: 'easy',
      definition:
        'A glass lab bottle with a round or cone-shaped bottom and a skinny neck.',
    },
    {
      term: 'funnel',
      difficulty: 'easy',
      definition:
        'A cone with a narrow spout at the bottom for pouring liquid into a thin bottle.',
    },
    {
      term: 'dropper',
      difficulty: 'easy',
      definition:
        'A little glass tube with a squeezy rubber bulb that lets liquid out one drip at a time.',
      aliases: ['eyedropper'],
    },
    {
      term: 'tongs',
      difficulty: 'easy',
      definition:
        'A metal pincher for gripping hot glassware so your fingers stay safe.',
    },
    {
      term: 'slime',
      difficulty: 'easy',
      definition:
        'Gooey, stretchy green goop that kids mix up from glue and squish between their fingers.',
    },
    {
      term: 'steam',
      difficulty: 'easy',
      definition: 'Hot white puffs that rise from a pot of boiling water.',
    },
    {
      term: 'bubbles',
      difficulty: 'easy',
      definition:
        'Round see-through pockets of gas that rise and pop in a fizzy drink.',
    },
    {
      term: 'poison',
      difficulty: 'easy',
      definition:
        'A dangerous liquid in a little bottle marked with a skull and crossbones.',
    },
    {
      term: 'explosion',
      difficulty: 'easy',
      definition:
        'A big bang with a burst of smoke and flying sparks, like an experiment gone wrong.',
    },
    {
      term: 'match',
      difficulty: 'easy',
      definition:
        'A tiny wooden stick with a red tip that bursts into flame when struck.',
      aliases: ['matchstick'],
    },
    {
      term: 'rust',
      difficulty: 'easy',
      definition:
        'Flaky orange-brown crust that slowly eats away at old iron left out in the rain.',
    },
    {
      term: 'rubber gloves',
      difficulty: 'easy',
      definition:
        'Stretchy, snug hand coverings that protect a scientist from messy spills.',
    },
    {
      term: 'acid',
      difficulty: 'easy',
      definition:
        'A sour, dangerous liquid that can bubble and eat a hole right through metal.',
    },
    {
      term: 'melting',
      difficulty: 'easy',
      definition:
        'An ice cube shrinking into a puddle as it warms up in the sun.',
    },
    {
      term: 'freezing',
      difficulty: 'easy',
      definition:
        'Water turning hard and icy as the temperature drops below zero.',
    },
    // Medium
    {
      term: 'atom',
      difficulty: 'medium',
      definition:
        'The tiniest building block of matter, drawn as a dot with circling paths.',
    },
    {
      term: 'lab coat',
      difficulty: 'medium',
      definition:
        'A long white jacket that scientists wear to keep their clothes clean.',
    },
    {
      term: 'safety goggles',
      difficulty: 'medium',
      definition:
        'Snug plastic eye protectors worn during science experiments.',
    },
    {
      term: 'bunsen burner',
      difficulty: 'medium',
      definition:
        'A small gas burner on a lab bench that shoots up a steady blue flame.',
    },
    {
      term: 'chemistry set',
      difficulty: 'medium',
      definition:
        "A kid's kit of tubes, powders and goggles for doing experiments at home.",
      aliases: ['science kit'],
    },
    {
      term: 'helium balloon',
      difficulty: 'medium',
      definition:
        'A party balloon filled with a light gas so it floats up to the ceiling.',
    },
    {
      term: 'neon sign',
      difficulty: 'medium',
      definition:
        'Glowing tubes of colorful light bent into words or shapes in a shop window.',
    },
    {
      term: 'dry ice',
      difficulty: 'medium',
      definition:
        'A frozen block that pours out spooky white fog when dropped into water.',
    },
    {
      term: 'hazmat suit',
      difficulty: 'medium',
      definition:
        'A puffy, sealed full-body suit with a mask, worn to handle dangerous chemicals.',
    },
    {
      term: 'toxic waste',
      difficulty: 'medium',
      definition:
        'Glowing green goo leaking out of a rusty barrel with a warning symbol.',
    },
    {
      term: 'stink bomb',
      difficulty: 'medium',
      definition:
        'A tiny prank capsule that bursts and fills the room with a rotten-egg smell.',
    },
    {
      term: 'experiment',
      difficulty: 'medium',
      definition:
        'A scientist mixing things in tubes and beakers to find out what happens.',
    },
    {
      term: 'mortar and pestle',
      difficulty: 'medium',
      definition:
        'A heavy stone bowl and a little club used to grind things into powder.',
    },
    {
      term: 'hot plate',
      difficulty: 'medium',
      definition:
        'A flat electric heater on a lab bench that warms up a beaker.',
    },
    {
      term: 'baking soda volcano',
      difficulty: 'medium',
      definition:
        'A model mountain that erupts with fizzy foam when vinegar is poured in.',
    },
    {
      term: 'food coloring',
      difficulty: 'medium',
      definition:
        'Tiny squeeze bottles of bright dye that swirl into water one drop at a time.',
      aliases: ['food dye'],
    },
    {
      term: 'bleach',
      difficulty: 'medium',
      definition:
        'A strong cleaning liquid that whitens laundry and leaves pale spots on jeans.',
    },
    {
      term: 'bath bomb',
      difficulty: 'medium',
      definition:
        'A fizzy ball that bubbles and spins in the tub as it slowly disappears.',
    },
    {
      term: 'invisible ink',
      difficulty: 'medium',
      definition:
        'Secret writing in lemon juice that only shows up when the paper is warmed.',
    },
    {
      term: 'hand warmer',
      difficulty: 'medium',
      definition:
        'A little pouch that heats up by itself when shaken, to warm cold fingers.',
    },
    {
      term: 'warning label',
      difficulty: 'medium',
      definition:
        'A sticker on a bottle with a flame or a skull that tells you to handle it with care.',
    },
    {
      term: 'glow-in-the-dark stars',
      difficulty: 'medium',
      definition:
        'Little stickers on a bedroom ceiling that shine green after the lights go off.',
    },
    {
      term: 'water filter',
      difficulty: 'medium',
      definition:
        'Layers of sand and pebbles that turn muddy water clear as it drips through.',
    },
    {
      term: 'safety shower',
      difficulty: 'medium',
      definition:
        'A pull-chain sprinkler in a lab that drenches a scientist who spilled something.',
    },
    {
      term: 'gas mask',
      difficulty: 'medium',
      definition:
        'A rubber face mask with round eye windows and a snout that cleans the air you breathe.',
    },
    {
      term: 'foam',
      difficulty: 'medium',
      definition:
        'A thick, fluffy heap of tiny bubbles spilling over the top of a cup.',
    },
    {
      term: 'test tube rack',
      difficulty: 'medium',
      definition:
        'A little stand with a row of holes holding glass vials of colorful liquids upright.',
    },
    // Hard
    {
      term: 'periodic table',
      difficulty: 'hard',
      definition:
        'The big school chart of all the chemical elements in colored boxes.',
    },
    {
      term: 'science fair',
      difficulty: 'hard',
      definition:
        'A school event where students show off experiments on poster boards.',
    },
    {
      term: 'molecule',
      difficulty: 'hard',
      definition:
        'A tiny cluster of atoms stuck together, often drawn as balls on sticks.',
    },
    {
      term: 'graduated cylinder',
      difficulty: 'hard',
      definition:
        'A tall, skinny measuring tube with lines up its side and a wide base.',
      aliases: ['measuring cylinder'],
    },
    {
      term: 'alchemist',
      difficulty: 'hard',
      definition:
        'A robed old-time wizard-scientist trying to turn plain metal into gold.',
    },
    {
      term: 'electron',
      difficulty: 'hard',
      definition: 'The tiny speck zooming around the middle of an atom.',
    },
    {
      term: 'chemical reaction',
      difficulty: 'hard',
      definition:
        'Two liquids poured together that suddenly fizz, smoke or change color.',
    },
    {
      term: 'oil and water',
      difficulty: 'hard',
      definition:
        'Two liquids in a jar that refuse to mix and settle into separate layers.',
    },
    {
      term: 'litmus paper',
      difficulty: 'hard',
      definition:
        'A test strip that turns red or blue to show whether a liquid is an acid.',
    },
    {
      term: 'boiling point',
      difficulty: 'hard',
      definition:
        'The temperature where water starts bubbling hard, shown on a thermometer in a pot.',
    },
    {
      term: 'states of matter',
      difficulty: 'hard',
      definition:
        'An ice cube, a puddle and a puff of steam showing solid, liquid and gas.',
    },
    {
      term: 'elephant toothpaste',
      difficulty: 'hard',
      definition:
        'A famous experiment where a giant column of foam gushes out of a bottle.',
    },
    {
      term: 'secret formula',
      difficulty: 'hard',
      definition:
        'A hidden recipe for a magic mixture that a scientist guards under lock and key.',
    },
    {
      term: 'dissolving',
      difficulty: 'hard',
      definition:
        'A sugar cube vanishing as it is stirred into a cup of warm water.',
    },
    {
      term: 'radioactive',
      difficulty: 'hard',
      definition:
        'Glowing green with a three-bladed warning symbol and a crackling counter nearby.',
      aliases: ['radiation'],
    },
    {
      term: 'chemical bond',
      difficulty: 'hard',
      definition: 'Two atoms holding hands to stick together as a molecule.',
    },
    {
      term: 'dancing raisins',
      difficulty: 'hard',
      definition:
        'Wrinkly dried grapes that bob up and down in a glass of fizzy soda.',
    },
    {
      term: 'bouncy egg',
      difficulty: 'hard',
      definition:
        'A raw egg soaked in vinegar until its shell vanishes and it bounces like rubber.',
      aliases: ['rubber egg'],
    },
    {
      term: 'liquid nitrogen',
      difficulty: 'hard',
      definition:
        'A super-cold smoking liquid that freezes a banana hard enough to hammer a nail.',
    },
    {
      term: 'lab partner',
      difficulty: 'hard',
      definition:
        'Two students in goggles sharing one bench and arguing over who gets to pour.',
    },
    {
      term: 'growing crystals',
      difficulty: 'hard',
      definition:
        'Sparkly shapes slowly forming on a string dangling in a jar of sugar water.',
    },
    {
      term: 'carbon dioxide',
      difficulty: 'hard',
      definition:
        'The invisible gas you breathe out that also puts the fizz in soda.',
    },
    {
      term: 'oxygen',
      difficulty: 'hard',
      definition:
        'The invisible gas in the air that every breath pulls into your lungs and every fire needs.',
    },
    {
      term: 'lab-grown diamond',
      difficulty: 'hard',
      definition:
        'A sparkling gem made by scientists in a machine instead of dug out of the ground.',
    },
    {
      term: 'density tower',
      difficulty: 'hard',
      definition:
        'A tall glass of honey, soap, water and oil stacked in colorful stripes that never mix.',
      aliases: ['density column'],
    },
  ],
}
