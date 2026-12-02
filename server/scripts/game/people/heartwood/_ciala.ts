import { look } from '../_giver.ts';

/**
 * Ciala the aborist, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Ciala',
  title: 'the aborist',
  female: true,
  race: 'elf',
  hue: 0x8374,
  hair: [0x2fd0, 0x31d],
  stats: [100, 100, 25],
  wears: [
    [0x170b, 3, 0x1bb], // boots
    [0x3175, 5, 0x737], // elven shirt
    [0x1516, 24, 0x21], // skirt
    [0x2b6f, 6, 0x0], // royal circlet
  ],
});
