import { creature, item } from '@uojs/server/scripting';
import { chain, deliver, mlQuest, mlQuester, obtain, slay } from './_ml-quests.ts';
import agralem from '../people/royal-city/_agralem.ts';
import aliabeth from '../people/royal-city/_aliabeth.ts';
import ansikart from '../people/royal-city/_ansikart.ts';
import aurvidlem from '../people/royal-city/_aurvidlem.ts';
import axem from '../people/royal-city/_axem.ts';
import beninort from '../people/royal-city/_beninort.ts';
import egwexem from '../people/royal-city/_egwexem.ts';
import percolem from '../people/royal-city/_percolem.ts';
import sliem from '../people/royal-city/_sliem.ts';
import thepem from '../people/royal-city/_thepem.ts';
import zosilem from '../people/royal-city/_zosilem.ts';

/**
 * Stygian Abyss's quests of the Royal City of Ter Mur: 33 quests, their chains, the
 * givers who offer them (each as its look in game/people/royal-city/
 * has it), and the things only these quests have.
 *
 * Written by tools/content-extract (--ml-quest-scripts), afresh each time. The
 * quests with ways of their own are written by hand in game/quests/sa-by-hand.ts.
 */

mlQuest({
  key: 'a broken vase',
  title: 1112795, // A Broken Vase
  description: 1112917,
  refuse: 1112918,
  uncomplete: 1112919,
  complete: 1112920,
  objectives: [
    obtain('ancient pottery fragments', 'Ancient Pottery Fragments', 10, {
      image: 0x223b,
      hue: 0x083c,
    }),
  ],
  rewards: [{ item: 'meager museum bag', name: 1112993 }, { name: 1049594 }],
  since: 'sa',
});

mlQuest({
  key: 'a little something',
  title: 1113772, // A Little Something
  description: 1113773,
  refuse: 1113774,
  uncomplete: 1113775,
  complete: 1113776,
  objectives: [obtain('brilliant amber', 'Brilliant Amber', 1, { image: 0x3199 })],
  rewards: [{ item: 'meager imbuing bag', name: 1113767 }],
  since: 'sa',
});

mlQuest({
  key: 'a worthy proposition',
  title: 1113782, // A Worthy Proposition
  description: 1113783,
  refuse: 1113784,
  uncomplete: 1113785,
  complete: 1113786,
  objectives: [
    obtain('bamboo flute', 'Bamboo Flutes', 10, { image: 0x2805 }),
    obtain('elven fletching', 'Elven Fletching', 1, { image: 0x5737 }),
  ],
  rewards: [{ item: 'valuable imbuing bag', name: 1113769 }, { name: 1049594 }],
  since: 'sa',
});

mlQuest({
  key: 'all that glitters',
  title: 1112775, // All That Glitters
  description: 1112948,
  refuse: 1112949,
  uncomplete: 1112950,
  complete: 1112951,
  restartDelay: 1800,
  objectives: [
    obtain('congealed slug acid', 'Congealed Slug Acid', 5, { image: 0x5742 }),
    obtain('pile of inspected gold ingots', 'Pile of Inspected Gold Ingots', 1, { image: 0x1bea }),
  ],
  rewards: [{ item: 'elixir of gold conversion', name: 1113007 }],
  since: 'sa',
});

mlQuest({
  key: 'ambushing the ambushers',
  title: 1112790, // Ambushing the Ambusher's
  description: 1112835,
  refuse: 1112836,
  uncomplete: 1112837,
  complete: 1112838,
  restartDelay: 7200,
  objectives: [slay('Kepetch Ambushers', 20, ['kepetch ambusher'])],
  rewards: [{ item: 'dusty explorers backpack', name: 1113190 }],
  since: 'sa',
});

mlQuest({
  key: 'armor up',
  title: 1112780,
  description: 1112971,
  refuse: 1112972,
  uncomplete: 1112973,
  complete: 1112974,
  restartDelay: 7200,
  objectives: [
    obtain('boura skin', 'Boura Skin', 5, { image: 0x11f4 }),
    obtain('leather wolf skin', 'Leather Wolf Skin', 10, { image: 0x3189 }),
    obtain('undamaged iron beetle scale', 'Undamaged Iron Beetle Scale', 10, { image: 0x5742 }),
  ],
  rewards: [{ item: 'vial of armor essence', name: 1113018 }],
  since: 'sa',
});

