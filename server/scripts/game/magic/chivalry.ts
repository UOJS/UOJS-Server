import { system, type Being, type ResistKind, type Stat } from '@uojs/server/scripting';
import { Sheet, pickNumber, previews, type Step } from '../_ui/index.ts';
import { hideBuffs, type BuffIcons } from '../combat/_buff-icons.ts';

/**
 * Chivalry, from Age of Shadows on.
 * How a paladin's spell is cast (Chivalry, tithing points, words in the
 * client's own) is the casting path's (magic.ts); what each does is here,
 * and the spells (game/spells/chivalry) ask it.
 *
 * A paladin's power is their karma and their Chivalry together: the square
 * root of karma plus twenty thousand plus a hundred times their skill, which
 * each spell divides by its own number. Tithing points are bought at an ankh,
 * a gold coin a point, out of the backpack.
 *
 * - Cleanse by Fire cures poison by a chance against its strength, and burns the paladin for it.
 * - Close Wounds heals someone within two paces.
 * - Consecrate Weapon turns every blow of the weapon in hand to the target's weakest kind of harm, for five to eleven seconds by karma.
 * - Dispel Evil sends back what was summoned, puts the evil to flight, and drains those in a necromancer's form.
 * - Divine Fury restores stamina and makes blows likelier, quicker and harder but defence weaker, for a while. From High Seas (Publishes 71 and 81) it gives back two and a half times its seconds in stamina, not all of it; at 120 Chivalry and 10,000 karma its gifts are 20 Damage Increase and 15 each of Swing Speed and Hit Chance Increase; and from an Elder's 110 Chivalry it takes only 10 from Defense Chance.
 * - Consecrate Weapon from High Seas (Publish 71): a blow is of the target's weakest kind by a chance of the paladin's Chivalry (every blow from 80), and from 90 Chivalry half a point harder for every point above it.
 * - Enemy of One: the first creature struck names the enemy, every one of its kind (or that one person): blows on them land harder, and anyone else's on the paladin twice as hard. From High Seas' Publish 71 (21 July 2011) it is a toggle: cast again while it holds, it ends, for no mana, no tithing and no casting time.
 * - Holy Light: energy on everyone about.
 * - Noble Sacrifice: cures, heals, lifts curses from and may raise everyone about, leaving the paladin with one hit point, one of stamina and one of mana.
 * - Remove Curse: by a chance with karma, lifts every curse (a Blood Oath too, from Mondain's Legacy on).
 * - Sacred Journey: recall by a rune, as a mage would.
 *
 * Offered to the rest of the game as "chivalry".
 */

interface Combat {
  damage(target: Being, amount: number, from?: Being): void;
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<ResistKind, number>>,
    from?: Being,
  ): void;
  setHits(who: Being, hits: number): void;
  canFight(attacker: Being, target: Being | undefined): boolean;
}
interface Fame {
  karmaOf(who: Being): number;
}
interface Afflictions {
  cure(who: Being, by?: Being): boolean;
  free(who: Being): void;
  liftCurses(who: Being): boolean;
}
interface Pets {
  dispelNumbers(creature: Being): { difficulty: number; focus: number };
  dismiss(creature: Being): void;
}
interface Necromancy {
  liftCurses(target: Being): void;
  liftSacrificed(target: Being): number;
  breakOath(target: Being): boolean;
  formOf(who: Being): string | undefined;
}

const KINDS: readonly ResistKind[] = ['physical', 'fire', 'cold', 'poison', 'energy'];
/** From High Seas: Divine Fury's stamina, for each second it lasts (Publish 81's two and a half). */
const DIVINE_FURY_STAMINA = 2.5;
const STATS: readonly Stat[] = ['str', 'dex', 'int'];
const between = (least: number, most: number): number =>
  least + Math.floor(Math.random() * (most - least + 1));
const clamp = (value: number, least: number, most: number): number =>
  Math.max(least, Math.min(most, value));

