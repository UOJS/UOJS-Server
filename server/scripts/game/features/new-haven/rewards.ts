import { system } from '@uojs/server/scripting';
import { spent } from './_rewards.ts';

/**
 * What New Haven's quests' rewards ask of the rest of the game, from
 * Mondain's Legacy on (the rewards are game/features/new-haven/items.ts): the
 * Hammer of Hephaestus cannot be taken in hand while it waits to recharge.
 * Its uses, and Jacob's Pickaxe's, are spent and regained where tools wear
 * (game/crafting/crafting.ts, game/crafting/gathering.ts; _rewards.ts).
 */
export default system(
  'new-haven-rewards',
  ({ forbid }) => {
    forbid('equip', (_by, thing) => {
      if (thing.kind !== 'hammer of hephaestus' || !spent(thing)) return;
      return 'You must wait a moment for it to recharge.'; // 1072306
    });
  },
  {
    about:
      "New Haven's quest rewards: the Hammer of Hephaestus not taken in hand while it recharges.",
    since: 'ml',
  },
);