mlQuest({
  key: 'boura boura and more boura',
  title: 1112787, // Boura, Boura, and more Boura
  description: 1112823,
  refuse: 1112824,
  uncomplete: 1112825,
  complete: 1112826,
  restartDelay: 7200,
  objectives: [slay('High Plains Boura', 20, ['high plains boura'])],
  rewards: [{ item: 'dusty explorers backpack', name: 1113190 }],
  since: 'sa',
});

mlQuest({
  key: 'dabbling on the dark side',
  title: 1112778,
  description: 1112963,
  refuse: 1112964,
  uncomplete: 1112965,
  complete: 1112966,
  restartDelay: 1800,
  objectives: [
    obtain('boura skin', 'Boura Skin', 5, { image: 0x11f4 }),
    obtain('fairy dragon wing', 'Fairy Dragon Wings', 10, { image: 0x1084 }),
    obtain(0x103d /* dough */, 'Dough', 1, { image: 0x103d }),
  ],
  rewards: [{ item: 'deliciously tasty treat', amount: 2, name: 1113004 }],
  since: 'sa',
});

mlQuest({
  key: 'into the void',
  title: 1112687,
  description: 1112690,
  refuse: 1112691,
  uncomplete: 1112692,
  complete: 1112693,
  doneOnce: true,
  objectives: [
    slay('Void Daemons', 10, [
      'anlorlem',
      'anlorvaglem',
      'anlorzen',
      'anzuanord',
      'ballem',
      'betballem',
      'korpre',
      'relanord',
      'usagralem ballem',
      'vasanord',
    ]),
  ],
  rewards: [{ item: 'abyss reaver', name: 1112694 }],
  since: 'sa',
});

mlQuest({
  key: 'it makes me sick',
  title: 1112791, // It Makes Me Sick
  description: 1112839,
  refuse: 1112840,
  uncomplete: 1112841,
  complete: 1112842,
  restartDelay: 86400,
  objectives: [slay('Putrid Undead Gargoyles', 20, ['putrid undead gargoyle'])],
  rewards: [{ item: 'dusty hunters backpack', name: 1113191 }],
  since: 'sa',
});

mlQuest({
  key: 'its a mad mad world',
  title: 1112792, // It's A Mad, Mad, World
  description: 1112843,
  refuse: 1112844,
  uncomplete: 1112845,
  complete: 1112846,
  restartDelay: 86400,
  objectives: [slay('Maddening Horrors', 20, ['maddening horror'])],
  rewards: [{ item: 'dusty hunters backpack', name: 1113191 }],
  since: 'sa',
});

mlQuest({
  key: 'knowledge of the soulforge',
  title: 1112536, // Knowledge of the Soulforge
  description: 1112526,
  refuse: 1112546,
  uncomplete: 1112547,
  complete: 1112527,
  objectives: [obtain('enchanted essence', 'Enchanted Essence', 50, { image: 0x2db2 })],
  rewards: [{ item: 'scroll box', name: 1112530 }],
  since: 'sa',
});

mlQuest({
  key: 'mastering the soulforge',
  title: 1112537, // Mastering the Soulforge
  description: 1112529,
  refuse: 1112549,
  uncomplete: 1112550,
  complete: 1112551,
  objectives: [obtain('relic fragment', 'Relic Fragments', 50, { image: 0x2db3 })],
  rewards: [{ item: 'scroll box2', name: 1112530 }],
  since: 'sa',
});

