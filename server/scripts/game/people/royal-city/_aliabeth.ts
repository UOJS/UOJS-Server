import type { CreatureScript } from '@uojs/server/scripting';
import { look } from '../_giver.ts';
import { TINKER_WARES, TINKERS_OWN } from '../shopkeepers/_tinker-wares.ts';

/**
 * Aliabeth the Tinker, a giver of Stygian Abyss's quests (game/quests/royal-city.ts): how
 * this giver looks, and her shop, a tinker's (shopkeepers/_tinker-wares.ts). She is a
 * human, so the gargoyle tinker's aud-char and book are not hers.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default {
  ...look({
    name: 'Aliabeth',
    title: 'the Tinker',
    female: true,
    since: 'sa',
    wears: [
      [0x1537, 24, 'neutral'], // kilt
      [0x1517, 5, 'neutral'], // shirt
      [0x170d, 3, 0x0], // sandals
    ],
  }),
  sells: [...TINKER_WARES, ...TINKERS_OWN],
} satisfies CreatureScript;
