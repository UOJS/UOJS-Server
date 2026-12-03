import { creature } from '@uojs/server/scripting';
import { chain, mlQuest, mlQuester, slay } from '../../quests/_ml-quests.ts';
import { look } from '../../people/_giver.ts';

/**
 * Jaacar, the gray goblin of the Underworld, and his two quests, from
 * Stygian Abyss on (the quest engine of Mondain's Legacy, quests/ml-quests.ts):
 *
 * - "Bad Company": ten green goblins slain. His reward is his reward box,
 *   which holds the recipe scroll of the bowl of rotworm stew (500; the
 *   cook's recipe, crafting/sa-crafting.ts and crafting/_recipes.ts).
 * - "A Tangled Web", offered at once after it: twelve blood elementals or
 *   blood worms, whose blood fills his barrel, for a large treasure bag.
 *
 * He stands where the world's spawns put him (the Underworld's spawn file),
 * a gray goblin's body, frozen in place.
 */

mlQuest({
  key: 'bad company',
  title: 1095022, // Bad Company
  description: 1095024,
  refuse: 1095025,
  uncomplete: 1095026,
  complete: 1095030,
  objectives: [slay('green goblins', 10, ['green goblin'])],
  rewards: [{ item: 'jaacar reward box', name: 'Bowl of Rotworm Stew Recipe' }],
  chain: 'jaacar',
  next: 'a tangled web',
  since: 'sa',
});

mlQuest({
  key: 'a tangled web',
  title: 1095032, // A Tangled Web
  description: 1095034,
  refuse: 1095035,
  uncomplete: 1095036,
  completeMessage: 1095038, // Jaacar's barrel is completely full. Return to Jaacar for your reward.
  objectives: [
    slay('blood creatures', 12, ['blood elemental', 'blood worm'], {
      killMessage: 1095037, // Blood from the creature goes into Jaacar's barrel.
    }),
  ],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
  chain: 'jaacar',
  since: 'sa',
});

chain('jaacar', ['bad company', 'a tangled web']);

mlQuester('jaacar', { quests: ['bad company'] });

/** Jaacar, where the world's spawns put him. */
export const givers = [
  creature(
    'jaacar',
    look({
      name: 'Jaacar',
      body: 723,
      stats: [100, 100, 25],
      stands: true,
      since: 'sa',
    }),
  ),
];
