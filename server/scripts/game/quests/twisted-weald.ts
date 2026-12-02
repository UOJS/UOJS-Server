import { creature } from '@uojs/server/scripting';
import { mlQuest, mlQuester, slay } from './_ml-quests.ts';
import yorus from '../people/twisted-weald/_yorus.ts';
import petrus from '../people/twisted-weald/_petrus.ts';
import jelrice from '../people/twisted-weald/_jelrice.ts';

/**
 * Mondain's Legacy's quests of the Twisted Weald, in Ilshenar: 4 quests, the
 * givers who offer them (each as its look in game/people/twisted-weald/
 * has it).
 *
 * Written by tools/content-extract (--ml-quest-scripts), afresh each time. The
 * quests with ways of their own are written by hand in game/quests/ml-by-hand.ts.
 */

mlQuest({
  key: 'guile irk and spite',
  title: 1074739, // Guile, Irk and Spite
  description: 1074740,
  refuse: 1074745,
  uncomplete: 1074746,
  complete: 1074747,
  objectives: [slay('guile', 1, ['guile']), slay('irk', 1, ['irk']), slay('spite', 1, ['spite'])],
  rewards: [{ item: 'reward box', name: 1072584 }],
});

mlQuest({
  key: 'runaways',
  title: 1072993, // Runaways!
  description: 1073026,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('frenzied ostards', 12, ['frenzied ostard'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuest({
  key: 'something to wail about',
  title: 1073071, // Something to Wail About
  description: 1073561,
  refuse: 1073580,
  uncomplete: 1073581,
  objectives: [slay('wailing banshees', 12, ['wailing banshee'])],
  rewards: [{ item: 'treasure bag', name: 1072583 }],
});

mlQuest({
  key: 'vicious predator',
  title: 1072994, // Vicious Predator
  description: 1073028,
  refuse: 1072270,
  uncomplete: 1072271,
  objectives: [slay('dire wolves', 10, ['dire wolf', 'gnaw'])],
  rewards: [{ item: 'trinket bag', name: 1072341 }],
});

mlQuester('yorus', {
  quests: [
    'bullfighting sort of',
    'forced migration',
    'fine feast',
    'overpopulation',
    'hero in the making',
    'thinning the herd',
    'theyll eat anything',
    'no good fish stealing',
    'wild boar cull',
    'theyre breeding like rabbits',
    'guile irk and spite',
  ],
});
mlQuester('petrus', { quests: ['something to wail about', 'runaways', 'vicious predator'] });
mlQuester('jelrice', { quests: ['something to wail about', 'runaways', 'vicious predator'] });

/** The givers, who are where the world's spawns put them. */
export const givers = [
  creature('yorus', yorus),
  creature('petrus', petrus),
  creature('jelrice', jelrice),
];
