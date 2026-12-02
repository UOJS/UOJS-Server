import { skill, type Thing } from '@uojs/server/scripting';
import type { Poisoning } from '../combat/poisoning.ts';

/**
 * Poisoning: choose a poison potion, then what to put it on, both within two
 * paces. The poisoning system (game/combat/poisoning.ts) says what may be
 * poisoned and how the skill decides it. Ten seconds before another skill.
 */
export default skill('Poisoning', {
  delay: 10,
  use(by) {
    by.tellCliloc(502137); // Select the poison you wish to use
    by.pickThen(
      (first) => {
        const potion = first?.thing;
        if (!potion) return;
        if (!by.canReach(potion)) return by.tellCliloc(500446); // That is too far away.
        const poisoning = by.engine.service<Poisoning>('poisoning');
        const potions = by.engine.service<{
          potionOf(thing: Thing): { poison?: unknown } | undefined;
        }>('potions');
        if (!poisoning || !potions?.potionOf(potion)?.poison) return by.tellCliloc(502139); // That is not a poison potion.
        by.tellCliloc(502142); // To what do you wish to apply the poison?
        by.pickThen(
          (second) => {
            const target = second?.thing;
            if (!target || !potion.exists) return;
            if (!by.canReach(target) && !target.holder?.is(by)) return by.tellCliloc(500446); // That is too far away.
            poisoning.apply(by, potion, target);
          },
          undefined,
          { ground: false },
        );
      },
      undefined,
      { ground: false },
    );
    return 10;
  },
});
