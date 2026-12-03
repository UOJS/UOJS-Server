import { system, type Being, type Thing, type Weapon } from '@uojs/server/scripting';
import type { Potions } from '../items/potions.ts';

/**
 * Poisoning, in every era, with the pre-AOS blade as it was.
 *
 * The skill asks for a poison potion and then for what to put it on: food or
 * drink, or a weapon. Before Age of Shadows a weapon takes it if it is held
 * in one hand and has an edge or a point (Swordsmanship or Fencing); from
 * Age of Shadows on, only a weapon one of whose special moves is Infectious
 * Strike. Two seconds later the poisoner's skill is tried against the
 * potion's (lesser 0 to 60, plain 30 to 70, greater 60 to 100, deadly 80 to
 * 100): a weapon is coated for eighteen blows less two for each strength of
 * the poison, food is poisoned for whoever eats it, and the poisoner loses
 * twenty karma. The potion is used either way, and the bottle comes back.
 * Failing, one with less than eighty in the skill has one chance in twenty
 * of poisoning themselves.
 *
 * A coated weapon, before Age of Shadows, gives up a dose with each blow
 * that lands, which poisons one time in two. From Age of Shadows on its
 * poison is for Infectious Strike (weapon-abilities.ts) alone.
 *
 * From Samurai Empire on a ninja's shuriken and fukiya darts take poison
 * too: as many charges as a blade, but no more than there are of them
 * (ninja-weapons.ts).
 *
 * A weapon keeps its poison as `poison` (0 lesser to 4 lethal) and
 * `poisonCharges`; food as `poison` and `poisoner`. From Mondain's Legacy on
 * the darkglow and parasitic poisons (game/items/potions.ts), which want 95 to 100
 * Poisoning, are kept with their sort besides (`poisonSort`, _poison-sorts.ts),
 * and poison with it. Offered as "poisoning".
 */

export interface Poisoning {
  /** Puts a poison potion's poison on something, after two seconds, if the poisoner's skill allows. */
  apply(by: Being, potion: Thing, target: Thing): void;
  /** Whether a thing may be poisoned at all, in this era. */
  poisonable(thing: Thing): boolean;
  /** A blow has landed with a weapon: before Age of Shadows a coated one may poison. */
  blowLanded(attacker: Being, target: Being, weapon: Weapon): void;
}

interface Food {
  isFood(thing: Thing): boolean;
}

const BOTTLE = 0x0f0e;

export default system(
  'poisoning',
  ({ engine, use, provide }) => {
    const aos = (): boolean => engine.era.atLeast('aos');

    /** A ninja's shuriken or fukiya darts, from Samurai Empire on (ninja-weapons.ts). */
    const ninjaAmmo = (thing: Thing): boolean =>
      engine.era.atLeast('se') && (thing.kind === 'shuriken' || thing.kind === 'fukiya darts');

    function poisonable(thing: Thing): boolean {
      if (use<Food>('food')?.isFood(thing) || ninjaAmmo(thing)) return true;
      const weapon = thing.arms?.weapon;
      if (!weapon) return false;
      if (aos()) return weapon.aos?.abilities?.includes('InfectiousStrike') === true;
      // Before Age of Shadows: blades and points held in one hand, not an axe.
      return (
        !weapon.twoHanded &&
        !weapon.axe &&
        (weapon.skill === 'Swordsmanship' || weapon.skill === 'Fencing')
      );
    }

    function apply(by: Being, potion: Thing, target: Thing): void {
      const poison = use<Potions>('potions')?.potionOf(potion)?.poison;
      if (!poison || !potion.exists) return by.tellCliloc(502139); // That is not a poison potion.
      if (!poisonable(target)) return by.tellCliloc(aos() ? 1060204 : 502145); // You cannot poison that! You can only poison infectious weapons / bladed or piercing weapons, food or drink.
      by.sound(0x4f);
      potion.consume(1);
      by.give(BOTTLE, 1);
      engine.later(2, () => {
        if (by.gone || !target.exists) return;
        const [least, most] = poison.skill;
        const chance = (by.skill('Poisoning') - least) / Math.max(1, most - least);
        if (by.checkSkill('Poisoning', chance, target)) {
          if (target.arms?.weapon) {
            target.set('poison', poison.level);
            target.set('poisonCharges', 18 - poison.level * 2);
          } else if (ninjaAmmo(target)) {
            // As many charges as a blade's, but no more than there are shuriken or darts.
            const uses = typeof target.data['uses'] === 'number' ? target.data['uses'] : 1;
            target.set('poison', poison.level);
            target.set('poisonCharges', Math.min(18 - poison.level * 2, uses));
          } else {
            target.set('poison', poison.level);
            target.set('poisoner', by.serial);
          }
          // Mondain's Legacy's darkglow or parasitic, kept beside it (_poison-sorts.ts); any other poison clears it.
          target.set('poisonSort', poison.sort);
          by.tellCliloc(1010517); // You apply the poison
          use<{ awardKarma(who: Being, offset: number, tell?: boolean): void }>('fame')?.awardKarma(
            by,
            -20,
            true,
          );
          return;
        }
        if (by.skill('Poisoning') < 80 && Math.floor(Math.random() * 20) === 0) {
          by.tellCliloc(502148); // You make a grave mistake while applying the poison.
          by.poison(poison.level, by);
          return;
        }
        by.tellCliloc(target.arms?.weapon?.skill === 'Swordsmanship' ? 1010516 : 1010518); // You fail to apply a sufficient dose of poison (on the blade)
      });
    }

    function blowLanded(attacker: Being, target: Being, weapon: Weapon): void {
      if (aos()) return;
      const thing = weapon.thing;
      const level = Number(thing?.data['poison']);
      const charges = Number(thing?.data['poisonCharges']);
      if (!thing || !Number.isInteger(level) || !(charges > 0)) return;
      thing.set('poisonCharges', charges > 1 ? charges - 1 : undefined);
      if (charges <= 1) {
        thing.set('poison', undefined);
        thing.set('poisonSort', undefined);
      }
      if (Math.random() >= 0.5) target.poison(level, attacker);
    }

    provide('poisoning', { apply, poisonable, blowLanded } satisfies Poisoning);
  },
  'Poisoning: a poison potion put on a blade or on food; before Age of Shadows a coated blade poisons as it strikes.',
);
