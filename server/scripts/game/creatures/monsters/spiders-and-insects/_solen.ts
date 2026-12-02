import type { Creature, Thing } from '@uojs/server/scripting';

/**
 * What every solen carries, from Age of Shadows on: so much zoogi fungus, now and then a great deal more, and one time in a
 * hundred a picnic basket with a bottle of wine and a wedge of cheese in it.
 * Found on its body.
 *
 * A queen's ball of summoning and a warrior's bracelet of binding (one time
 * in twenty each) are in their own files' loot.
 *
 * Left out: what solens do in a fight beyond biting (a queen's acid sac and
 * egg sacs, and the acid breath of later expansions).
 *
 * Not a script itself (files that begin with an underscore are not read as
 * scripts): the solens beside it are made with this. Whether a solen leaves
 * a friend of its colony alone is game/features/solen-hives/index.ts's.
 */
export function solenSpoils(usual: number, rare?: number) {
  return (self: Creature, _killer: unknown, corpse: Thing | undefined): void => {
    if (
      !corpse ||
      !self.engine.era.atLeast('aos') ||
      self.summoned ||
      self.masterSerial !== undefined
    )
      return;
    if (Math.random() < 0.01) {
      const basket = corpse.add(0x0e7a);
      basket?.add('bottle of wine');
      basket?.add(0x097d); // a wedge of cheese
    }
    corpse.add('zoogi fungus', rare !== undefined && Math.random() < 0.05 ? rare : usual);
  };
}
