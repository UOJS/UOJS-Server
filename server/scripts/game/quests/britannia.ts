import { creature, item } from '@uojs/server/scripting';
import { chain, deliver, mlQuest, mlQuester, obtain, slay } from './_ml-quests.ts';
import aurelia from '../people/britannia/_aurelia.ts';
import leon from '../people/britannia/_leon.ts';
import ben from '../people/britannia/_ben.ts';
import andros from '../people/britannia/_andros.ts';
import emilio from '../people/britannia/_emilio.ts';
import evan from '../people/britannia/_evan.ts';
import regina from '../people/britannia/_regina.ts';
import verity from '../people/britannia/_verity.ts';
import natalie from '../people/britannia/_natalie.ts';
import patricus from '../people/britannia/_patricus.ts';
import sarakki from '../people/britannia/_sarakki.ts';
import sledge from '../people/britannia/_sledge.ts';
import frederic from '../people/britannia/_frederic.ts';
import szandor from '../people/britannia/_szandor.ts';
import thalia from '../people/britannia/_thalia.ts';

/**
 * Mondain's Legacy's quests of the towns of Britannia: 20 quests, their chains, the
 * givers who offer them (each as its look in game/people/britannia/
 * has it), and the things only these quests have.
 *
 * Written by tools/content-extract (--ml-quest-scripts), afresh each time. The
 * quests with ways of their own are written by hand in game/quests/ml-by-hand.ts.
 */

mlQuest({
  key: 'aemaeth one',
  title: 1075321, // Aemaeth
  description: 1075322,
  refuse: 1075324,
  uncomplete: 1075325,
  complete: 1075326,
  chain: 'aemaeth',
  next: 'aemaeth two',
  doneOnce: true,
  objectives: [
    deliver(
      'basin of crystal clear water',
      'basin of crystal clear water',
      1,
      'szandor',
      'Szandor',
    ),
  ],
  rewards: [{ name: 1075323 }],
});

mlQuest({
  key: 'aemaeth two',
  title: 1075327, // Aemaeth
  description: 1075328,
  refuse: 1075330,
  uncomplete: 1075331,
  complete: 1075332,
  chain: 'aemaeth',
  doneOnce: true,
  objectives: [
    deliver(
      'basin of crystal clear water',
      'basin of crystal clear water',
      1,
      'aurelia',
      'Aurelia',
    ),
  ],
  rewards: [{ item: 'mirror of purification', name: 1075329 }],
});

mlQuest({
  key: 'black order badges',
  title: 1072903, // Black Order Badges
  description: 1072962,
  refuse: 1072971,
  uncomplete: 1072972,
  objectives: [
    obtain('serpent fang sect badge', 'serpent fang badges', 5),
    obtain('tiger claw sect badge', 'tiger claw badges', 5),
    obtain('dragon flame sect badge', 'dragon flame badges', 5),
  ],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'bureaucratic delay',
  title: 1072717, // Bureaucratic Delay
  description: 1072724,
  refuse: 1072725,
  uncomplete: 1072726,
  complete: 1073986,
  chain: 'library friends',
  next: 'the secret ingredient',
  objectives: [deliver('sealing wax order', 'sealing wax order', 1, 'petrus', 'Petrus (Ilshenar)')],
  rewards: [{ name: 1074871 }],
});

mlQuest({
  key: 'evidence',
  title: 1072906, // Evidence
  description: 1072964,
  refuse: 1072975,
  uncomplete: 1072976,
  objectives: [obtain('orders from minax', 'orders from minax', 1)],
  rewards: [{ item: 'reward box', name: 1072584 }],
});

mlQuest({
  key: 'fathers gratitude',
  title: 1075343, // A Father�s Gratitude
  description: 1075344,
  refuse: 1075346,
  uncomplete: 1075347,
  complete: 1075348,
  chain: 'covetous ghost',
  doneOnce: true,
  objectives: [deliver('alchemists bandage', "alchemist's bandage", 1, 'andros', 'Andros')],
  rewards: [{ item: 'andros gratitude', name: 1075345 }],
});

mlQuest({
  key: 'friends of the library',
  title: 1072716, // Friends of the Library
  description: 1072720,
  refuse: 1072721,
  uncomplete: 1072722,
  complete: 1073985,
  chain: 'library friends',
  next: 'bureaucratic delay',
  objectives: [
    deliver(
      'library application',
      'friends of the library application',
      1,
      'sarakki',
      'Sarakki (Britain)',
    ),
  ],
  rewards: [{ name: 1072749 }],
});

mlQuest({
  key: 'ghost of covetous',
  title: 1075287, // A Ghost of Covetous
  description: 1075286,
  refuse: 1075288,
  uncomplete: 1075290,
  complete: 1075291,
  chain: 'covetous ghost',
  next: 'save his dad',
  doneOnce: true,
  objectives: [
    deliver('spirit bottle', 'spirit bottle', 1, 'frederic', 'The Ghost of Frederic Smithson'),
  ],
  rewards: [{ name: 1075284 }],
});

