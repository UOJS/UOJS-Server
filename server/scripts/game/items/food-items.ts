import { item } from '@uojs/server/scripting';
import { FOODS, type Food } from './food.ts';

/**
 * Food: every loaf, ham, cheese and apple, of whatever graphic, is eaten by
 * double-clicking it from within a step (game/items/food.ts). Food that cannot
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
    const carried = thing.holder?.is(by) === true;
    const spot = thing.spot;
    if (!carried && (!spot || by.distanceTo({ map: by.map, x: spot.x, y: spot.y, z: spot.z }) > 1))
      return by.tellCliloc(500446); // That is too far away.
    by.engine.service<Food>('food')?.eat(by, thing);
  },
});
