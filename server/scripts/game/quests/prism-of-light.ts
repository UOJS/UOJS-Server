import { item } from '@uojs/server/scripting';
import { mlQuest, mlQuester, obtain } from './_ml-quests.ts';

/**
 * Mondain's Legacy's quests of the Prism of Light: 4 quests, the
 * givers who offer them (each as its look in game/people/prism-of-light/
 * has it), and the things only these quests have.
 *
 * Written by tools/content-extract (--ml-quest-scripts), afresh each time. The
 * quests with ways of their own are written by hand in game/quests/ml-by-hand.ts.
 */

mlQuest({
  key: 'crystalline fragments',
  title: 1073054, // Crystalline Fragments
  description: 1074662,
  refuse: 1074663,
  uncomplete: 1074665,
  complete: 1074667,
  objectives: [obtain('crystalline fragments', 'crystalline fragments', 10)],
  rewards: [{ item: 'smiths craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'heart of ice',
  title: 1073056, // Heart of Ice
  description: 1074662,
  refuse: 1074663,
  uncomplete: 1074666,
  complete: 1074667,
  objectives: [obtain('icy heart', 'icy hearts', 6, { image: 0x1ced })],
  rewards: [{ item: 'smiths craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'in the belly of the beast',
  title: 1073049, // In the Belly of the Beast
  description: 1074658,
  refuse: 1074659,
  uncomplete: 1074660,
  complete: 1074661,
  objectives: [obtain('lucky dagger', 'lucky dagger', 1)],
  rewards: [{ item: 'smiths craftsman satchel', name: 1074282 }],
});

mlQuest({
  key: 'protectors essence',
  title: 1073052, // Protector's Essence
  description: 1074662,
  refuse: 1074663,
  uncomplete: 1074664,
  complete: 1074667,
  objectives: [obtain('protectors essence', "protector's essences", 5, { image: 0x1ed1 })],
  rewards: [{ item: 'smiths craftsman satchel', name: 1074282 }],
});

mlQuester('frazer', { quests: ['in the belly of the beast'] });
mlQuester('neil', { quests: ['crystalline fragments', 'protectors essence', 'heart of ice'] });

/** What only these quests have: each a thing with its name, look and colour, and nothing more. */
export const items = [
  item('crystalline fragments', {
    name: 'Crystalline Fragments',
    graphic: 0x223b,
    hue: 0x047e,
    since: 'ml',
  }), // 1073160
  item('icy heart', { name: 'Icy Heart', graphic: 0x024b, since: 'ml' }), // 1073162
  item('lucky dagger', { name: 'Lucky Dagger', graphic: 0x0f52, hue: 0x08a5, since: 'ml' }), // 1151983
  item('protectors essence', { name: "Protector's Essence", graphic: 0x023f, since: 'ml' }), // 1073159
];
