import { creature, item } from '@uojs/server/scripting';
import { chain, deliver, mlQuest, mlQuester, obtain, slay } from './_ml-quests.ts';
import aernya from '../people/malas/_aernya.ts';
import drithen from '../people/malas/_drithen.ts';
import cohenn from '../people/malas/_cohenn.ts';
import emerillo from '../people/malas/_emerillo.ts';
import gnosos from '../people/malas/_gnosos.ts';
import kia from '../people/malas/_kia.ts';
import gorrow from '../people/malas/_gorrow.ts';

/**
 * Mondain's Legacy's quests of Malas: Bedlam, Umbra and Luna: 10 quests, their chains, the
 * givers who offer them (each as its look in game/people/malas/
 * has it), and the things only these quests have.
 *
 * Written by tools/content-extract (--ml-quest-scripts), afresh each time. The
 * quests with ways of their own are written by hand in game/quests/ml-by-hand.ts.
 */

mlQuest({
  key: 'convince me',
  title: 1074629, // Convince Me
  description: 1074630,
  refuse: 1074631,
  uncomplete: 1074632,
  complete: 1074633,
  chain: 'tuition reimbursement',
  next: 'tuition reimbursement',
  objectives: [
    slay('red death', 1, ['red death'], { region: 'Bedlam' }),
    slay('gore fiends', 10, ['gore fiend'], { region: 'Bedlam' }),
    slay('rotting corpses', 8, ['rotting corpse'], { region: 'Bedlam' }),
  ],
  rewards: [{ name: 1074634 }],
});

mlQuest({
  key: 'culinary crisis',
  title: 1074755, // Culinary Crisis
  description: 1074756,
  refuse: 1074757,
  uncomplete: 1074758,
  complete: 1074759,
  objectives: [
    obtain(0x1727 /* dates */, 'bunch of dates', 20, { image: 0x1727 }),
    obtain(0x097e /* cheese wheel */, 'wheels of cheese', 5, { image: 0x097e }),
  ],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'fooling aernya',
  title: 1074618, // Fooling Aernya
  description: 1074619,
  refuse: 1074620,
  uncomplete: 1074621,
  complete: 1074622,
  chain: 'tuition reimbursement',
  next: 'not quite that easy',
  objectives: [
    deliver(
      'signed tuition reimbursement form',
      'signed tuition reimbursement form',
      1,
      'aernya',
      'Aernya (Umbra)',
    ),
  ],
  rewards: [{ name: 1074634 }],
});

mlQuest({
  key: 'gone native',
  title: 1074855, // Gone Native
  description: 1074856,
  refuse: 1074857,
  uncomplete: 1074858,
  complete: 1074859,
  objectives: [slay('master theophilus', 1, ['master theophilus'])],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'misplaced',
  title: 1074438, // Misplaced
  description: 1074439,
  refuse: 1074441,
  uncomplete: 1074442,
  complete: 1074443,
  objectives: [
    obtain('disintegrating thesis notes', 'disintegrating thesis notes', 5, { image: 0x0ef5 }),
  ],
  rewards: [{ item: 'librarians key', name: 1074347 }],
});

mlQuest({
  key: 'mistaken identity',
  title: 1074573, // Mistaken Identity
  description: 1074574,
  refuse: 1074606,
  uncomplete: 1074605,
  complete: 1074607,
  chain: 'tuition reimbursement',
  next: 'you scratch my back',
  objectives: [
    deliver(
      'tuition reimbursement form',
      'tuition reimbursement form',
      1,
      'gorrow',
      'Gorrow (Luna)',
    ),
  ],
  rewards: [{ name: 1074634 }],
});

