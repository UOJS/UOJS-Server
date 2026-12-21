import { creature, item } from '@uojs/server/scripting';
import { chain, mlQuest, mlQuester, obtain, slay } from '../../quests/_ml-quests.ts';
import barreraak from './people/_barreraak.ts';
import dugan from './people/_dugan.ts';
import gretchen from './people/_gretchen.ts';
import quartermasterFlint from './people/_quartermaster-flint.ts';
import tobin from './people/_tobin.ts';
import vernix from './people/_vernix.ts';
import xenrr from './people/_xenrr.ts';

/**
 * Stygian Abyss's quests of the Underworld: 9 quests, their chains, the
 * givers who offer them (each as its look in game/features/underworld/people/
 * has it), and the things only these quests have.
 *
 * Generated from the game's quest data, afresh each time. The
 * quests with ways of their own are written by hand in game/quests/sa-by-hand.ts.
 */

mlQuest({
  key: 'bibliophile',
  title: 1094968,
  description: 1094970,
  refuse: 1094971,
  uncomplete: 1094972,
  complete: 1094975,
  chain: 'flint the quartermaster',
  objectives: [obtain('flints logbook', "Flint's Logbook", 1, { image: 0x1c11 })],
  rewards: [{ item: 'keg of flints pungnent brew', name: 1113608 }],
  onObtained: (who) => who.tellCliloc(1094974, undefined),
  since: 'sa',
});

mlQuest({
  key: 'curiosities',
  title: 1094976, // Curiosities
  description: 1094978,
  refuse: 1094979,
  uncomplete: 1094980,
  complete: 1094981,
  objectives: [
    obtain('fertile dirt', 'Fertile Dirt', 3, { image: 0x0f81 }),
    obtain('bone', 'Bone', 3, { image: 0x0f7e }),
  ],
  rewards: [{ item: 'exploding tar potion', name: 1095147 }],
  since: 'sa',
});

mlQuest({
  key: 'done in the name of tinkering',
  title: 1094983,
  description: 1094985,
  refuse: 1094986,
  uncomplete: 1094987,
  complete: 1094988,
  objectives: [obtain('floor trap component', 'Floor Trap Component', 5, { image: 0x0c2d })],
  rewards: [{ item: 'goblin floor trap kit', name: 1113293 }],
  since: 'sa',
});

mlQuest({
  key: 'ending the threat',
  title: 1095012,
  description: 1095014,
  refuse: 1095015,
  uncomplete: 1095016,
  complete: 1095017,
  doneOnce: true,
  after: ['missing', 'the lost brightwhistle'],
  objectives: [slay('Gray Goblin', 10, ['gray goblin'])],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
  since: 'sa',
});

mlQuest({
  key: 'green with envy',
  title: 1095118, // Green with Envy
  description: 1095120,
  refuse: 1095121,
  uncomplete: 1095122,
  complete: 1095123,
  objectives: [obtain('eye of navrey', 'eye of Navrey', 1, { image: 0x1f1c })],
  rewards: [{ item: 'reward box', name: 1072584 }],
  since: 'sa',
});

mlQuest({
  key: 'missing',
  title: 1094949,
  description: 1094951,
  refuse: 1094952,
  uncomplete: 1094953,
  complete: 1094956,
  doneOnce: true,
  objectives: [
    obtain('ariel haven writ of membership', 'Ariel Haven Writ of Membership', 4, {
      image: 0x2831,
    }),
  ],
  rewards: [{ item: 'candlewood torch', name: 1094957 }],
  since: 'sa',
});

mlQuest({
  key: 'scraping the bottom',
  title: 1095059, // Scraping the Bottom
  description: 1095061,
  refuse: 1095062,
  uncomplete: 1095063,
  complete: 1095065,
  objectives: [obtain('mud puppy', 'Mud Puppy', 1, { image: 0x09cc })],
  rewards: [{ item: 'xenrr fishing pole', name: 1095066 }],
  since: 'sa',
});

mlQuest({
  key: 'something fishy',
  title: 1095041, // Something Fishy
  description: 1095043,
  refuse: 1095044,
  uncomplete: 1095045,
  complete: 1095048,
  objectives: [obtain('red herring', 'Red Herring', 1, { image: 0x09cc })],
  rewards: [{ item: 'barreraaks ring', name: 1095049 }],
  since: 'sa',
});

mlQuest({
  key: 'thieves be afoot',
  title: 1094958,
  description: 1094960,
  refuse: 1094961,
  uncomplete: 1094962,
  complete: 1094965,
  chain: 'flint the quartermaster',
  next: 'bibliophile',
  objectives: [obtain('barrel of barley', 'Barrel of Barley', 4, { image: 0x0fae })],
  rewards: [{ item: 'bottle of flints pungnent brew', name: 1094967 }],
  onObtained: (who) => who.tellCliloc(1094964, undefined),
  since: 'sa',
});

chain('flint the quartermaster', ['thieves be afoot', 'bibliophile']);

mlQuester('barreraak', { quests: ['something fishy'] });
mlQuester('dugan', { quests: ['missing', 'ending the threat'] });
mlQuester('gretchen', { quests: ['curiosities'] });
mlQuester('quartermaster flint', { quests: ['thieves be afoot'] });
mlQuester('tobin', { quests: ['done in the name of tinkering'], callouts: [1094984] });
mlQuester('vernix', { quests: ['untangling the web', 'green with envy'] });
mlQuester('xenrr', { quests: ['scraping the bottom'] });

/** The givers, who are where the world's spawns put them. */
export const givers = [
  creature('barreraak', barreraak),
  creature('dugan', dugan),
  creature('gretchen', gretchen),
  creature('quartermaster flint', quartermasterFlint),
  creature('tobin', tobin),
  creature('vernix', vernix),
  creature('xenrr', xenrr),
];

/** What only these quests have: each a thing with its name, look and colour, and nothing more. */
export const items = [
  item('ariel haven writ of membership', {
    name: 'Ariel Haven Writ of Membership',
    graphic: 0x2831,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1094998),
  }), // 1094998
  item('barrel of barley', {
    name: 'Barrel of Barley',
    graphic: 0x0fae,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1094999),
  }), // 1094999
  item('flints logbook', {
    name: "Flint's Logbook",
    graphic: 0x1c11,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1095000),
  }), // 1095000
  item('mud puppy', {
    name: 'Mud Puppy',
    graphic: 0x09cc,
    hue: 0x0283,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1095117),
  }), // 1095117
  item('red herring', {
    name: 'Red Herring',
    graphic: 0x09cc,
    hue: 0x0151,
    since: 'sa',
    onCreate: (thing) => thing.set('cliloc', 1095046),
  }), // 1095046
];
