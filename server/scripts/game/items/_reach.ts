import type { Being, Thing } from '@uojs/server/scripting';

/**
 * Whether someone can reach a thing to use it, within so many paces: what
 * they carry, however deep; or what lies in the world, or in a container
 * (however deep) that lies in the world, measured from where that outermost
 * container stands, on its own map. What someone else carries is out of
 * reach.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export function withinReach(by: Being, thing: Thing, paces: number): boolean {
  const holder = thing.holder;
  if (holder) return holder.is(by);
  let outer = thing;
  for (let depth = 0; depth < 32 && outer.container; depth++) outer = outer.container;
  const spot = outer.spot;
  if (!spot) return false;
  const map = outer.map ?? by.map;
  if (map !== by.map) return false;
  return by.distanceTo({ map, x: spot.x, y: spot.y, z: spot.z }) <= paces;
}