mlQuest({
  key: 'metal head',
  title: 1112776, // Metal Head
  description: 1112952,
  refuse: 1112957,
  uncomplete: 1112954,
  complete: 1112955,
  restartDelay: 7200,
  objectives: [
    obtain('undamaged iron beetle scale', 'Undamaged Iron Beetle Scale', 10, { image: 0x5742 }),
    obtain('pile of inspected dull copper ingots', 'Pile of Inspected Dull Copper Ingots', 1, {
      image: 0x1bea,
    }),
    obtain('pile of inspected shadow iron ingots', 'Pile of Inspected Shadow Iron Ingots', 1, {
      image: 0x1bea,
    }),
    obtain('pile of inspected copper ingots', 'Pile of Inspected Copper Ingots', 1, {
      image: 0x1bea,
    }),
    obtain('pile of inspected bronze ingots', 'Pile of Inspected Bronze Ingots', 1, {
      image: 0x1bea,
    }),
  ],
  rewards: [{ item: 'elixir of metal conversion', name: 1113011 }],
  since: 'sa',
});

mlQuest({
  key: 'pink is the new black',
  title: 1112777, // Pink Is The New Black
  description: 1112956,
  refuse: 1112957,
  uncomplete: 1112958,
  complete: 1112959,
  restartDelay: 7200,
  objectives: [
    obtain('seared fire ant goo', 'Seared Fire Ant Goo', 5, { image: 0x0976 }),
    obtain('pile of inspected agapite ingots', 'Pile of Inspected Agapite Ingots', 1, {
      image: 0x1bea,
    }),
  ],
  rewards: [{ item: 'elixir of agapite conversion', name: 1113008 }],
  since: 'sa',
});

mlQuest({
  key: 'pure valorite',
  title: 1112783,
  description: 1112983,
  refuse: 1112984,
  uncomplete: 1112985,
  complete: 1112986,
  restartDelay: 86400,
  objectives: [
    obtain('infused glass stave', 'Infused Glass Stave', 5, { image: 0x2aaa }),
    obtain('pile of inspected valorite ingots', 'Pile of Inspected Valorite Ingots', 1, {
      image: 0x1bea,
    }),
  ],
  rewards: [{ item: 'elixir of valorite conversion', name: 1113010 }],
  since: 'sa',
});

mlQuest({
  key: 'putting the pieces together',
  title: 1112796, // Putting The Pieces Together
  description: 1112921,
  refuse: 1112922,
  uncomplete: 1112923,
  complete: 1112924,
  objectives: [obtain('tattered ancient scroll', 'Tattered Ancient Scrolls', 5, { image: 0x1437 })],
  rewards: [{ item: 'dusty museum bag', name: 1112994 }, { name: 1049594 }],
  since: 'sa',
});

mlQuest({
  key: 'raptorlicious',
  title: 1112785, // Raptorlicious
  description: 1112803,
  refuse: 1112804,
  uncomplete: 1112805,
  complete: 1112806,
  restartDelay: 1800,
  objectives: [slay('Raptors', 20, ['raptor'])],
  rewards: [{ item: 'dusty adventurers backpack', name: 1113189 }],
  since: 'sa',
});

mlQuest({
  key: 'revenge of the slith',
  title: 1112788, // Revenge of the Slith
  description: 1112827,
  refuse: 1112828,
  uncomplete: 1112829,
  complete: 1112830,
  restartDelay: 7200,
  objectives: [slay('Toxic Sliths', 20, ['toxic slith'])],
  rewards: [{ item: 'dusty explorers backpack', name: 1113190 }],
  since: 'sa',
});

mlQuest({
  key: 'rumors abound',
  title: 1112514, // Rumors Abound
  description: 1112515,
  refuse: 1112516,
  uncomplete: 'You never spoke to Naxatillor yet! Go to him!',
  complete: 1112518,
  doneOnce: true,
  restartDelay: 43200,
  objectives: [deliver('egwexem writ', "Egwexem's Writ", 1, 'naxatilor', 'Naxatilor')],
  rewards: [{ name: 1112731 }],
  since: 'sa',
});

mlQuest({
  key: 'secrets of the soulforge',
  title: 1112535, // Secrets of the Soulforge
  description: 1112522,
  refuse: 1112523,
  uncomplete: 1112547,
  complete: 1112524,
  objectives: [obtain('magical residue', 'Magical Residue', 50, { image: 0x2db1 })],
  rewards: [{ item: 'scroll box3', name: 1112530 }],
  since: 'sa',
});

