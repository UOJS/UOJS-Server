import { creature } from '@uojs/server/scripting';
import { escort, mlQuest, mlQuester, obtain } from './_ml-quests.ts';
import lucius from '../people/paroxysmus/_lucius.ts';
import kodar from '../people/paroxysmus/_kodar.ts';

/**
 * Mondain's Legacy's quests of the Palace of Paroxysmus: 2 quests, the
 * givers who offer them (each as its look in game/people/paroxysmus/
 * has it).
 *
 * Written by tools/content-extract (--ml-quest-scripts), afresh each time. The
 * quests with ways of their own are written by hand in game/quests/ml-by-hand.ts.
 */

mlQuest({
  key: 'kodars rescue',
  title: 1073066, // Kodar's Rescue
  description: 1074704,
  refuse: 1074705,
  uncomplete: 1074706,
  complete: 1074707,
  doneOnce: true,
  objectives: [escort('Paroxysmus Exit', { label: 1074780 })],
  rewards: [{ item: 'large treasure bag', name: 1072706 }],
});

mlQuest({
  key: 'watch your step',
  title: 1074454, // Watch Your Step
  description: 1074455,
  refuse: 1074456,
  uncomplete: 1074457,
  complete: 1074458,
  objectives: [obtain(0x0eed /* gold */, 'gold', 5000, { image: 0x0eed })],
  rewards: [{ item: 'magical rope', name: 1074338 }],
});

mlQuester('lucius', { quests: ['watch your step'] });
mlQuester('kodar', { quests: ['kodars rescue'], escort: true, callouts: [1074202] });

/** The givers, who are where the world's spawns put them. */
export const givers = [creature('lucius', lucius), creature('kodar', kodar)];