/** What the shrine's tithing window shows: the gold carried, and the tithe offered of it. */
export interface TitheView {
  gold: number;
  offer: number;
}

/**
 * The shrine's tithing window as the game first drew it: the ankh, the gold
 * kept and the tithe offered, arrows to offer a hundred less or more, none
 * or all, and Tithe. Its buttons are the number picker's steps.
 */
export function titheSheet(view: TitheView): Sheet<Step> {
  return new Sheet<Step>({ width: 280, height: 320, frame: 0 })
    .picture(30, 30, 102)
    .html(
      95,
      100,
      120,
      100,
      'May your wealth bring blessings to those in need, if tithed upon this most sacred site.',
    )
    .text(57, 274, 'Gold:', 0)
    .text(87, 274, String(view.gold - view.offer), 53)
    .text(137, 274, 'Tithe:', 0)
    .text(172, 274, String(view.offer), 53)
    .button(105, 230, 'least', [5220, 5220])
    .button(127, 230, 'less', [5223, 5223])
    .button(147, 230, 'more', [5224, 5224])
    .button(168, 230, 'most', [5220, 5220])
    .text(108, 228, '<<', 0)
    .text(131, 228, '<', 0)
    .text(153, 228, '>', 0)
    .text(172, 228, '>>', 0)
    .button(217, 272, 'done', [4023, 4024]);
}

previews(
  'tithing',
  {
    'nothing offered yet': () => titheSheet({ gold: 2500, offer: 0 }),
    'a tithe offered': () => titheSheet({ gold: 2500, offer: 700 }),
  },
  {
    description:
      "The shrine's tithing, from Age of Shadows: gold from the backpack given for tithing points, a hundred at a time.",
    file: import.meta.url,
  },
);