mlQuest({
  key: 'shearing knowledge',
  title: 1113245, // Shearing Knowledge
  description: 1113246,
  refuse: 1113251,
  uncomplete: 1113252,
  complete: 1113253,
  chain: 'laifem the weaver',
  next: 'weaving friendships',
  doneOnce: true,
  restartDelay: 1800,
  objectives: [obtain('britannian wool', 'Britannian Wool', 10, { image: 0x0df8 })],
  rewards: [{ name: 1113256 }],
  since: 'sa',
});

mlQuest({
  key: 'tasty treats',
  title: 1112774, // Tasty Treats
  description: 1112944,
  refuse: 1112945,
  uncomplete: 1112946,
  complete: 1112947,
  restartDelay: 1800,
  objectives: [
    obtain('boura skin', 'Boura Skin', 5, { image: 0x11f4 }),
    obtain(0x103d /* dough */, 'Dough', 1, { image: 0x103d }),
  ],
  rewards: [{ item: 'tasty treat', name: 1113003 }],
  since: 'sa',
});

mlQuest({
  key: 'the brainy alchemist',
  title: 1112779,
  description: 1112967,
  refuse: 1112968,
  uncomplete: 1112969,
  complete: 1112970,
  restartDelay: 1800,
  objectives: [
    obtain('arcane gem', 'Arcane Gem', 1, { image: 0x1ea7 }),
    obtain('undead garg horn', 'Undamaged Undead Gargoyle Horns', 10, { image: 0x315c }),
    obtain('inspected keg of total refreshment', 'Inspected Keg of Total Refreshment', 1, {
      image: 0x1940,
    }),
    obtain('inspected keg of greater poison', 'Inspected Keg of Greater Poison', 1, {
      image: 0x1940,
    }),
  ],
  rewards: [{ item: 'infused alchemists gem', name: 1113006 }],
  since: 'sa',
});

mlQuest({
  key: 'the dreamers',
  title: 1112793, // The Dreamer's
  description: 1112847,
  refuse: 1112848,
  uncomplete: 1112849,
  complete: 1112850,
  restartDelay: 86400,
  objectives: [slay('Dream Wraiths', 20, ['dream wraith'])],
  rewards: [{ item: 'dusty hunters backpack', name: 1113191 }],
  since: 'sa',
});

mlQuest({
  key: 'the exchange',
  title: 1113777, // The Exchange
  description: 1113778,
  refuse: 1113779,
  uncomplete: 1113780,
  complete: 1113781,
  objectives: [
    obtain(0x0f11 /* white chocolate */, 'White Chocolates', 5, { image: 0x0f11 }),
    obtain('dark sapphire', 'Dark Sapphire', 1, { image: 0x3192 }),
  ],
  rewards: [{ item: 'average imbuing bag', name: 1113768 }, { name: 1049594 }],
  since: 'sa',
});

mlQuest({
  key: 'the forbidden fruit',
  title: 1112782,
  description: 1112979,
  refuse: 1112979,
  uncomplete: 1112980,
  complete: 1112982,
  restartDelay: 86400,
  objectives: [
    obtain('boura skin', 'Boura Skin', 5, { image: 0x11f4 }),
    obtain('treefellow wood', 'Treefellow Wood', 10, { image: 0x1bdd }),
    obtain(0x103d /* dough */, 'Dough', 1, { image: 0x103d }),
  ],
  rewards: [{ item: 'irresistibly tasty treat', name: 1113005 }],
  since: 'sa',
});

mlQuest({
  key: 'the slith wars',
  title: 1112786, // The Slith Wars
  description: 1112807,
  refuse: 1112808,
  uncomplete: 1112809,
  complete: 1112810,
  restartDelay: 1800,
  objectives: [slay('Sliths', 20, ['slith'])],
  rewards: [{ item: 'dusty adventurers backpack', name: 1113189 }],
  since: 'sa',
});

