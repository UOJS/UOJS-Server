import { look } from '../_giver.ts';

/**
 * Farmer Nash, a giver of Stygian Abyss's quests (game/quests/holy-city.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Farmer Nash',
  female: false,
  race: 'gargoyle',
  hair: ['random', 'hair'],
  stats: [100, 100, 25],
  since: 'sa',
  wears: [
    [0x170d, 3, 0x74a], // sandals
    [0x1f03, 22, 0x498], // robe
  ],
});
