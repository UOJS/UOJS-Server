import { system, type Being, type Weapon } from '@uojs/server/scripting';
import {
  bareKind,
  between,
  defence,
  trainByWaiting,
  type CombatRules,
  type Struck,
} from './_combat-rules.ts';
import { tireWithMace } from './_maces.ts';
import { isStunned } from './_stun.ts';
import { oldAccuracyBonus, oldDamageBonus } from '../items/_old-magic.ts';
import { SLAYERS, opposes, slays } from '../items/_slayers.ts';

/**
 * The numbers of a fight before Age of Shadows.
 *
 * Skill against skill to hit, even at evens and never certain either way.
 * A blow is the weapon's own range scaled by Tactics, strength and Anatomy;
 * blows that land on players, and all blows dealt by creatures, count half.
 * A shield may turn part of a blow, and the armour where it lands takes off
 * between half and all of its rating, and then the armour as a whole its
 * share for that part of the body. A magic weapon
 * adds its damage level to the blow and its accuracy to the skill, and a
 * slayer hits what it slays three times as hard (twice for silver and the
 * other slayers of a whole group), while a creature of a group opposed
 * to a slayer's hits whoever holds it twice as hard. A weapon of exceptional make hits a
 * fifth harder and one of low quality a fifth softer. A weapon that has lost condition hits
 * the softer for it, down to half with none left. A mace costs whoever it strikes some
 * stamina (_maces.ts). There are no resistances. Hit points come
 * back one every eleven seconds and stamina one every seven; mana by
 * intelligence and Meditation, slowed by metal armour.
 */
