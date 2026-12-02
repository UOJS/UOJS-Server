import { creature, item } from '@uojs/server/scripting';
import { chain, deliver, mlQuest, mlQuester, obtain, slay } from './_ml-quests.ts';
import frightenedDryad from '../people/blighted-grove/_frightened-dryad.ts';
import jamal from '../people/blighted-grove/_jamal.ts';

/**
 * Mondain's Legacy's quests of the Blighted Grove: 6 quests, their chains, the
 * givers who offer them (each as its look in game/people/blighted-grove/
 * has it), and the things only these quests have.
 *
 * Written by tools/content-extract (--ml-quest-scripts), afresh each time. The
 * quests with ways of their own are written by hand in game/quests/ml-by-hand.ts.
 */

mlQuest({
  key: 'already dead',
  title: 1074953, // Already Dead
  description: 1074959,
  refuse: 1074965,
  uncomplete: 1074971,
  complete: 1074994,
  chain: 'blighted grove',
  next: 'eureka',
  objectives: [obtain('bone', 'workable samples', 10)],
  rewards: [{ name: 1074962 }],
});

mlQuest({
  key: 'bound to the land',
  title: 1074433, // Bound to the Land
  description: 1074434,
  refuse: 1074435,
  uncomplete: 1074436,
  complete: 1074437,
  objectives: [slay('insane dryads', 12, ['insane dryad']), slay('saliva', 1, ['saliva'])],
  rewards: [{ item: 'dryads blessing', name: 1074345 }],
});

mlQuest({
  key: 'rock and hard place',
  title: 1074951, // A Rock and a Hard Place
  description: 1074958,
  refuse: 1074965,
  uncomplete: 1074969,
  complete: 1074992,
  chain: 'blighted grove',
  next: 'sympathetic magic',
  objectives: [
    obtain('granite', 'rocks', 4, { image: 0x1779 }),
    obtain('blue diamond', 'blue diamonds', 2, { image: 0x3198 }),
  ],
  rewards: [{ name: 1074962 }],
});

mlQuest({
  key: 'sub contracting',
  title: 1074955, // Sub Contracting
  description: 1074961,
  refuse: 1074967,
  uncomplete: 1074973,
  complete: 1074996,
  chain: 'blighted grove',
  objectives: [obtain('samples of corrupted water', 'samples of corrupted water', 3)],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'sympathetic magic',
  title: 1074952, // Sympathetic Magic
  description: 1074957,
  refuse: 1074965,
  uncomplete: 1074970,
  complete: 1074993,
  chain: 'blighted grove',
  next: 'already dead',
  objectives: [obtain('bark fragment', 'bark', 10, { image: 0x318f })],
  rewards: [{ name: 1074962 }],
});

mlQuest({
  key: 'vile poison',
  title: 1074950, // Vile Poison
  description: 1074956,
  refuse: 1074964,
  uncomplete: 1074968,
  complete: 1074991,
  chain: 'blighted grove',
  next: 'rock and hard place',
  objectives: [
    deliver('tainted tree sample', 'tainted tree sample', 1, 'ioseph', 'Ioseph (Jhelom)'),
  ],
  rewards: [{ name: 1074962 }],
});

chain('blighted grove', [
  'vile poison',
  'rock and hard place',
  'sympathetic magic',
  'already dead',
  'eureka',
  'sub contracting',
]);

mlQuester('frightened dryad', { quests: ['bound to the land'] });
mlQuester('jamal', { quests: ['vile poison'] });

/** The givers, who are where the world's spawns put them. */
export const givers = [creature('frightened dryad', frightenedDryad), creature('jamal', jamal)];

/** What only these quests have: each a thing with its name, look and colour, and nothing more. */
export const items = [
  item('samples of corrupted water', {
    name: 'samples of corrupted water',
    graphic: 0x0efe,
    since: 'ml',
  }), // 1074999
  item('tainted tree sample', {
    name: 'tainted tree sample',
    graphic: 0x0de2,
    hue: 0x009d,
    since: 'ml',
  }), // 1074997
];