mlQuest({
  key: 'guilty',
  title: 1075311, // Guilty
  description: 1075312,
  refuse: 1075314,
  uncomplete: 1075315,
  complete: 1075316,
  doneOnce: true,
  objectives: [slay('gregorio', 1, ['gregorio'])],
  rewards: [{ item: 'amulet of righteousness', name: 1075313 }],
});

mlQuest({
  key: 'heave ho',
  title: 1074351, // Heave Ho!
  description: 1074519,
  refuse: 1074521,
  uncomplete: 1074522,
  complete: 1074523,
  forceRemember: true,
  objectives: [
    deliver('crate for sledge', 'crates for Sledge', 5, 'sledge', "Sledge (Buc's Den)", {
      seconds: 3600,
    }),
  ],
  rewards: [{ name: 1074875 }],
  onRewarded: (who) => who.tellCliloc(1074948, undefined, { hue: 0x0023 }),
});

mlQuest({
  key: 'honest beggar',
  title: 1075392, // Honest Beggar
  description: 1075393,
  refuse: 1075395,
  uncomplete: 1075396,
  complete: 1075397,
  chain: 'honest beggar',
  next: 'reginas thanks',
  doneOnce: true,
  objectives: [deliver('reginas ring', "regina's ring", 1, 'regina', 'Regina')],
  rewards: [{ name: 1075394 }],
});

mlQuest({
  key: 'ingenuity',
  title: 1074350, // Ingenuity
  description: 1074462,
  refuse: 1074508,
  uncomplete: 1074509,
  complete: 1074510,
  forceRemember: true,
  objectives: [obtain('power crystal', 'power crystals', 10, { image: 0x1f1c })],
  rewards: [{ name: 1074875 }],
  onRewarded: (who) => who.tellCliloc(1074946, undefined, { hue: 0x0023 }),
});

mlQuest({
  key: 'odds and ends',
  title: 1074354, // Odds and Ends
  description: 1074677,
  refuse: 1072270,
  uncomplete: 1074678,
  complete: 1074679,
  objectives: [obtain('primitive fetish', 'primitive fetishes', 12)],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'reginas thanks',
  title: 1075398, // Regina�s Thanks
  description: 1075399,
  refuse: 1075401,
  uncomplete: 1075402,
  complete: 1075403,
  chain: 'honest beggar',
  doneOnce: true,
  objectives: [deliver('reginas letter', "regina's letter", 1, 'evan', 'Evan')],
  rewards: [{ item: 'transparent heart', name: 1075400 }],
});

mlQuest({
  key: 'save his dad',
  title: 1075337, // Save His Dad
  description: 1075338,
  refuse: 1075340,
  uncomplete: 1075341,
  complete: 1075342,
  chain: 'covetous ghost',
  next: 'fathers gratitude',
  doneOnce: true,
  objectives: [
    deliver('dread spider silk', 'dread spider silk', 1, 'leon', 'Leon', { seconds: 600 }),
  ],
  rewards: [{ name: 1075339 }],
});

mlQuest({
  key: 'special delivery',
  title: 1072719, // Special Delivery
  description: 1072741,
  refuse: 1072746,
  uncomplete: 1072747,
  complete: 1073988,
  chain: 'library friends',
  next: 'access to the stacks',
  objectives: [deliver('official sealing wax', 'sealing wax', 1, 'sarakki', 'Sarakki (Britain)')],
  rewards: [{ name: 1072749 }],
});

mlQuest({
  key: 'the secret ingredient',
  title: 1072718, // The Secret Ingredient
  description: 1072727,
  refuse: 1072728,
  uncomplete: 1072729,
  complete: 1073987,
  chain: 'library friends',
  next: 'special delivery',
  objectives: [
    obtain('speckled poison sac', 'speckled poison sacs', 5, { image: 0x023a, seconds: 3600 }),
  ],
  rewards: [{ name: 1074871 }],
});

mlQuest({
  key: 'unfading memories one',
  title: 1075355, // Unfading Memories
  description: 1075356,
  refuse: 1075358,
  uncomplete: 1075359,
  complete: 1075360,
  chain: 'unfading memories',
  next: 'unfading memories two',
  doneOnce: true,
  objectives: [obtain('prismatic amber', 'prismatic amber', 1)],
  rewards: [{ name: 1075357 }],
});

mlQuest({
  key: 'unfading memories three',
  title: 1075373, // Unfading Memories
  description: 1075374,
  refuse: 1075376,
  uncomplete: 1075377,
  complete: 1075378,
  chain: 'unfading memories',
  doneOnce: true,
  objectives: [deliver('brides letter', 'brides letter', 1, 'emilio', 'Artist')],
  rewards: [{ item: 'bleach', name: 1075375 }],
});

mlQuest({
  key: 'unfading memories two',
  title: 1075367, // Unfading Memories
  description: 1075368,
  refuse: 1075370,
  uncomplete: 1075371,
  complete: 1075372,
  chain: 'unfading memories',
  next: 'unfading memories three',
  doneOnce: true,
  objectives: [deliver('portrait of the bride', 'portrait of the bride', 1, 'thalia', 'Bride')],
  rewards: [{ name: 1075369 }],
});

