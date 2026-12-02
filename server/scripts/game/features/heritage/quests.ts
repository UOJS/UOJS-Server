import { creature, item } from '@uojs/server/scripting';
import { deliver, escort, mlQuest, mlQuester, obtain, slay } from '../../quests/_ml-quests.ts';
import enigma from './people/_enigma.ts';
import bravehorn from './people/_bravehorn.ts';
import strongroot from './people/_strongroot.ts';
import maulBear from './people/_maul-bear.ts';
import huntsman from './people/_huntsman.ts';
import arielle from './people/_arielle.ts';
import fabrizio from './people/_fabrizio.ts';
import belulah from './people/_belulah.ts';
import lefty from './people/_lefty.ts';
import ioseph from './people/_ioseph.ts';
import lissbet from './people/_lissbet.ts';

/**
 * Mondain's Legacy's quests of the heritage quests: the boons an elf or a human must earn: 9 quests, the
 * givers who offer them (each as its look in game/features/heritage/people/
 * has it), and the things only these quests have.
 *
 * Written by tools/content-extract (--ml-quest-scripts), afresh each time. The
 * quests with ways of their own are written by hand in game/quests/ml-by-hand.ts.
 */

mlQuest({
  key: 'all season adventurer',
  title: 1074353, // All Season Adventurer
  description: 1074527,
  refuse: 1074528,
  uncomplete: 1074529,
  complete: 1074530,
  forceRemember: true,
  objectives: [
    slay('efreets', 5, ['efreet'], { region: 'Fire' }),
    slay('ice fiends', 5, ['ice fiend'], { region: 'Ice' }),
  ],
  rewards: [{ name: 1074875 }],
  onRewarded: (who) => who.tellCliloc(1074947, undefined, { hue: 0x0023 }),
});

mlQuest({
  key: 'caretaker of the land',
  title: 1072783, // Caretaker of the Land
  description: 1072812,
  refuse: 1072813,
  uncomplete: 1072814,
  complete: 1074175,
  forceRemember: true,
  objectives: [obtain('sosaria sap', 'sap of sosaria', 1, { image: 0x1848 })],
  rewards: [{ name: 1072804 }],
  onRewarded: (who) => who.tellCliloc(1074941, undefined, { hue: 0x0023 }),
});

mlQuest({
  key: 'defending the herd',
  title: 1072785, // Defending the Herd
  description: 1072825,
  refuse: 1072826,
  uncomplete: 1072827,
  forceRemember: true,
  objectives: [escort("Bravehorn's drinking pool")],
  rewards: [{ name: 1072806 }],
  onRewarded: (who) => who.tellCliloc(1074942, undefined, { hue: 0x0023 }),
});

mlQuest({
  key: 'embracing humanity',
  title: 1074349, // Embracing Humanity
  description: 1074357,
  refuse: 1074459,
  uncomplete: 1074460,
  complete: 1074461,
  restartDelay: 3600,
  objectives: [deliver('treat for drithen', 'treat for Drithen', 1, 'drithen', 'Drithen (Umbra)')],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'responsibility',
  title: 1074352, // Responsibility
  description: 1074524,
  refuse: 1074525,
  uncomplete: 1074526,
  forceRemember: true,
  objectives: [escort('Sheep Farm')],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
  onRewarded: (who) => who.tellCliloc(1074949, undefined, { hue: 0x0023 }),
});

mlQuest({
  key: 'seasons',
  title: 1072782, // Seasons
  description: 1072802,
  refuse: 1072810,
  uncomplete: 1072811,
  complete: 1074174,
  forceRemember: true,
  objectives: [obtain(0x097a /* raw fish steak */, 'raw fish steaks', 20, { image: 0x097a })],
  rewards: [{ name: 1072803 }],
  onRewarded: (who) => who.tellCliloc(1074940, undefined, { hue: 0x0023 }),
});

mlQuest({
  key: 'the balance of nature',
  title: 1072786, // The Balance of Nature
  description: 1072829,
  refuse: 1072830,
  uncomplete: 1072831,
  forceRemember: true,
  objectives: [slay('timber wolves', 15, ['timber wolf'], { region: "Huntsman's Forest" })],
  rewards: [{ name: 1072807 }],
  onRewarded: (who) => who.tellCliloc(1074943, undefined, { hue: 0x0023 }),
});

mlQuest({
  key: 'the joys of life',
  title: 1072787, // The Joys of Life
  description: 1072832,
  refuse: 1072833,
  uncomplete: 1072834,
  complete: 1074177,
  forceRemember: true,
  objectives: [obtain('arielles bauble', "arielle's baubles", 3, { image: 0x023b })],
  rewards: [{ name: 1072809 }],
  onRewarded: (who) => who.tellCliloc(1074944, undefined, { hue: 0x0023 }),
});

mlQuest({
  key: 'wonders of the natural world',
  title: 1074444, // Wonders of the Natural World
  description: 1074445,
  refuse: 1074446,
  uncomplete: 1074447,
  complete: 1074448,
  objectives: [obtain(0x0eed /* gold */, 'gold coins', 10000, { image: 0x0eed })],
  rewards: [{ item: 'prism of light admission ticket', name: 1074340 }],
});

mlQuester('enigma', { quests: ['wisdom of the sphynx'] });
mlQuester('bravehorn', { quests: ['defending the herd'], escort: true });
mlQuester('strongroot', { quests: ['caretaker of the land'] });
mlQuester('maul bear', { quests: ['seasons'] });
mlQuester('huntsman', { quests: ['the balance of nature'] });
mlQuester('arielle', { quests: ['the joys of life'] });
mlQuester('fabrizio', { quests: ['gentle blade'] });
mlQuester('belulah', { quests: ['all season adventurer'] });
mlQuester('lefty', { quests: ['wonders of the natural world'] });
mlQuester('ioseph', { quests: ['embracing humanity'] });
mlQuester('lissbet', { quests: ['responsibility'], escort: true });

/** The givers, who are where the world's spawns put them. */
export const givers = [
  creature('enigma', enigma),
  creature('bravehorn', bravehorn),
  creature('strongroot', strongroot),
  creature('maul bear', maulBear),
  creature('huntsman', huntsman),
  creature('arielle', arielle),
  creature('fabrizio', fabrizio),
  creature('belulah', belulah),
  creature('lefty', lefty),
  creature('ioseph', ioseph),
  creature('lissbet', lissbet),
];

/** What only these quests have: each a thing with its look and colour, named by the client's words, and nothing more. */
export const items = [
  // A bauble
  item('arielles bauble', {
    name: 'arielles bauble',
    graphic: 0x023b,
    since: 'ml',
    onCreate: (thing) => thing.set('cliloc', 1073137),
  }),
  // Sap of Sosaria
  item('sosaria sap', {
    name: 'sosaria sap',
    graphic: 0x1848,
    since: 'ml',
    onCreate: (thing) => thing.set('cliloc', 1074178),
  }),
  // Special Treat for Drithen
  item('treat for drithen', {
    name: 'treat for drithen',
    graphic: 0x021b,
    hue: 0x0489,
    since: 'ml',
    onCreate: (thing) => thing.set('cliloc', 1074517),
  }),
];
