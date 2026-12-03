import { system, type Being } from '@uojs/server/scripting';
import { REPEL, isSeared } from './_creature-abilities.ts';

/**
 * What the library of creatures' abilities (_creature-abilities.ts) does to
 * the harm and the healing of others, which an ability's own moments cannot:
 *
 * - Repel: one time in ten as a creature that has it is harmed by someone
 *   near (a blow or a spell), thirty seconds apart, for 30 mana, half the
 *   harm is turned back on them, all of it direct, and the creature takes
 *   none (1070844).
 * - Searing Wounds: what heals someone whose wounds are cauterized heals
 *   half (1151178).
 *
 * Offered to the rest of the game under the name "creature-abilities".
 */
export default system(
  'creature-abilities',
  ({ engine, adjust, provide }) => {
    /** Whether a creature has an ability of the library by its name, its kind's or its own. */
    const has = (who: Being, name: string): boolean =>
      !who.isPlayer && (who.natural?.abilities.includes(name) ?? false);
    let turning = false;

    /** Repel, as a blow or a spell's harm lands: what is left of it (none, where it is turned back), or nothing to leave it. */
    function repel(target: Being, from: Being, damage: number): number | undefined {
      if (turning || from.is(target) || damage <= 0 || !has(target, REPEL.name)) return;
      // A pet pays the mana (Publish 97); a wild one none: the fan dancer, whose Repel is Samurai Empire's, has twenty-odd
      // Intelligence and could never pay thirty.
      const pays = target.masterSerial !== undefined;
      if (target.dead || target.distanceTo(from) > 12 || (pays && target.mana < REPEL.mana)) return;
      if (Math.random() >= REPEL.chance) return;
      if (engine.now() < Number(target.data['next repel'] ?? 0)) return;
      target.data['next repel'] = engine.now() + REPEL.seconds;
      if (pays) target.setMana(target.mana - REPEL.mana);
      from.tellCliloc(1070844); // The creature repels the attack back at you.
      from.effect(0x37b9, { speed: 10, duration: 5 });
      const back = Math.trunc(damage / 2);
      if (back > 0) {
        turning = true;
        try {
          from.damage(back, target);
        } finally {
          turning = false;
        }
      }
      return 0;
    }
    // Only a blow or a spell: poison, a field or a bleeding wound is never turned back.
    adjust('damage', (attacker, target, damage) => repel(target, attacker, damage));
    adjust('spellDamage', (caster, target, damage) => repel(target, caster, damage));

    adjust('heal', (target, _by, amount) => {
      if (!isSeared(target) || amount <= 0) return;
      target.tellCliloc(1151178); // The cauterized wound resists some of your healing.
      return Math.max(1, Math.trunc(amount / 2));
    });

    provide('creature-abilities', {
      /** Whether someone's wounds are cauterized now (Searing Wounds). */
      seared: (who: Being) => isSeared(who),
    });
  },
  "What the library of creatures' abilities does to others' harm and healing: Repel turning harm back, Searing Wounds halving what heals.",
);
