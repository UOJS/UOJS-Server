import { creature } from '@uojs/server/scripting';
import { mlQuester } from './_ml-quests.ts';
import farmerNash from '../people/holy-city/_farmer-nash.ts';
import naxatilor from '../people/holy-city/_naxatilor.ts';

/**
 * Stygian Abyss's quests of the Holy City and Farmer Nash's fields: 0 quests, the
 * givers who offer them (each as its look in game/people/holy-city/
 * has it).
 *
 * Written by tools/content-extract (--ml-quest-scripts), afresh each time. The
 * quests with ways of their own are written by hand in game/quests/sa-by-hand.ts.
 */

mlQuester('farmer nash', { quests: ['in the weeds'] });
mlQuester('naxatilor', { quests: ['the arisen'] });

/** The givers, who are where the world's spawns put them. */
export const givers = [creature('farmer nash', farmerNash), creature('naxatilor', naxatilor)];
