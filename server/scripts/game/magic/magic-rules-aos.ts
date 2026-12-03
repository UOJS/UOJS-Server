import { system, type Being, type Thing } from '@uojs/server/scripting';
import type { MagicRules } from './_magic-rules.ts';
import { propertiesOf, propertyOf } from '../items/_properties.ts';
import { spellDamageAgainst } from './_spell-focus.ts';
import { lowerManaCostOf } from '../combat/_armour-revamp.ts';
import { opposedBonus, opposes, slayerMultiplier, slays } from '../items/_slayers.ts';

/**
 * The numbers of Magery from Age of Shadows on.
 *
 * A spell takes a second to cast, and a quarter more for each circle past the
 * first, and any blow breaks it unless Protection is on; another may then be
 * begun at once. Spells no longer face Resisting Spells for their harm (only
 * Poison still does): a spell's damage is its own dice, raised by the
 * caster's Evaluating Intelligence (from thirty per cent at none to a hundred
 * and twenty at a hundred), a tenth of their intelligence and up to ten from
 * Inscription, and then reduced by what the target resists of the kind of
 * harm it is. Blessings and curses are a share of the target's own stats,
 * by Evaluating Intelligence and, for a curse, against Resisting Spells. Mana
 * Drain takes what Evaluating Intelligence wins over Resisting Spells, and
 * gives it back after five seconds.
 *
 * What is worn counts (see game/items/_properties.ts): Faster Casting takes a quarter
 * second off for each point, up to two, and Protection puts two back; Faster
 * Cast Recovery a quarter second off the wait for the next; Lower Mana Cost a
 * share of the mana, up to forty per cent; Lower Reagent Cost a chance of
 * using none; Spell Damage Increase adds to the bonus; and a weapon or shield
 * that channels spells stays in hand.
 *
 * From Samurai Empire on: Spell Damage Increase counts for
 * no more than fifteen per cent from one player against another (thirty, from
 * High Seas' Publish 71, for one who keeps to the spell's school:
 * _spell-focus.ts); and slayers
 * have their say on a spell's harm: a spellbook in hand that slays the
 * target makes it three times as great (twice, a super slayer), a silver one
 * a quarter more on a necromancer in any form but a Horrific Beast; failing
 * that, the target's own spellbook or weapon makes a creature's spell twice
 * as great if its slayer's group stands opposed to the creature.
 */
/** The spellbooks of every school, by graphic: a mage's, a necromancer's, a paladin's, the books of Bushido and Ninjitsu, and an arcanist's. */
const BOOKS: ReadonlySet<number> = new Set([0x0efa, 0x2253, 0x2252, 0x238c, 0x23a0, 0x2d50]);