export default system(
  'chivalry',
  ({ engine, shard, settings, provide, use, onDeath }) => {
    const mine = settings({
      mostTithing: {
        label: 'Most tithing points one may have',
        type: 'number',
        default: 100000,
        min: 0,
        max: 1_000_000,
      },
    });
    const combat = (): Combat | undefined => use<Combat>('combat');
    const karmaOf = (who: Being): number => use<Fame>('fame')?.karmaOf(who) ?? 0;
    const now = (): number => engine.now();

    // ---- tithing --------------------------------------------------------------

    const tithingOf = (who: Being): number => Number(who.saved['tithing'] ?? 0);
    function spendTithing(who: Being, points: number): void {
      who.save('tithing', Math.max(0, tithingOf(who) - points));
      who.refreshStatus();
    }
    /**
     * Tithes gold from the backpack at an ankh, a point a coin, in the
     * shrine's window (`titheSheet`): a hundred less or more at a time, none
     * or all, and Tithe. Gold comes from the backpack.
     */
    async function tithe(who: Being, offered = 0): Promise<void> {
      if (tithingOf(who) >= mine.mostTithing) return who.tellCliloc(1060840); // You have reached the maximum amount of Tithing Points available.
      const most = (): number => Math.max(0, Math.min(who.gold, mine.mostTithing - tithingOf(who)));
      let full = false;
      const offer = await pickNumber(who, {
        value: Math.max(0, Math.min(offered, most())),
        min: 0,
        max: most,
        step: 100,
        draw: (value) => {
          if (tithingOf(who) >= mine.mostTithing) return void (full = true);
          return titheSheet({ gold: who.gold, offer: value });
        },
      });
      if (full) return who.tellCliloc(1060840);
      if (offer === undefined || offer <= 0) return who.tellCliloc(1060193); // You have decided to tithe no gold to the shrine.
      if (!who.pay(offer)) return who.tellCliloc(1060194); // You do not have enough gold to tithe that amount!
      who.save('tithing', tithingOf(who) + offer);
      who.tellCliloc(1060195); // You tithe gold to the shrine as a sign of devotion.
      who.sound(0x243);
      who.sound(0x2e6);
      who.refreshStatus();
    }

    /** A paladin's power: the square root of their karma plus twenty thousand plus a hundred times their Chivalry, divided by so much. */
    const power = (caster: Being, divide: number): number =>
      Math.trunc(
        Math.trunc(
          Math.sqrt(
            Math.max(0, karmaOf(caster) + 20000 + Math.trunc(caster.skill('Chivalry') * 10) * 10),
          ),
        ) / divide,
      );

    // ---- what lasts ---------------------------------------------------------

    /** The weapon each has consecrated, and until when. */
    const consecrated = new Map<number, { weapon: number; until: number }>();
    const furious = new Map<number, number>();
    /** The icons by the status bar, from Mondain's Legacy on (game/combat/buff-icons.ts). */
    const icons = (): BuffIcons | undefined => use<BuffIcons>('buff-icons');
    /** Each Enemy of One: until when, the enemy once one has been struck (a kind of creature, or one person), and how much harder. */
    const enemies = new Map<
      number,
      { until: number; kind?: string; serial?: number; scalar: number }
    >();

    /** What someone fights with, by serial: a creature's own teeth and claws are 0 (a trained pet's Chivalry, game/creatures/pet-training.ts). */
    const heldSerial = (who: Being): number | undefined =>
      who.weapon.thing?.serial ?? (who.isPlayer ? undefined : 0);
    /** Whether someone's weapon in hand is consecrated now. */
    const consecratedNow = (attacker: Being): boolean => {
      const holy = consecrated.get(attacker.serial);
      return !!holy && holy.until > now() && heldSerial(attacker) === holy.weapon;
    };

    /**
     * A consecrated weapon's blow is all of the target's weakest kind of harm:
     * every blow before High Seas; from its Publish 71, a blow by a chance of
     * the paladin's Chivalry in a hundred (every one from 80).
     */
    function blowKinds(
      attacker: Being,
      target: Being,
    ): Partial<Record<ResistKind, number>> | undefined {
      if (!consecratedNow(attacker)) return undefined;
      if (engine.era.atLeast('hs')) {
        const chivalry = attacker.skill('Chivalry');
        if (chivalry < 80 && chivalry / 100 <= Math.random()) return undefined;
      }
      const resists = target.resists;
      let weakest: ResistKind = 'physical';
      for (const kind of KINDS) if (resists[kind] < resists[weakest]) weakest = kind;
      return { [weakest]: 100 };
    }

    /** Whether someone is the enemy an Enemy of One has named. */
    function isEnemy(viewer: Being, target: Being): boolean {
      const eoo = enemies.get(viewer.serial);
      if (!eoo || eoo.until <= now()) return false;
      if (eoo.serial !== undefined) return eoo.serial === target.serial;
      return (
        eoo.kind !== undefined &&
        !target.isPlayer &&
        target.masterSerial !== viewer.serial &&
        target.kind === eoo.kind
      );
    }

    /**
     * How much harder a blow lands, in per cent, by Enemy of One: on the
     * enemy, the paladin's share (and the first blow names the enemy); and
     * twice as hard on a paladin who has an enemy, from anyone else.
     */
    function blowBonus(attacker: Being, target: Being): number {
      let bonus = 0;
      const eoo = enemies.get(attacker.serial);
      if (eoo && eoo.until > now()) {
        if (
          eoo.kind === undefined &&
          eoo.serial === undefined &&
          target.masterSerial !== attacker.serial
        ) {
          // The first one struck names the enemy: a person (or a person's pet) alone, for eight seconds at most; otherwise all of a kind.
          const personal =
            target.isPlayer ||
            (target.masterSerial !== undefined && shard.being(target.masterSerial)?.isPlayer);
          if (personal) {
            eoo.serial = target.serial;
            eoo.until = Math.min(eoo.until, now() + 8);
          } else eoo.kind = target.kind;
          eoo.scalar = Math.trunc(
            (10 + ((Math.trunc(attacker.skill('Chivalry')) - 40) * 9) / 10) / (personal ? 2 : 1),
          );
          // Its icon names the enemy now, and what is done to them and to the paladin.
          icons()?.show(attacker, 'enemy of one', {
            seconds: eoo.until - now(),
            args: [eoo.scalar, personal ? target.name : target.kind, '.', 100],
          });
        }
        if (isEnemy(attacker, target)) {
          bonus += eoo.scalar;
          engine.glow(target, 0x37b9, 10, 5, 0);
        }
      }
      const theirs = enemies.get(target.serial);
      if (
        theirs &&
        theirs.until > now() &&
        (theirs.kind !== undefined || theirs.serial !== undefined) &&
        !isEnemy(target, attacker)
      )
        bonus += 100;
      // From High Seas' Publish 71 a consecrated weapon strikes harder for a paladin of 90 Chivalry: half a point for each above it.
      if (engine.era.atLeast('hs') && consecratedNow(attacker)) {
        const chivalry = attacker.skill('Chivalry');
        if (chivalry >= 90) bonus += Math.trunc((chivalry - 90) / 2);
      }
      return bonus;
    }

    // ---- the spells -----------------------------------------------------------

    /** Cleanse by Fire: a chance against the poison's strength, and fire on the paladin for it. */
    function cleanse(caster: Being, target: Being): void {
      const level = target.poisonLevel;
      if (level === undefined) return caster.tellCliloc(1060176); // That creature is not poisoned!
      target.sound(0x1e0);
      engine.glow(target, 0x373a, 1, 15, 0);
      const chance = (10000 + Math.trunc(caster.skill('Chivalry') * 75) - (level + 1) * 2000) / 100;
      if (chance > Math.floor(Math.random() * 100)) {
        use<Afflictions>('afflictions')?.cure(target, caster);
        if (!target.is(caster)) caster.tellCliloc(1010058); // You have cured the target of all poisons!
        target.tellCliloc(1010059); // You have been cured of all poisons.
      } else target.tellCliloc(1010060); // You have failed to cure your target!
      caster.sound(0x208);
      engine.glow(caster, 0x3709, 1, 30, 0);
      // The fire is the paladin's own: it may leave them at nothing, but never kills them.
      const burn = clamp(50 - power(caster, 4), 13, 55);
      const fire = Math.trunc((burn * (100 - clamp(caster.resists.fire, -70, 70))) / 100);
      combat()?.setHits(caster, Math.max(0, caster.hits - Math.max(1, fire)));
    }

    function closeWounds(caster: Being, target: Being): string | undefined {
      if (caster.distanceTo(target) > 2) return 'You are too far away to perform that action!';
      if (target.data['animated']) return 'You cannot heal that which is not alive.';
      if (target.hits >= target.hitsMax) return 'That being is not damaged!';
      if (target.poisonLevel !== undefined)
        return target.is(caster)
          ? 'You cannot heal yourself in your current state.'
          : 'You cannot heal that target in their current state.';
      const amount = Math.min(
        clamp(power(caster, 6) + between(0, 2), 7, 39),
        target.hitsMax - target.hits,
      );
      const before = target.hits;
      // Arcane Empowerment makes a paladin who is an arcanist too heal the more (spellweaving.ts).
      const healed =
        use<{ healBonus(healer: Being, amount: number): number }>('spellweaving')?.healBonus(
          caster,
          amount,
        ) ?? amount;
      target.heal(Math.min(target.hitsMax - target.hits, healed), caster);
      if (target.hits === before)
        return target.is(caster)
          ? 'You cannot heal yourself in your current state.'
          : 'You cannot heal that target in their current state.';
      target.tellCliloc(1060203, undefined, { args: String(amount) }); // You have had ~1_HEALED_AMOUNT~ hit points of damage healed.
      engine.glow(target, 0x376a, 1, 62, 0x202);
      // From High Seas' Publish 82, aggression against the creatures the healed is fighting (game/law/crime.ts).
      use<{ healed(healer: Being, patient: Being, amount: number): void }>('law')?.healed(
        caster,
        target,
        target.hits - before,
      );
      return undefined;
    }

    function consecrate(caster: Being): string | undefined {
      const weapon = heldSerial(caster);
      if (weapon === undefined) return 'You must be holding a weapon.';
      const karma = karmaOf(caster);
      const seconds =
        karma > 5000
          ? 11
          : karma >= 4999
            ? 10
            : karma >= 3999
              ? 9
              : karma >= 2999
                ? 8
                : karma >= 1999
                  ? 7
                  : karma >= 999
                    ? 6
                    : 5;
      const until = now() + seconds;
      consecrated.set(caster.serial, { weapon, until });
      // From High Seas' Publish 71, its icon counts it down with the chance of a blow striking the weakest resistance and how much harder it strikes.
      const chivalry = caster.skill('Chivalry');
      icons()?.show(caster, 'consecrate weapon', {
        seconds,
        args: [
          chivalry >= 80 ? 100 : Math.trunc(chivalry),
          chivalry >= 90 ? Math.trunc((chivalry - 90) / 2) : 0,
        ],
      });
      caster.sound(0x20c);
      caster.sound(
        caster.weapon.skill === 'Mace Fighting'
          ? 0x232
          : caster.weapon.skill === 'Archery'
            ? 0x145
            : 0x56,
      );
      engine.glow(caster, 0x3779, 1, 30, 0);
      engine.later(seconds, () => {
        if (consecrated.get(caster.serial)?.until !== until) return;
        consecrated.delete(caster.serial);
        if (!caster.gone) caster.sound(0x1f8);
      });
      return undefined;
    }

    /** Dispel Evil: what was summoned may be sent back, the evil may flee, and those in a necromancer's form lose stamina and mana. */
    function dispelEvil(caster: Being, around: readonly Being[]): void {
      caster.sound(0xf5);
      caster.sound(0x299);
      engine.glow(caster, 0x37c4, 1, 25, 0);
      const strength = power(caster, 2);
      const chivalry = caster.skill('Chivalry');
      for (const target of around) {
        if (target.summoned && !target.data['animated']) {
          const { difficulty, focus } = use<Pets>('pets')?.dispelNumbers(target) ?? {
            difficulty: 0,
            focus: 20,
          };
          const chance =
            ((50 + (100 * (chivalry - difficulty)) / (focus * 2)) / 100) * (strength / 100);
          if (chance > Math.random()) {
            engine.soundAt(target, 0x201);
            use<Pets>('pets')?.dismiss(target);
            continue;
          }
        }
        const karma = karmaOf(target);
        if (!target.isPlayer && target.masterSerial === undefined && karma < 0) {
          const fame = target.natural?.fame ?? 0;
          const flee = ((100 - Math.sqrt(Math.trunc(fame / 2))) * chivalry * strength) / 1_000_000;
          if (flee > Math.random()) target.data['fleeUntil'] = now() + 30;
        }
        if (use<Necromancy>('necromancy')?.formOf(target)) {
          const chance = 0.5 * (chivalry / Math.max(target.skill('Necromancy'), 1));
          if (chance > Math.random()) {
            const drain = Math.trunc((5 * strength) / 100);
            target.setStam(Math.max(0, target.stam - drain));
            target.setMana(Math.max(0, target.mana - drain));
          }
        }
      }
    }

    function divineFury(caster: Being): void {
      caster.sound(0x20f);
      caster.sound(caster.female ? 0x338 : 0x44a);
      engine.glow(caster, 0x376a, 1, 31, 0);
      const seconds = clamp(power(caster, 10), 7, 24);
      const hs = engine.era.atLeast('hs');
      // From High Seas no longer all of it: two and a half times the seconds it lasts (Publish 81; four times from Publish 71).
      caster.setStam(
        hs
          ? Math.min(caster.stamMax, caster.stam + Math.trunc(seconds * DIVINE_FURY_STAMINA))
          : caster.stamMax,
      );
      const until = now() + seconds;
      furious.set(caster.serial, until);
      icons()?.show(caster, 'divine fury', { seconds });
      // From High Seas (Publish 71) its gifts grow with Chivalry and karma, and an Elder's defence suffers less.
      const exalted = hs && caster.skill('Chivalry') >= 120 && karmaOf(caster) >= 10000;
      caster.data['laid divine fury'] = {
        damageIncrease: exalted ? 20 : 10,
        swingSpeed: exalted ? 15 : 10,
        hitChance: exalted ? 15 : 10,
        defendChance: hs && caster.skill('Chivalry') >= 110 ? -10 : -20,
      };
      engine.later(seconds, () => {
        if (furious.get(caster.serial) !== until) return;
        furious.delete(caster.serial);
        delete caster.data['laid divine fury'];
        if (!caster.gone) caster.sound(0xf8);
      });
    }

    function enemyOfOne(caster: Being): void {
      caster.sound(0x0f5);
      caster.sound(0x1ed);
      engine.glow(caster, 0x375a, 1, 30, 0);
      const seconds = clamp(power(caster, 1), 67, 228);
      const entry = { until: now() + seconds, scalar: 50 };
      enemies.set(caster.serial, entry);
      // Until the first blow names the enemy, its icon says only how much harder blows will land, either way.
      icons()?.show(caster, 'enemy of one', {
        seconds,
        secondary: 1075902,
        args: [entry.scalar, 100],
      });
      engine.later(seconds, () => {
        if (enemies.get(caster.serial) !== entry) return;
        enemies.delete(caster.serial);
        if (!caster.gone) caster.sound(0x1f8);
      });
    }

    /** Ends a paladin's Enemy of One, cast again while it holds (from High Seas' Publish 71): false if it does not hold, or the era is before. */
    function endEnemyOfOne(caster: Being): boolean {
      const eoo = enemies.get(caster.serial);
      if (!engine.era.atLeast('hs') || !eoo || eoo.until <= now()) return false;
      caster.sound(0x0f5);
      caster.sound(0x1ed);
      engine.glow(caster, 0x375a, 1, 30, 0);
      enemies.delete(caster.serial);
      icons()?.hide(caster, 'enemy of one');
      caster.sound(0x1f8);
      return true;
    }

    function holyLight(caster: Being, around: readonly Being[]): void {
      caster.sound(0x212);
      caster.sound(0x206);
      engine.glow(caster, 0x376a, 1, 29, 0);
      for (const target of around) {
        engine.harmed(caster, target);
        combat()?.harm(
          target,
          clamp(power(caster, 10) + between(0, 2), 8, 24),
          { energy: 100 },
          caster,
        );
      }
    }

    /** Noble Sacrifice: everyone about who is not a creature, a criminal or a murderer is cured, healed, freed of curses, or raised; and the paladin is left with nothing. */
    function nobleSacrifice(caster: Being): void {
      caster.sound(0x244);
      engine.glow(caster, 0x3709, 1, 30, 0);
      const chance = 0.1 + 0.9 * (karmaOf(caster) / 10000);
      let helped = false;
      for (const target of engine.beingsNear(caster, 6)) {
        if (
          target.is(caster) ||
          !target.isPlayer ||
          target.criminal ||
          target.murderer ||
          !caster.lineTo(target) ||
          // Only those the paladin may help: not one of another side in a fight they are not part of.
          engine.forbidden('help', caster, target) !== undefined
        )
          continue;
        if (target.dead) {
          // The veil of death over Khaldun keeps the dead there.
          if (engine.placeAt({ map: target.map, x: target.x, y: target.y })?.name === 'Khaldun')
            caster.tellCliloc(1010395); // The veil of death in this area is too strong and resists thy efforts to restore life.
          else if (chance > Math.random()) {
            engine.glow(target, 0x375a, 1, 15, 0);
            // The ghost is asked, and rises only if they will.
            engine.offerResurrection(
              caster,
              target,
              () => {
                if (!target.gone && target.dead) engine.resurrect(target);
              },
              { message: 'generic' },
            );
            helped = true;
          }
          continue;
        }
        let touched = false;
        if (
          target.poisonLevel !== undefined &&
          use<Afflictions>('afflictions')?.cure(target, caster)
        )
          touched = true;
        if (target.hits < target.hitsMax) {
          target.heal(clamp(power(caster, 10) + between(0, 2), 8, 24), caster);
          touched = true;
        }
        if (
          STATS.some(
            (stat) => target.statMod(stat, 'curse') !== 0 || target.statMod(stat, 'buff') !== 0,
          )
        ) {
          for (const stat of STATS) {
            target.setStatMod(stat, 'curse', 0);
            target.setStatMod(stat, 'buff', 0);
          }
          target.recomputeStats();
          touched = true;
        }
        if (target.paralyzed) {
          use<Afflictions>('afflictions')?.free(target);
          touched = true;
        }
        // An Evil Omen, Strangle and Corpse Skin: each lifted counts toward the sacrifice.
        if ((use<Necromancy>('necromancy')?.liftSacrificed(target) ?? 0) > 0) touched = true;
        if (touched) {
          engine.glow(target, 0x375a, 1, 15, 0);
          helped = true;
        }
      }
      if (!helped) return;
      caster.sound(caster.female ? 0x150 : 0x423);
      combat()?.setHits(caster, 1);
      caster.setStam(1);
      caster.setMana(1);
    }

    /** Remove Curse: by a chance with karma, every curse lifted. */
    function removeCurse(caster: Being, target: Being): void {
      const karma = karmaOf(caster);
      const chance =
        karma < -5000
          ? 0
          : karma < 0
            ? Math.trunc(Math.sqrt(20000 + karma)) - 122
            : karma < 5625
              ? Math.trunc(Math.sqrt(karma)) + 25
              : 100;
      if (chance <= Math.floor(Math.random() * 100)) return caster.sound(0x1df);
      target.sound(0xf6);
      target.sound(0x1f7);
      engine.glow(target, 0x3709, 1, 30, 0);
      const afflictions = use<Afflictions>('afflictions');
      if (target.paralyzed) afflictions?.free(target);
      afflictions?.liftCurses(target);
      use<Necromancy>('necromancy')?.liftCurses(target);
      // From Mondain's Legacy on, a Blood Oath is broken too.
      if (engine.era.atLeast('ml')) use<Necromancy>('necromancy')?.breakOath(target);
      // Mortal Strike, too.
      use<{ heal(who: Being): void }>('weapon-abilities')?.heal(target);
      // From Stygian Abyss on, a mystic's Spell Plague and Sleep (mysticism.ts).
      use<{ liftCurses(who: Being): number }>('mysticism')?.liftCurses(target);
    }

    onDeath((victim) => {
      consecrated.delete(victim.serial);
      enemies.delete(victim.serial);
      if (furious.delete(victim.serial)) delete victim.data['laid divine fury'];
    });

    // Read again, a Consecrate Weapon has been taken down with the scripts, and its icon goes.
    for (const who of shard.players()) hideBuffs(who, 'consecrate weapon');

    provide('chivalry', {
      tithingOf,
      spendTithing,
      tithe,
      power,
      blowKinds,
      blowBonus,
      isEnemy,
      cleanse,
      closeWounds,
      consecrate,
      /** Whether a weapon is consecrated now: what Enchant will not be laid on (mysticism.ts). */
      consecrates: (weapon: { serial: number }) =>
        [...consecrated.values()].some((one) => one.weapon === weapon.serial && one.until > now()),
      dispelEvil,
      divineFury,
      enemyOfOne,
      endEnemyOfOne,
      holyLight,
      nobleSacrifice,
      removeCurse,
    });
  },
  {
    about:
      'Chivalry, from Age of Shadows on: tithing at ankhs, and what each of the ten spells does, by karma and skill.',
    since: 'aos',
  },
);