chain('aemaeth', ['aemaeth one', 'aemaeth two']);
chain('covetous ghost', ['ghost of covetous', 'save his dad', 'fathers gratitude']);
chain('unfading memories', [
  'unfading memories one',
  'unfading memories two',
  'unfading memories three',
]);
chain('honest beggar', ['honest beggar', 'reginas thanks']);
chain('library friends', [
  'friends of the library',
  'bureaucratic delay',
  'the secret ingredient',
  'special delivery',
  'access to the stacks',
]);

mlQuester('aurelia', { quests: ['aemaeth one'] });
mlQuester('leon', { quests: [] });
mlQuester('ben', { quests: ['ghost of covetous'] });
mlQuester('andros', { quests: [] });
mlQuester('emilio', { quests: ['unfading memories one'] });
mlQuester('evan', { quests: ['honest beggar'] });
mlQuester('regina', { quests: [] });
mlQuester('verity', { quests: ['friends of the library'] });
mlQuester('natalie', { quests: ['guilty'] });
mlQuester('patricus', { quests: ['heave ho', 'odds and ends'] });
mlQuester('sarakki', { quests: ['black order badges', 'evidence'] });
mlQuester('sledge', { quests: ['ingenuity', 'pointy ears'] });
mlQuester('frederic', { quests: [] });
mlQuester('szandor', { quests: [] });
mlQuester('thalia', { quests: [] });

/** The givers, who are where the world's spawns put them. */
export const givers = [
  creature('aurelia', aurelia),
  creature('leon', leon),
  creature('ben', ben),
  creature('andros', andros),
  creature('emilio', emilio),
  creature('evan', evan),
  creature('regina', regina),
  creature('verity', verity),
  creature('natalie', natalie),
  creature('patricus', patricus),
  creature('sarakki', sarakki),
  creature('sledge', sledge),
  creature('frederic', frederic),
  creature('szandor', szandor),
  creature('thalia', thalia),
];

/** What only these quests have: each a thing with its name, look and colour, and nothing more. */
export const items = [
  item('alchemists bandage', {
    name: "Alchemist's Bandage",
    graphic: 0x0e21,
    hue: 0x0482,
    since: 'ml',
  }), // 1075452
  item('andros gratitude', { name: 'Andros’ Gratitude', graphic: 0x13e3, since: 'ml' }), // 1075345
  item('basin of crystal clear water', {
    name: 'Basin of Crystal-Clear Water',
    graphic: 0x1008,
    since: 'ml',
  }), // 1075303
  item('brides letter', { name: "Bride's Letter", graphic: 0x14ed, since: 'ml' }), // 1075301
  item('crate for sledge', { name: 'Crate for Sledge', graphic: 0x1fff, since: 'ml' }), // 1074520
  item('dragon flame sect badge', {
    name: 'Dragon Flame Sect Badge',
    graphic: 0x023e,
    since: 'ml',
  }), // 1073141
  item('dread spider silk', {
    name: 'Dread Spider Silk',
    graphic: 0x0df8,
    hue: 0x0481,
    since: 'ml',
  }), // 1075319
  item('library application', {
    name: 'Friends of the Library Application',
    graphic: 0x0ec0,
    since: 'ml',
  }), // 1073131
  item('mirror of purification', {
    name: 'Mirror of Purification',
    graphic: 0x1008,
    hue: 0x0530,
    since: 'ml',
  }), // 1075304
  item('official sealing wax', {
    name: 'Official Sealing Wax',
    graphic: 0x1426,
    hue: 0x0084,
    since: 'ml',
  }), // 1072744
  item('portrait of the bride', { name: 'Portrait of the Bride', graphic: 0x0e9f, since: 'ml' }), // 1075300
  item('primitive fetish', { name: 'Primitive Fetish', graphic: 0x023f, hue: 0x0244, since: 'ml' }), // 1074675
  item('prismatic amber', { name: 'Prismatic Amber', graphic: 0x0f25, since: 'ml' }), // 1075299
  item('reginas letter', { name: "Regina's Letter", graphic: 0x14ed, since: 'ml' }), // 1075306
  item('reginas ring', { name: "Regina's Ring", graphic: 0x1f09, since: 'ml' }), // 1075305
  item('sealing wax order', {
    name: 'Sealing Wax Order addressed to Petrus',
    graphic: 0x0ebf,
    since: 'ml',
  }), // 1073132
  item('serpent fang sect badge', {
    name: 'Serpent Fang Sect Badge',
    graphic: 0x023c,
    since: 'ml',
  }), // 1073139
  item('speckled poison sac', { name: 'Speckled Poison Sac', graphic: 0x023a, since: 'ml' }), // 1073133
  item('spirit bottle', { name: 'Spirit bottle', graphic: 0x0efb, since: 'ml' }), // 1075283
  item('tiger claw sect badge', { name: 'A Tiger Claw Sect Badge', graphic: 0x023d, since: 'ml' }), // 1073140
  item('transparent heart', {
    name: 'Transparent Heart',
    graphic: 0x1087,
    hue: 0x04ab,
    since: 'ml',
  }), // 1075400
];
