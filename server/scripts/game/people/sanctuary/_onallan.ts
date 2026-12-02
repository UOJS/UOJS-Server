import { look } from '../_giver.ts';

/**
 * Elder Onallan the wise, a giver of Mondain's Legacy's quests (game/quests/sanctuary.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Elder Onallan',
  title: 'the wise',
  female: false,
  race: 'elf',
  hue: 'skin',
  hair: [0x2fd0, 0x322],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0x170f, 3, 0x70a], // shoes
    [0x1515, 20, 0x651], // cloak
    [0x2d25, 2, 0x0], // wild staff
  ],
});
