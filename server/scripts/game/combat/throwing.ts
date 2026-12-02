import { system, type Being, type Weapon } from '@uojs/server/scripting';
import { THROW_TOO_FAR, shieldMalus, throwChance, throwReach } from '../items/_sa-properties.ts';

/**
 * Throwing, the gargoyles' fighting skill, from Stygian Abyss on: the
 * boomerang, the cyclone and the soul glaive (the item catalogue's, skill
 * "Throwing"). As the expansion's publish (September 2009) gave it:
 *
 * - Nothing is used up: the weapon flies at its target as itself and comes
 *   back to its thrower a third of a second later, hit or miss (but after a
 *   Mystic Arc, which sends it on to a second foe: weapon-abilities.ts).
 * - Its reach grows with strength: from its least (boomerang 4, cyclone 6,
 *   soul glaive 8) a tile for each third of the strength between what it
 *   needs and 140, to three more at 140 (7, 9 and 11). Past 140 a little
 *   further, to eleven tiles at most; but beyond the weapon's best its blows
 *   lose 47 per cent ("a sweet spot of range and power").
 * - Too close is a poor throw: next to the target 12 per cent less likely to
 *   hit, which Swordsmanship makes up (a hundred and twenty points gives a
 *   little more), as the publish said; nearer than its least reach, 12 per
 *   cent less whatever the skill. (The game's own scripts make up the near
 *   miss by Throwing and dexterity instead; the publish is followed.)
 * - All three are one-handed, so a gargoyle may carry a shield, at a price:
 *   holding one, a thrower hits by a share less, and is hit by the same share
 *   more (1200 over Parrying per cent, at most 90: twelve at a hundred, ten
 *   at a hundred and twenty).
 *
 * The rest is any weapon's: its skill (with the gargoyles' least of 20 and
 * nobody else learning it: the server's skills), Tactics, its two moves
 * (Mystic Arc, Infused Throw and the older ones), its properties.
 */

/** What throwing offers the fight, under "throwing". */
export interface Throwing {
  /** Whether a weapon is thrown (and so uses nothing up, and comes back). */
  thrown(weapon: Weapon): boolean;
  /** How far someone reaches with a weapon: a thrown one's by their strength, anything else's own. */
  reach(who: Being, weapon: Weapon): number;
  /** The chance to hit as throwing changes it: too close, a thrower's shield, or striking at a thrower with one. */
  chance(attacker: Being, target: Being, weapon: Weapon, chance: number): number;
  /** What a thrown blow loses beyond the weapon's best reach, in per cent. */
  tooFar(attacker: Being, target: Being, weapon: Weapon): number;
  /** Shows the weapon flying at its target, and coming back unless `stays`. */
  fly(attacker: Being, target: Being, weapon: Weapon, stays: boolean): void;
}

export default system(
  'throwing',
  ({ engine, provide }) => {
    const sa = (): boolean => engine.era.atLeast('sa');
    const thrown = (weapon: Weapon): boolean =>
      weapon.skill === 'Throwing' && weapon.ranged !== undefined && weapon.ranged.ammo === 0;
    /** What a thrown weapon needs of its wielder's strength, by the era's numbers. */
    const needs = (weapon: Weapon): number => weapon.aos?.ml?.strength ?? weapon.aos?.strength ?? 0;
    const best = (weapon: Weapon): number => weapon.ranged?.range ?? 1;
    const distance = (a: Being, b: Being): number => Math.hypot(a.x - b.x, a.y - b.y);

    const throwing: Throwing = {
      thrown: (weapon) => sa() && thrown(weapon),
      reach(who, weapon) {
        if (!sa() || !thrown(weapon) || !who.isPlayer) return weapon.ranged?.range ?? 1;
        return throwReach(best(weapon), who.str, needs(weapon));
      },
      chance(attacker, target, weapon, chance) {
        if (!sa()) return chance;
        let made = chance;
        if (thrown(weapon) && attacker.isPlayer) {
          const shield = attacker.shield ? attacker.skill('Parrying') : undefined;
          made = throwChance(
            made,
            attacker.distanceTo(target) <= 1 ? 1 : distance(attacker, target),
            best(weapon) - 3,
            attacker.skill('Swordsmanship'),
            shield,
          );
        }
        // Striking at a thrower who holds a shield is the easier.
        if (target.isPlayer && target.shield && thrown(target.weapon))
          made += made * (shieldMalus(target.skill('Parrying')) / 100);
        return made;
      },
      tooFar(attacker, target, weapon) {
        if (!sa() || !thrown(weapon)) return 0;
        return distance(attacker, target) > best(weapon) ? THROW_TOO_FAR : 0;
      },
      fly(attacker, target, weapon, stays) {
        const graphic = weapon.ranged?.effect ?? weapon.thing?.graphic;
        if (!graphic) return;
        if (attacker.distanceTo(target) > 1) engine.shoot(attacker, target, graphic);
        if (stays) return;
        engine.later(1 / 3, () => {
          if (!attacker.gone && !target.gone && attacker.map === target.map)
            engine.shoot(target, attacker, graphic);
        });
      },
    };
    provide('throwing', throwing);
  },
  {
    about:
      "Throwing, from Stygian Abyss on: the gargoyles' boomerang, cyclone and soul glaive, which use nothing up and come back, reach further with strength, and throw poorly too close, beyond their best or with a shield in hand.",
    since: 'sa',
  },
);
