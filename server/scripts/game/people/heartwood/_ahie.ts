import { look } from '../_giver.ts';

/**
 * Ahie the cloth weaver, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Ahie',
  title: 'the cloth weaver',
  female: true,
  race: 'elf',
  hue: 0x853f,
  hair: [0x2fcd, 0x90],
  stats: [100, 100, 25],
  wears: [
    [0x1711, 3, 0x901], // thigh boots
    [0x1efd, 5, 0x72b], // fancy shirt
    [0x1515, 20, 0x1c], // cloak
    [0x1516, 24, 0x62], // skirt
    [0x2b6e, 6, 0x0], // circlet
  ],
});
