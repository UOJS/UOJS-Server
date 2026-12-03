import { skill, type Being, type Thing } from '@uojs/server/scripting';

/**
 * Taste Identification, in every era:
 * "What would you like to taste?" (502807), and a click within two paces.
 *
 * Food is tasted with the skill, from nothing to a hundred: poison smeared on
 * it is found (1038284), or nothing unusual (1010600); a failed check
 * discerns nothing (502823). A potion is already known for what it is
 * (502813, and its name). Tasting a person would be inappropriate (502816);
 * anything else is not something to taste (502820). What is said of a thing
 * is shown over it.
 *
 * A potion keg is not tasted.
 */
const RANGE = 2;

export default skill('Taste Identification', {
  delay: 1,
  use(by) {
    by.tellCliloc(502807); // What would you like to taste?
    by.pickThen(
      (picked) => {
        if (!picked) return;
        if (picked.being) return by.tellCliloc(502816); // You feel that such an action would be inappropriate.
        const thing = picked.thing;
        if (!thing) return by.tellCliloc(502820); // That's not something you can taste.
        if (!within(by, thing)) return by.tellCliloc(502815); // You are too far away to taste that.
        const potion = by.engine
          .service<{ potionOf(thing: Thing): { effect: number; cliloc?: number } | undefined }>(
            'potions',
          )
          ?.potionOf(thing);
        if (potion) {
          by.tellCliloc(502813, thing); // You already know what kind of potion that is.
          // Mondain's Legacy's are named by words of their own.
          return by.tellCliloc(potion.cliloc ?? 1041314 + potion.effect, thing);
        }
        if (by.engine.service<{ isFood(thing: Thing): boolean }>('food')?.isFood(thing) !== true)
          return by.tellCliloc(502820); // That's not something you can taste.
        if (!by.checkSkill('Taste Identification', by.skill('Taste Identification') / 100, thing))
          return by.tellCliloc(502823, thing); // You cannot discern anything about this substance.
        // 1038284 It appears to have poison smeared on it. / 1010600 You detect nothing unusual about this substance.
        by.tellCliloc(typeof thing.data['poison'] === 'number' ? 1038284 : 1010600, thing);
      },
      undefined,
      { ground: false },
    );
  },
});

/** Within two paces: carried by them, or lying near enough (whoever else carries it, as a vendor's wares are). */
function within(by: Being, thing: Thing): boolean {
  const holder = thing.holder;
  if (holder) return holder.is(by) || (holder.map === by.map && by.distanceTo(holder) <= RANGE);
  return thing.spot !== undefined && thing.map === by.map && by.distanceTo(thing.spot) <= RANGE;
}
