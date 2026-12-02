import { look } from '../_giver.ts';

/**
 * Tallinin the cloth weaver, a giver of Mondain's Legacy's quests (game/quests/sanctuary.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Tallinin',
  title: 'the cloth weaver',
  female: false,
  race: 'elf',
  hue: 0x876c,
  hair: [0x2fc0, 0x26b],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0x2fc4, 3, 0x901], // elven boots
    [0x1fa1, 17, 0x62], // tunic
    [0x1515, 20, 0x71e], // cloak
  ],
});