mlQuest({
  key: 'to turn base metal into verite',
  title: 1112781,
  description: 1112975,
  refuse: 1112976,
  uncomplete: 1112977,
  complete: 1112978,
  restartDelay: 7200,
  objectives: [
    obtain('undead gargoyle medallions', 'Undead Gargoyle Medallions', 5, { image: 0x2aaa }),
    obtain('pile of inspected verite ingots', 'Pile of Inspected Verite Ingots', 1, {
      image: 0x1bea,
    }),
  ],
  rewards: [{ item: 'elixir of verite conversion', name: 1113009 }],
  since: 'sa',
});

mlQuest({
  key: 'unusual goods',
  title: 1113787, // Unusual Goods
  description: 1113788,
  refuse: 1113789,
  uncomplete: 1113790,
  complete: 1113791,
  objectives: [
    obtain('perfect emerald', 'Perfect Emerald', 2, { image: 0x3194 }),
    obtain('crystalline blackrock', 'Crystalline Blackrock', 1, { image: 0x5732 }),
  ],
  rewards: [{ item: 'essence box', name: 1113770 }, { name: 1049594 }],
  since: 'sa',
});

mlQuest({
  key: 'weaving friendships',
  title: 1113254, // Weaving Friendships
  description: 1113255,
  refuse: 1113257,
  uncomplete: 1113258,
  complete: 1113259,
  chain: 'laifem the weaver',
  next: 'new spin',
  doneOnce: true,
  restartDelay: 1800,
  objectives: [
    deliver('letter of introduction', 'Letter of Introduction', 1, 'dermott', 'Dermott (Vesper)'),
  ],
  rewards: [{ name: 1113256 }],
  since: 'sa',
});

mlQuest({
  key: 'weve got an ant problem',
  title: 1112789, // Weve got an Ant Problem
  description: 1112831,
  refuse: 1112832,
  uncomplete: 1112833,
  complete: 1112834,
  restartDelay: 7200,
  objectives: [slay('Fire Ants', 20, ['fire ant'])],
  rewards: [{ item: 'dusty explorers backpack', name: 1113190 }],
  since: 'sa',
});

mlQuest({
  key: 'ye olde gargish',
  title: 1112797, // Ye Olde Gargish
  description: 1112925,
  refuse: 1112926,
  uncomplete: 1112927,
  complete: 1112928,
  objectives: [
    obtain('untranslated ancient tome', 'Untranslated Ancient Tome', 1, {
      image: 0x0ff2,
      hue: 0x0965,
    }),
  ],
  rewards: [{ item: 'bulging museum bag', name: 1112995 }, { name: 1049594 }],
  since: 'sa',
});

chain('laifem the weaver', ['shearing knowledge', 'weaving friendships', 'new spin']);

mlQuester('agralem', { quests: ['into the void'], callouts: [1112688] });
mlQuester('aliabeth', { quests: ['a worthy proposition', 'the exchange'] });
mlQuester('ansikart', {
  quests: ['mastering the soulforge', 'a little something'],
  callouts: [1112528],
});
mlQuester('aurvidlem', { quests: ['knowledge of the soulforge'], callouts: [1112525] });
mlQuester('axem', { quests: ['a broken vase', 'putting the pieces together', 'ye olde gargish'] });
mlQuester('beninort', { quests: ['secrets of the soulforge'], callouts: [1112521] });
mlQuester('egwexem', { quests: ['rumors abound'] });
mlQuester('laifem', { quests: ['shearing knowledge'] });
mlQuester('percolem', {
  quests: [
    'boura boura',
    'raptorlicious',
    'the slith wars',
    'ambushing the ambushers',
    'boura boura and more boura',
    'revenge of the slith',
    'weve got an ant problem',
    'it makes me sick',
    'its a mad mad world',
    'the dreamers',
  ],
  tiers: [
    { unlock: 0, quests: ['boura boura', 'raptorlicious', 'the slith wars'] },
    {
      unlock: 5,
      quests: [
        'ambushing the ambushers',
        'boura boura and more boura',
        'revenge of the slith',
        'weve got an ant problem',
      ],
    },
    { unlock: 10, quests: ['it makes me sick', 'its a mad mad world', 'the dreamers'] },
  ],
});
mlQuester('sliem', { quests: ['unusual goods'] });
mlQuester('thepem', {
  quests: ['all that glitters', 'tasty treats', 'metal head', 'pink is the new black'],
  tiers: [
    { unlock: 0, quests: ['all that glitters', 'tasty treats'] },
    { unlock: 5, quests: ['metal head', 'pink is the new black'] },
  ],
});
mlQuester('zosilem', {
  quests: [
    'dabbling on the dark side',
    'the brainy alchemist',
    'armor up',
    'to turn base metal into verite',
    'pure valorite',
    'the forbidden fruit',
  ],
  tiers: [
    { unlock: 0, quests: ['dabbling on the dark side', 'the brainy alchemist'] },
    { unlock: 5, quests: ['armor up', 'to turn base metal into verite'] },
    { unlock: 10, quests: ['pure valorite', 'the forbidden fruit'] },
  ],
});

