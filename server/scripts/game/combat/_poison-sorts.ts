import type { Being, Thing } from '@uojs/server/scripting';

/**
 * Mondain's Legacy's two poisons with something of their own besides their
 * strength, darkglow and parasitic (game/items/potions.ts, afflictions.ts): what has
 * been poisoned with one keeps its sort as `poisonSort` beside its `poison`,
 * a weapon, a shuriken or a dart, food or drink alike, and whoever it
 * poisons is poisoned with that sort.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export type PoisonSort = 'darkglow' | 'parasitic';

/** The sort of poison a thing holds, if it is one of these. */
export function poisonSortOf(thing: Thing | undefined): PoisonSort | undefined {
  const sort = thing?.data['poisonSort'];
  return sort === 'darkglow' || sort === 'parasitic' ? sort : undefined;
}

/** Poisons someone as `Being.poison` does, with the sort where there is one. */
export function poisonWith(
  target: Being,
  level: number,
  by: Being | undefined,
  sort: PoisonSort | undefined,
): boolean {
  const afflictions = target.engine.service<{
    poison(who: Being, level: number, by: Being | undefined, sort?: PoisonSort): boolean;
  }>('afflictions');
  return sort && afflictions
    ? afflictions.poison(target, level, by, sort)
    : target.poison(level, by);
}
