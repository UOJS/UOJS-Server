import { look } from '../../../people/_giver.ts';

/**
 * Elder Dugan the Prospector, a giver of Stygian Abyss's quests (game/features/underworld/quests.ts): how
 * this giver looks and that it stands where it is.
 * Not read from the original: InitBody: Direction = Direction.Left.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Elder Dugan',
  title: 'the Prospector',
  female: true,
  body: 400,
  hue: 0x83ea,
  hair: [0x203c, 'hair'],
  stats: [100, 100, 25],
  stands: true,
  since: 'sa',
  wears: [
    [0x170f, 3, 0x71b], // shoes
    [0x13cd, 19, 0x0], // leather arms
    [0x13cc, 13, 0x0], // leather chest
    [0x13cb, 4, 0x0], // leather legs
    [0x13c6, 7, 0x0], // leather gloves
    [0x13f8, 2, 0x0], // gnarled staff
  ],
});
