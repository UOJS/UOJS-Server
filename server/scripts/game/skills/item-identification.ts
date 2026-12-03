import { skill } from '@uojs/server/scripting';

/**
 * Item Identification.
 *
 * Aimed at a creature, it says what it appears to be. Aimed at a thing, the
 * skill is tried from nothing to a hundred: before Age of Shadows a weapon or
 * a piece of armour is then known for what it is (`identified`: a magic one
 * is named by its magic, game/items/magic-items-pre-aos.ts) and its name is said; from Age of Shadows on, when tooltips
 * say what things are, its name and a guess at its worth: what a vendor asks
 * for it, or two to seven gold for what no vendor sells. From Stygian Abyss
 * on it says besides what the thing would unravel into for Imbuing, to one
 * with Imbuing enough to unravel it (game/crafting/imbuing.ts).
 */
const guesses = new Map<string, number>();

export default skill('Item Identification', {
  delay: 1,
  use(by) {
    by.tellCliloc(500343); // What do you wish to appraise and identify?
    by.pickThen(
      (picked) => {
        const thing = picked?.thing;
        const being = picked?.being;
        if (!thing && !being) return by.tellCliloc(500353); // You are not certain...
        const aos = by.engine.era.atLeast('aos');
        if (
          !by.checkSkill(
            'Item Identification',
            by.skill('Item Identification') / 100,
            thing ?? being,
          )
        )
          return by.tellCliloc(aos ? 1041352 : 500353); // You have no idea how much it might be worth. / You are not certain...
        if (being) return by.tellCliloc(1041349, undefined, { args: `  ${being.name}` }); // It appears to be:
        if (!thing) return;
        if (!aos) {
          if (thing.arms) {
            const magic = by.engine.service<{
              identify?(thing: NonNullable<typeof picked>['thing'] & object): void;
            }>('magic-items');
            if (magic?.identify) magic.identify(thing);
            else thing.set('identified', true);
          }
          return by.tell(thing.name);
        }
        by.tell(thing.name);
        const key = `${thing.graphic} ${thing.kind ?? ''}`;
        const asked = by.engine
          .service<{ priceOf?(graphic: number, kind?: string): number | undefined }>('trade')
          ?.priceOf?.(thing.graphic, thing.kind);
        if (asked === undefined && !guesses.has(key))
          guesses.set(key, 2 + Math.floor(Math.random() * 6));
        const each = asked ?? guesses.get(key) ?? 2;
        by.tellCliloc(1041351, undefined, { args: `  ${each * thing.amount}` }); // You guess the value of that item at:
        // From Stygian Abyss on, what it would unravel into, for an artificer (game/crafting/imbuing.ts).
        by.engine
          .service<{ identify?(by: unknown, thing: unknown): void }>('imbuing')
          ?.identify?.(by, thing);
      },
      undefined,
      { ground: true },
    );
    return 1;
  },
});