/** The givers, who are where the world's spawns put them. */
export const givers = [
  creature('agralem', agralem),
  creature('aliabeth', aliabeth),
  creature('ansikart', ansikart),
  creature('aurvidlem', aurvidlem),
  creature('axem', axem),
  creature('beninort', beninort),
  creature('egwexem', egwexem),
  creature('percolem', percolem),
  creature('sliem', sliem),
  creature('thepem', thepem),
  creature('zosilem', zosilem),
];

/** What only these quests have: each a thing with its name, look and colour, and nothing more. */
export const items = [
  item('ancient pottery fragments', {
    name: 'Ancient Pottery fragments',
    graphic: 0x2243,
    hue: 0x083c,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1112990),
  }), // 1112990
  item('boura skin', {
    name: 'Boura Skin',
    graphic: 0x11f4,
    hue: 0x0292,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1112900),
  }), // 1112900
  item('britannian wool', {
    name: 'Britannian wool',
    graphic: 0x0df8,
    hue: 0x03e0,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1113242),
  }), // 1113242
  item('congealed slug acid', {
    name: 'Congealed Slug Acid',
    graphic: 0x5742,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1112901),
  }), // 1112901
  item('egwexem writ', {
    name: "Egwexem's Writ",
    graphic: 0x0e34,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1112520),
  }), // 1112520
  item('fairy dragon wing', {
    name: 'Fairy Dragon Wing',
    graphic: 0x1084,
    hue: 0x0457,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1112899),
  }), // 1112899
  item('infused glass stave', {
    name: 'infused glass stave',
    graphic: 0x0905,
    alsoGraphics: [0x4070],
    hue: 0x0017,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1112909),
  }), // 1112909
  item('leather wolf skin', {
    name: 'leather wolf skin',
    graphic: 0x0df8,
    hue: 0x00f8,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1112906),
  }), // 1112906
  item('letter of introduction', {
    name: "Laifem's Letter of Introduction",
    graphic: 0x1f23,
    hue: 0x048f,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1113243),
  }), // 1113243
  item('seared fire ant goo', {
    name: 'Seared Fire Ant Goo',
    graphic: 0x122e,
    hue: 0x054f,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1112902),
  }), // 1112902
  item('tattered ancient scroll', {
    name: 'Tattered Remnants of an Ancient Scroll',
    graphic: 0x1700,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1112991),
  }), // 1112991
  item('treefellow wood', { name: 'treefellow wood', graphic: 0x1bdd, hue: 0x0979, since: 'sa' }),
  item('undamaged iron beetle scale', {
    name: 'Undamaged Iron Beetle Scale',
    graphic: 0x26b3,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1112905),
  }), // 1112905
  item('undead garg horn', {
    name: 'Undamaged Undead Gargoyle Horns',
    graphic: 0x315c,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1112903),
  }), // 1112903
  item('undead gargoyle medallions', {
    name: 'undead gargoyle medallions',
    graphic: 0x1088,
    hue: 0x047f,
    since: 'sa',
  }),
  item('untranslated ancient tome', {
    name: 'Untranslated Ancient Tome',
    graphic: 0x0ff2,
    hue: 0x0965,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1112992),
  }), // 1112992
];