export default system(
  'combat-rules',
  ({ engine, settings, provide }) => {
    const mine = settings({
      hitsRegenSeconds: {
        label: 'Seconds for a hit point to come back',
        help: 'The pre-AOS game has eleven.',
        type: 'number',
        default: 11,
        min: 1,
        max: 600,
        unit: 'seconds',
      },
      stamRegenSeconds: {
        label: 'Seconds for a point of stamina to come back',
        help: 'The pre-AOS game has seven.',
        type: 'number',
        default: 7,
        min: 1,
        max: 600,
        unit: 'seconds',
      },
    });
    const exceptional = (): number =>
      Number(engine.settingsOf('system', 'combat')['exceptionalDamagePercent'] ?? 20) / 100;

    /** A weapon's damage scaled by its wielder: Tactics (half again at a grandmaster, half off for the untrained), then strength, Anatomy and for an axe Lumberjacking. */
    function scaled(attacker: Being, weapon: Weapon, dealt: number, train: boolean): number {
      const tactics = attacker.skill('Tactics');
      const anatomy = attacker.skill('Anatomy');
      if (train) {
        attacker.checkSkill('Tactics', tactics / 100);
        attacker.checkSkill('Anatomy', anatomy / 100);
      }
      dealt += dealt * ((tactics - 50) / 100);
      let bonus = attacker.str / 500 + anatomy / 500 + (anatomy >= 100 ? 0.1 : 0);
      if (weapon.axe) {
        const lumberjacking = attacker.skill('Lumberjacking');
        if (train) attacker.checkSkill('Lumberjacking', lumberjacking / 100);
        // As Anatomy: a fifth of the skill in percent, and a tenth more at a grandmaster.
        bonus += Math.min(0.2, lumberjacking / 500) + (lumberjacking >= 100 ? 0.1 : 0);
      }
      // A weapon of exceptional make hits a fifth harder, and one of low quality a fifth softer.
      const quality = weapon.thing?.data['quality'];
      if (quality === 'exceptional') bonus += exceptional();
      else if (quality === 'low') bonus -= 0.2;
      return worn(weapon, Math.floor(dealt + dealt * bonus));
    }

    /** A weapon that has lost some of its condition hits the softer for it: from all of its blow, as made, down to half with none left. */
    function worn(weapon: Weapon, dealt: number): number {
      const [hits, most] = [weapon.thing?.data['hits'], weapon.thing?.data['maxHits']];
      if (typeof hits !== 'number' || typeof most !== 'number' || most <= 0 || hits >= most)
        return dealt;
      return Math.floor((dealt * (50 + Math.floor((50 * Math.max(0, hits)) / most))) / 100);
    }

    const rules: CombatRules = {
      hitChance: (attacker, target, weapon) =>
        (attacker.skill(weapon.skill) + oldAccuracyBonus(weapon.thing) + 50) /
        ((defence(target) + 50) * 2),

      blow(attacker, target, weapon, more = 0) {
        let dealt = scaled(
          attacker,
          weapon,
          between(weapon.damage[0], weapon.damage[1]) + oldDamageBonus(weapon.thing),
          true,
        );
        const slayer = weapon.thing?.data['slayer'];
        if (
          typeof slayer === 'string' &&
          !target.isPlayer &&
          slays(slayer, bareKind(target), (era) => engine.era.atLeast(era))
        )
          dealt = Math.floor(dealt * (SLAYERS.get(slayer)?.superior ? 2 : 3));
        // A slayer's enemies answer it: a creature of a group opposed to the slayer's hits its bearer twice as hard.
        const theirs = target.weapon.thing?.data['slayer'];
        if (
          typeof theirs === 'string' &&
          !attacker.isPlayer &&
          opposes(theirs, bareKind(attacker), (era) => engine.era.atLeast(era))
        )
          dealt *= 2;
        if (more !== 0) dealt = Math.max(0, Math.floor((dealt * (100 + more)) / 100));
        return target.isPlayer || !attacker.isPlayer ? Math.floor(dealt / 2) : dealt;
      },

      /**
       * A shield may turn it: the chance is Parrying less twice what the shield
       * is worth, and a parry takes half the shield's worth off a hand weapon's
       * blow and all of it off an arrow's. Then the blow lands on one part of the
       * body, and the armour there takes between half and all of its rating.
       * Last, the armour as a whole (or a creature's hide) takes between half and
       * all of its share for that part of the body.
       */
      defend(target, dealt, weapon, struck: Struck) {
        const worth = target.shieldRating;
        if (
          worth !== undefined &&
          target.checkSkill(
            'Parrying',
            Math.max(0.01, (target.skill('Parrying') - worth * 2) / 100),
          )
        ) {
          dealt = Math.max(0, dealt - Math.floor(weapon.ranged ? worth : worth / 2));
          engine.glow(target, 0x37b9, 10, 16, 0, true);
          struck.shield = target.shield;
        }
        const parts = engine.hitLocations;
        let roll = Math.random();
        let at = parts.findIndex((chance) => (roll -= chance) < 0);
        if (at < 0) at = parts.length - 1;
        const half = target.armourAt(at) / 2;
        const turned = Math.floor(half + half * Math.random());
        dealt = Math.max(0, dealt - turned);
        if (turned > 0) {
          struck.piece = target.armourPieceAt(at);
          struck.turned = turned;
        }
        const share = Math.floor(target.armourValue * (parts[at] ?? 0));
        if (share > 0) dealt -= between(Math.floor(share / 2), share);
        return Math.max(0, dealt);
      },

      // Before Age of Shadows harm is harm: nothing protects against a kind of it.
      resisted: (_target, amount) => amount,

      /** 15000 / ((stamina + 100) * the weapon's speed) seconds, so the tired swing slowly. A creature swings at its kind's own pace. */
      swingMs(who, weapon) {
        const natural = who.natural;
        if (natural) return natural.swingSeconds * 1000;
        return (15000 / Math.max(1, (who.stam + 100) * weapon.speed)) * 1000;
      },

      hitsMs: () => mine.hitsRegenSeconds * 1000,
      stamMs: () => mine.stamRegenSeconds * 1000,

      /**
       * Seven seconds for a point of mana for someone with no talent for it,
       * falling with intelligence and Meditation to one second, and to three
       * quarters of a second for a master. Waiting for mana trains Meditation.
       * Armour slows it, and a trance doubles the rate.
       */
      manaMs(who, starting) {
        const meditation = who.skill('Meditation');
        if (!starting && !who.meditating) trainByWaiting(who, 'Meditation', who.mana, who.manaMax);
        const points = (who.int + meditation) * 0.5;
        let seconds = 7;
        if (points >= 120) seconds = 0.75;
        else if (points > 100) seconds = 1;
        else if (points > 0) seconds = 7 - (239 * points) / 2400 + (19 * points * points) / 48000;
        return (
          Math.min(
            7,
            Math.max(0.5, (seconds + who.meditationPenalty) * (who.meditating ? 0.5 : 1)),
          ) * 1000
        );
      },

      aimMs: () => 1000,
      // Before Age of Shadows a weapon is its own skill, and a blow is only a blow.
      attackSkill: (_attacker, weapon) => weapon.skill,
      landed: tireWithMace,
      // One stunned, by a wrestler or a two-handed spear, cannot strike back until it passes; nothing else keeps anyone from it.
      canSwing: (who) => !isStunned(who),

      status(who) {
        const weapon = who.weapon;
        return {
          armour: Math.floor(who.armourValue),
          damage: [
            Math.max(1, scaled(who, weapon, weapon.damage[0], false)),
            Math.max(1, scaled(who, weapon, weapon.damage[1], false)),
          ],
        };
      },
    };
    provide('combat-rules', rules);
  },
  {
    about:
      'The numbers of a fight before Age of Shadows: the chance to hit, how hard a blow is, what armour and a shield take off it, how fast blows come, and how fast people mend.',
    until: 'aos',
  },
);