mlQuest({
  key: 'momento',
  title: 1074750, // Momento!
  description: 1074751,
  refuse: 1074752,
  uncomplete: 1074753,
  complete: 1074754,
  objectives: [obtain('resolves bridle', "resolve's bridle", 1, { image: 0x1727 })],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'pointy ears',
  title: 1074640, // Pointy Ears
  description: 1074641,
  refuse: 1074642,
  uncomplete: 1074643,
  complete: 1074644,
  objectives: [obtain('severed elf ears', 'severed elf ears', 20, { image: 0x312d })],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'tuition reimbursement',
  title: 1074634, // Tuition Reimbursement
  description: 1074635,
  refuse: 1074636,
  uncomplete: 1074637,
  complete: 1074638,
  chain: 'tuition reimbursement',
  objectives: [
    deliver(
      'completed tuition reimbursement form',
      'completed tuition reimbursement form',
      1,
      'aernya',
      'Aernya (Umbra)',
    ),
  ],
  rewards: [{ item: 'reward box', name: 1072584 }],
});

mlQuest({
  key: 'you scratch my back',
  title: 1074608, // You Scratch My Back
  description: 1074609,
  refuse: 1074615,
  uncomplete: 1074616,
  complete: 1074617,
  chain: 'tuition reimbursement',
  next: 'fooling aernya',
  objectives: [
    obtain('unicorn ribs', 'unicorn ribs', 1),
    obtain('kirin brains', 'ki-rin brains', 2),
    obtain('pixie leg', 'pixie legs', 5),
  ],
  rewards: [{ name: 1074634 }],
});

chain('tuition reimbursement', [
  'mistaken identity',
  'you scratch my back',
  'fooling aernya',
  'not quite that easy',
  'convince me',
  'tuition reimbursement',
]);

mlQuester('aernya', { quests: ['mistaken identity'] });
mlQuester('drithen', { quests: ['tale of tail', 'pointy ears'] });
mlQuester('cohenn', { quests: ['misplaced'] });
mlQuester('emerillo', { quests: ['culinary crisis'] });
mlQuester('gnosos', { quests: ['common brigands', 'gone native', 'pointy ears'] });
mlQuester('kia', { quests: ['momento'] });
mlQuester('gorrow', { quests: ['common brigands', 'forked tongue', 'pointy ears'] });

/** The givers, who are where the world's spawns put them. */
export const givers = [
  creature('aernya', aernya),
  creature('drithen', drithen),
  creature('cohenn', cohenn),
  creature('emerillo', emerillo),
  creature('gnosos', gnosos),
  creature('kia', kia),
  creature('gorrow', gorrow),
];

/** What only these quests have: each a thing with its name, look and colour, and nothing more. */
export const items = [
  item('completed tuition reimbursement form', {
    name: 'Completed Tuition Reimbursement Form',
    graphic: 0x14f0,
    since: 'ml',
  }), // 1074625
  item('disintegrating thesis notes', {
    name: 'Disintegrating Thesis Notes',
    graphic: 0x0e36,
    since: 'ml',
  }), // 1074440
  item('kirin brains', { name: 'Ki-Rin Brains', graphic: 0x1cf0, hue: 0x00d7, since: 'ml' }), // 1074612
  item('pixie leg', { name: 'Pixie Leg', graphic: 0x1608, hue: 0x01c2, since: 'ml' }), // 1074613
  item('resolves bridle', { name: "Resolve's Bridle", graphic: 0x1374, since: 'ml' }), // 1074761
  item('severed elf ears', {
    name: 'severed elf ears',
    graphic: 0x312d,
    alsoGraphics: [0x312e],
    since: 'ml',
  }),
  item('signed tuition reimbursement form', {
    name: 'Signed Tuition Reimbursement Form',
    graphic: 0x14f0,
    since: 'ml',
  }), // 1074614
  item('tuition reimbursement form', {
    name: 'Tuition Reimbursement Form (in triplicate)',
    graphic: 0x0e3a,
    hue: 0x0395,
    since: 'ml',
  }), // 1074610
  item('unicorn ribs', { name: 'Unicorn Ribs', graphic: 0x09f1, hue: 0x014b, since: 'ml' }), // 1074611
];