export default system(
  'magic-rules',
  ({ engine, provide, use }) => {
    /** A skill as it is counted for these sums: in tenths of a point, whole. */
    const fixed = (who: Being, skill: string): number => Math.floor(who.skill(skill) * 10);
    /** Scales a whole number by a whole percentage, as AOS's sums do. */
    const scale = (input: number, percent: number): number => Math.trunc((input * percent) / 100);
    /** Resisting Spells as a spell meets it: less what an Evil Omen takes off it (game/magic/necromancy.ts). */
    const resistSkill = (who: Being): number =>
      who.skill('Resisting Spells') -
      (use<{ resistMalus(who: Being): number }>('necromancy')?.resistMalus(who) ?? 0);
    /** Who has had mana drained and not yet had it back: a second drain on them finds none. */
    const drained = new Set<number>();
    const foes = () =>
      use<{
        slays(thing: Thing | undefined, target: Being): boolean;
        answered(thing: Thing | undefined, attacker: Being): boolean;
      }>('forsaken-foes');

    /** What slayers make of a spell's harm, from Samurai Empire on: the caster's spellbook in hand against the target, else the target's spellbook or weapon against the caster. */
    function slayerScalar(caster: Being, target: Being): number {
      const book = caster.inHands.find((thing) => BOOKS.has(thing.graphic));
      const bare = target.kind.replace(/ /g, '');
      if (book) {
        let scalar = 1;
        const names = [book.data['slayer'], book.data['slayer2']].filter(
          (name): name is string => typeof name === 'string',
        );
        const hit = names.find(
          (name) => !target.isPlayer && slays(name, bare, (era) => engine.era.atLeast(era)),
        );
        if (hit) {
          engine.glow(target, 0x37b9, 10, 5, 0);
          scalar = slayerMultiplier(hit, (era) => engine.era.atLeast(era));
        }
        const form = use<{ formOf(who: Being): string | undefined }>('necromancy')?.formOf(target);
        if (names.includes('silver') && form && form !== 'horrific beast') scalar += 0.25;
        // From Endless Journey, Forsaken Foes' Tincture of Silver on the book: three times as hard on the Soulbound.
        if (foes()?.slays(book, target)) {
          engine.glow(target, 0x37b9, 10, 5, 0);
          scalar += 2;
        }
        if (scalar !== 1) return scalar;
      }
      if (caster.isPlayer) return 1;
      const defence =
        target.inHands.find((thing) => BOOKS.has(thing.graphic)) ?? target.weapon.thing;
      const theirs = [defence?.data['slayer'], defence?.data['slayer2']];
      // The reponds answer a book or weapon treated with Forsaken Foes' Tincture of Silver as a silver slayer's.
      if (foes()?.answered(defence, caster)) return 2;
      // A slayer's enemies answer it twice as hard (the Eodon Tribe's half as hard again).
      const answered = theirs.find(
        (name): name is string =>
          typeof name === 'string' &&
          opposes(name, caster.kind.replace(/ /g, ''), (era) => engine.era.atLeast(era)),
      );
      return answered ? 1 + opposedBonus(answered) / 100 : 1;
    }

    const rules: MagicRules = {
      // Four quarters of a second for the first circle, one more for each circle past it, one fewer for each step of Faster Casting (at most two); Protection slows it by two steps, and an Urali Trance Tonic as Protection does (Time of Legends).
      castSeconds(caster, circle) {
        const faster =
          Math.min(2, propertyOf(caster, 'castSpeed')) -
          (caster.resistMod('protection') || propertyOf(caster, 'protectedCasting') > 0 ? 2 : 0);
        return Math.max(0.25, (4 + (circle - 1) - faster) * 0.25) - 0.1;
      },
      recoverySeconds: (caster, setting) =>
        Math.max(0, setting - 0.25 * propertyOf(caster, 'castRecovery')),
      // Mind Rot's share on top, Lower Mana Cost's (at most forty per cent, and from High Seas the armour's beyond it) off.
      manaCost: (caster, mana, scalar = 1) =>
        scalar === 1
          ? mana - Math.trunc((mana * lowerManaCostOf(caster)) / 100)
          : Math.max(0, Math.trunc(mana * (scalar - lowerManaCostOf(caster) / 100))),
      reagentsSpared: (caster) =>
        propertyOf(caster, 'lowerReagentCost') > Math.floor(Math.random() * 100),
      staysInHand: (thing) => (propertiesOf(thing)['spellChanneling'] ?? 0) > 0,
      // Any circle is broken by a blow, unless Protection is on.
      disturbed: (who) => who.resistMod('protection') === undefined,
      afterDisturbSeconds: () => 0,
      delaySeconds: () => 1,
      heldFizzles: () => true,
      newCastCancelsAim: () => true,

      strike(caster, target, base, options) {
        const kinds = options.kinds ?? { physical: 100 };
        if (options.scaled === false) return { amount: Math.floor(base), kinds };
        const se = engine.era.atLeast('se');
        let damage = Math.floor(base * 100);
        const inscription = fixed(caster, 'Inscription');
        const sdi = spellDamageAgainst(
          engine.era,
          caster,
          target,
          options.school ?? 'Magery',
          propertyOf(caster, 'spellDamage'),
        );
        const bonus =
          (inscription >= 1000 ? 10 : Math.trunc(inscription / 200)) +
          Math.trunc(caster.int / 10) +
          sdi;
        // Raised by Evaluating Intelligence, or by the skill the spell's school says (a mystic's Focus or Imbuing).
        damage = scale(
          damage,
          30 + Math.trunc((9 * fixed(caster, options.skill ?? 'Evaluating Intelligence')) / 100),
        );
        damage = scale(damage, 100 + bonus);
        if (se) damage = scale(damage, Math.trunc(slayerScalar(caster, target) * 100));
        return { amount: Math.trunc(damage / 100), kinds };
      },

      statChange(curse, caster, target, stat) {
        const evaluation = Math.trunc(fixed(caster, 'Evaluating Intelligence') / 100);
        if (curse) target.checkSkill('Resisting Spells', target.skill('Resisting Spells') / 120);
        const percent = Math.max(
          0,
          (curse ? 8 + evaluation - Math.floor(resistSkill(target) * 10) / 100 : 1 + evaluation) *
            0.01,
        );
        return {
          offset: Math.ceil(target.rawStats[stat] * percent),
          seconds: Math.trunc((6 * fixed(caster, 'Evaluating Intelligence')) / 50) + 1,
          percent: Math.trunc(percent * 100 + 1e-9),
        };
      },

      /**
       * Magery and Poisoning, halved together: deadly for a master of both,
       * and only from two paces or nearer; farther, the weakest. From High
       * Seas' Publish 71 (21 July 2011) the poison weakens with the range
       * instead: farther than two paces, a level less for every two paces
       * between them (by the straight line), out to eight; and a grandmaster of both Magery and
       * Poisoning has a tenth of a chance of lethal poison from two paces or
       * nearer.
       */
      poisonLevel(caster, target) {
        const total = Math.trunc((fixed(caster, 'Magery') + fixed(caster, 'Poisoning')) / 2);
        const level = total >= 1000 ? 3 : total > 850 ? 2 : total > 650 ? 1 : 0;
        const near = caster.distanceTo(target) <= 2;
        if (!engine.era.atLeast('hs')) return near ? level : 0;
        if (caster.map !== target.map) return 0;
        const range = Math.trunc(Math.hypot(caster.x - target.x, caster.y - target.y));
        if (near) {
          const master = fixed(caster, 'Magery') >= 1000 && fixed(caster, 'Poisoning') >= 1000;
          return master && Math.random() < 0.1 ? 4 : level;
        }
        if (caster.distanceTo(target) > 8) return 0;
        return Math.max(0, level - Math.trunc(range / 2));
      },

      drain(caster, target, toCaster) {
        const won = Math.trunc(caster.skill('Evaluating Intelligence') - resistSkill(target));
        if (toCaster) {
          // Mana Vampire: what Evaluating Intelligence wins, half of it from a creature, and no more than the caster can hold.
          let taken = target.isPlayer ? won : Math.trunc(won / 2);
          taken = Math.max(0, Math.min(taken, target.mana, caster.manaMax - caster.mana));
          if (taken <= 0) return;
          target.setMana(target.mana - taken);
          caster.setMana(caster.mana + taken);
          return;
        }
        // Mana Drain: forty and what Evaluating Intelligence wins; none from someone already drained. It comes back after five seconds.
        if (drained.has(target.serial)) return;
        const taken = Math.max(0, Math.min(40 + won, target.mana));
        if (taken <= 0) return;
        target.setMana(target.mana - taken);
        drained.add(target.serial);
        engine.later(5, () => {
          drained.delete(target.serial);
          if (target.gone || target.dead) return;
          target.setMana(Math.min(target.manaMax, target.mana + taken));
        });
      },

      // Cure fights each level of poison harder than before; Arch Cure is as it was.
      cureFactor: (level, arch) => (arch ? 1750 : level < 4 ? 3300 : 3100),
      // Night Sight shows as well as the one it is cast on knows Magery.
      nightSightLevel: (_caster, target) => Math.floor((26 * target.skill('Magery')) / 100),
    };
    provide('magic-rules', rules);
  },
  {
    about:
      "The numbers of Magery from Age of Shadows on: how long a spell takes, what breaks it, how its harm is reckoned (Evaluating Intelligence, intelligence and Inscription, against the target's resistances), and how strong its blessings, curses, poison and drains are.",
    since: 'aos',
  },
);
