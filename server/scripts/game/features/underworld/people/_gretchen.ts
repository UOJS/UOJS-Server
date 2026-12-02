import { look } from '../../../people/_giver.ts';

/**
 * Gretchen the Alchemist, a giver of Stygian Abyss's quests (game/features/underworld/quests.ts): how
 * this giver looks and that it stands where it is.
 * Not read from the original: InitBody: Direction = Direction.East.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Gretchen',
  title: 'the Alchemist',
  female: true,
  race: 'elf',
  hue: 0x83e7,
  hair: [0x2047, 0x465],
  stats: [100, 100, 25],
  stands: true,
  since: 'sa',
  wears: [
    [0x170f, 3, 0x75e], // shoes
    [0x2fba, 22, 0x1bb], // female elven robe
    [0xe89, 2, 0x0], // quarter staff
  ],
});
