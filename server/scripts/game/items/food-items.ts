import { item } from '@uojs/server/scripting';
import { FOODS, type Food } from './food.ts';
import { withinReach } from './_reach.ts';

/**
 * Food: every loaf, ham, cheese and apple, of whatever graphic, is eaten by
 * double-clicking it from within a step, a chest beside one as well as the
 * ground (game/items/food.ts). Food that cannot
 * be picked up (a town's laid table, a house's locked-down feast) is only
 * to look at.
 */
const [first = 0x103b, ...rest] = [...FOODS.keys()];

export default item('food', {
  graphic: first,
  alsoGraphics: rest,
  everyOne: true,
  onUse(thing, by) {
    // Food that is part of the scenery, or locked down in a house, is not eaten.
    if (!thing.movable) return;
    // Within a step: what they carry, or what lies near, in a chest beside them as well as on the ground.
    if (!withinReach(by, thing, 1)) return by.tellCliloc(500446); // That is too far away.
    by.engine.service<Food>('food')?.eat(by, thing);
  },
});
