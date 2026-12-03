import { skill, type Being, type Thing } from '@uojs/server/scripting';
import type { ForgottenTreasures } from '../features/treasure-maps/forgotten-treasures.ts';
import type { Locks } from '../items/locks.ts';

/** Publish 105's trap training kits, which Remove Trap is aimed at for their puzzles. */
const KITS = new Set([
  'circuit trap training kit',
  'cylinder trap training kit',
  'slider trap training kit',
]);

/**
 * Remove Trap. Before Endless Journey it takes fifty points of Lockpicking
 * and of Detecting Hidden to try (Publish 105's treasure map revamp ended
 * both requirements, and it never reveals whoever uses it). Aimed at a
 * trapped chest within two paces that is not locked, the
 * skill is checked from the trap's harm to ten points above it; done, the
 * trap is harmless, and failed, it is not set off. A faction's trap is
 * taken apart as game/features/factions/index.ts has it; from Stygian Abyss a
 * goblin floor trap as game/quests/sa-quests.ts has it. From Endless
 * Journey a treasure chest of the era's maps is taken apart over time, as
 * game/features/treasure-maps/forgotten-treasures.ts has it, and a trap training kit gives
 * its puzzle.
 */
export default skill('Remove Trap', {
  use(by) {
    // The two requirements end with Endless Journey (Publish 105).
    const required = !by.engine.era.atLeast('ej');
    if (required && by.skill('Lockpicking') < 50) {
      by.tellCliloc(502366); // You do not know enough about locks.  Become better at picking locks.
      return 10;
    }
    if (required && by.skill('Detecting Hidden') < 50) {
      by.tellCliloc(502367); // You are not perceptive enough.  Become better at detect hidden.
      return 10;
    }
    by.tellCliloc(502368); // Wich trap will you attempt to disarm?
    by.pickThen(
      (picked) => {
        if (picked?.being) return by.tellCliloc(502816); // You feel that such an action would be inappropriate
        const chest = picked?.thing;
        // A faction's trap is the factions' to say (game/features/factions/).
        const factions = by.engine.service<{ disarmTrap(by: Being, trap: Thing): boolean }>(
          'factions',
        );
        if (chest && factions?.disarmTrap(by, chest)) return;
        // A Vice vs Virtue trap, from High Seas (game/features/vice-vs-virtue/).
        const vvv = by.engine.service<{ disarmTrap(by: Being, trap: Thing): boolean }>('vvv');
        if (chest && vvv?.disarmTrap(by, chest)) return;
        // A goblin floor trap, from Stygian Abyss (game/quests/sa-quests.ts).
        const goblins = by.engine.service<{ disarmTrap(by: Being, trap: Thing): boolean }>(
          'sa-quests',
        );
        if (chest && goblins?.disarmTrap(by, chest)) return;
        // From Endless Journey, Publish 105's trap training kits and treasure chests (game/features/treasure-maps/forgotten-treasures.ts).
        const forgotten = by.engine.era.atLeast('ej')
          ? by.engine.service<ForgottenTreasures>('forgotten-treasures')
          : undefined;
        if (chest && forgotten && KITS.has(chest.kind ?? '')) return forgotten.train(chest, by);
        const locks = by.engine.service<Locks>('locks');
        if (!chest || !locks?.isChest(chest)) return by.tellCliloc(502373); // That doesn't appear to be trapped
        const treasure =
          forgotten !== undefined && chest.kind === 'treasure chest' && chest.data['ej'] === true;
        const at = chest.holder ?? chest.spot;
        if (!at || by.distanceTo(at) > 2) return by.tellCliloc(treasure ? 1159058 : 500446); // You are too far away from the chest to manipulate the trigger mechanism. / That is too far away.
        if (locks.isLocked(chest)) return by.tellCliloc(501283); // That is locked.
        const harm = chest.data['trap'];
        if (typeof harm !== 'number') return by.tellCliloc(502373); // That doesn't appear to be trapped
        if (treasure) return forgotten.disarm(chest, by);
        by.sound(0x241);
        if (
          by.checkSkill(
            'Remove Trap',
            Math.min(1, Math.max(0, (by.skill('Remove Trap') - harm) / 10)),
            chest,
          )
        ) {
          locks.disarm(chest);
          by.tellCliloc(502377); // You successfully render the trap harmless
        } else by.tellCliloc(502372); // You fail to disarm the trap... but you don't set it off
      },
      undefined,
      { ground: false },
    );
    return 10;
  },
});
