import {
  system,
  type Being,
  type ResistKind,
  type Thing,
  type Weapon,
} from '@uojs/server/scripting';
import {
  bareKind,
  between,
  defence,
  trainByWaiting,
  type CombatRules,
  type Struck,
} from './_combat-rules.ts';
import {
  GARGOYLE_HIT_CHANCE,
  GARGOYLE_HIT_CHANCE_CAP,
  GARGOYLE_MANA_REGEN,
  gargoylePlayer,
} from '../people/_gargoyles.ts';
import type { Honor } from '../social/_honor.ts';
import { tireWithMace } from './_maces.ts';
import type { Moves } from './_moves.ts';
import { gearOf, laidOf, propertiesOf, propertyOf } from '../items/_properties.ts';
import { lowerManaCostOf } from './_armour-revamp.ts';
import { REFINED_CAPS } from '../items/_loot-revamp.ts';
import { leeched } from '../items/_sa-properties.ts';
import { spellDamageAgainst } from '../magic/_spell-focus.ts';
import { opposedBonus, opposes, slayerMultiplier, slays } from '../items/_slayers.ts';
import type { Specials } from './_specials.ts';
import type { BuffIcons } from './_buff-icons.ts';
import type { MasteryArts } from '../skills/_masteries.ts';
import type { SaProperties } from '../items/sa-properties.ts';
import type { Throwing } from './throwing.ts';

/**
 * The numbers of a fight from Age of Shadows on.
 *
 * Armour no longer takes points off a blow: it gives resistances against the
 * five kinds of harm (physical, fire, cold, poison and energy), and every
 * blow, spell and field is reduced by the target's resistance to each kind
 * it is made of. A player's resistances are held between -70 and 70, and
 * Resisting Spells keeps each above a floor. Skill still meets skill to hit,
 * but the gap closes (twenty points of padding where there were fifty) and
 * nothing is ever less than a two per cent chance. A blow is no longer halved:
 * strength, Tactics, Anatomy and an axe-wielder's Lumberjacking each add a
 * share, with a little more at a hundred. A parry turns a blow aside whole.
 * Hit points come back one every ten seconds and stamina one every five,
 * faster with Focus; mana by intelligence and three times Meditation, which
 * any meditation-blocking armour cancels.
 *
 * What is worn counts (see game/items/_properties.ts), each total held at its cap:
 * Hit Chance and Defense Chance Increase (45 each; from Stygian Abyss a
 * gargoyle player's Hit Chance at 50, with five of its own and two points
 * of Mana Regeneration: game/people/_gargoyles.ts), Damage Increase (100, an
 * exceptional weapon's 35 among it), Swing Speed Increase (60), regeneration
 * of hit points, stamina and mana (mana at 18), Reflect Physical Damage
 * (105). A weapon may fight with its wielder's best skill, or with Magery. A
 * blow that lands may leech life, mana or stamina, cast a spell of its own on
 * the target, harm others close by, lower the target's attack or defence, and
 * mend the weapon a little. A mace or a staff costs whoever it strikes some
 * stamina, as it did before (_maces.ts). A slayer weapon (game/items/_slayers.ts) hits the creatures
 * it slays twice as hard (a lesser slayer three times), and a creature hits
 * twice as hard at someone carrying a slayer of a group opposed to its own.
 *
 * From Samurai Empire on:
 *
 * - Blows come at (80000 / ((stamina + 100) * speed)) - 2 ticks of a quarter
 *   second, rounded down, where Swing Speed Increase (held at 60) raises
 *   the weapon's speed first, rounded down; never fewer than five ticks (a
 *   second and a quarter). The formula is in some doubt (the guides of the
 *   time give it, and may be wrong); it is followed as written.
 * - Bushido counts in a parry. With a shield (or for a creature) the chance
 *   is (Parrying - Bushido) / 400, never below nothing (a creature's never
 *   below a tenth), five per cent more at a hundred in either, held down by
 *   low dexterity. With a weapon and no shield it is Parrying times Bushido
 *   over 48000 (one-handed) or 41140 (two-handed), five per cent more at a
 *   hundred in either, held down by low dexterity; where Age of Shadows'
 *   eighth of Parrying is better, that is the chance, and then it is not a
 *   test of skill and trains nothing. Evasion multiplies the chance (the
 *   "moves" system: _moves.ts).
 * - Bushido's and Ninjitsu's moves have their say in the chance to hit and
 *   in a landed blow's hit properties (Focus Attack), and Surprise Attack in
 *   the chance to avoid one.
 * - A player's blow is harder by the Honor virtue's bonus (Embrace Honor,
 *   Perfection; game/social/_honor.ts), and every blow at someone blocking softer by
 *   Block's share; Feint takes its share off hit spells.
 * - An archer may loose a quarter of a second after a step, not half.
 * - Nobody swings while held where they stand (a Nerve Strike), which
 *   Age of Shadows' rules here do not look at.
 *
 * From Mondain's Legacy on:
 *
 * - A weapon whose numbers changed again has its new damage and swing. Its
 *   blows come at floor((seconds * 4 - stamina / 30) * 100 / (100 + Swing
 *   Speed Increase)) ticks of a quarter second, the stamina's thirtieths
 *   whole and Swing Speed Increase held at 60; never fewer than five ticks.
 *   A weapon whose numbers are not known to have changed keeps Samurai
 *   Empire's swing.
 * - An elf resists five per cent more energy than anyone else may.
 * - Mana comes back at 1 / (0.2 + Focus / 200 + meditation + what is worn)
 *   seconds a point. Meditation's share is 0.0075 of Meditation and 0.0025
 *   of intelligence (nothing in meditation-blocking armour), doubled in a
 *   trance. What is worn counts by the square root of its Mana Regeneration
 *   (at most 5.5), weighted by Meditation and Focus, and is no longer held
 *   at eighteen.
 * - A human player's hit points come back as if they had two points of Hit
 *   Point Regeneration more; only a player's is held at eighteen. A player's
 *   Stamina Regeneration is held at 24.
 *
 * From Stygian Abyss on:
 *
 * - Hit Life Leech and Hit Mana Leech no longer leech by chance: every blow
 *   that lands leeches anywhere from nothing to the property's per cent of
 *   30% of its harm as hit points, or of 40% as mana (stamina still by
 *   chance, all of the harm). How much leech a weapon may have at most
 *   goes by its speed (game/items/magic-items.ts).
 * - The weapon's own Hit Mana Drain, Hit Fatigue, Hit Curse and Splintering
 *   Weapon have their say on a blow that lands, and Battle Lust on its
 *   weight (game/items/sa-properties.ts).
 * - A thrown weapon's chance to hit and its blow go by how far it flew and
 *   by a shield in the thrower's hand (throwing.ts).
 *
 * From High Seas on:
 *
 * - Publish 69 (16 December 2010): from a bow (or any weapon that shoots),
 *   Hit Lower Attack lasts seven seconds and Hit Lower Defense five.
 * - Publish 81 (16 April 2013): a gargoyle's Hit Chance Increase is held at
 *   45, not 50; and Hit Lower Defense takes 35% of a player's Defense Chance
 *   Increase (as held at its cap, so what is worn past it is no shield),
 *   still 25 from a creature's; and a Balanced weapon in hand can neither
 *   parry nor evade (moves.ts).
 */

interface Combat {
  damage(target: Being, amount: number, from?: Being): void;
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<ResistKind, number>>,
    from?: Being,
  ): void;
  canFight(attacker: Being, target: Being | undefined): boolean;
  setHits(who: Being, hits: number): void;
  recover(who: Being): void;
}
interface Pets {
  dispelChance(caster: Being, creature: Being): number | undefined;
  dismiss(creature: Being): void;
}

/** The weapon skills Use Best Weapon Skill chooses among. */
const MELEE = ['Swordsmanship', 'Mace Fighting', 'Fencing'] as const;
/** Hit spells: their dice (from, count) as the spells' own, what they are made of, and how they are seen and heard. */
const HIT_SPELLS = [
  {
    key: 'hitMagicArrow',
    from: 11,
    count: 4,
    kinds: { fire: 100 },
    effect: 0x36e4,
    sound: 0x1e5,
    bolt: false,
  },
  {
    key: 'hitHarm',
    from: 18,
    count: 5,
    kinds: { cold: 100 },
    effect: 0x374a,
    sound: 0x0fc,
    bolt: false,
  },
  {
    key: 'hitFireball',
    from: 20,
    count: 5,
    kinds: { fire: 100 },
    effect: 0x36d4,
    sound: 0x15e,
    bolt: false,
  },
  {
    key: 'hitLightning',
    from: 24,
    count: 4,
    kinds: { energy: 100 },
    effect: 0,
    sound: 0x29,
    bolt: true,
  },
  // Endless Journey's Hit Explosion (the Whips of Plundering, game/features/rising-tide/index.ts): the Explosion spell's 41 to 45, of fire,
  // bursting on the target a second later.
  {
    key: 'hitExplosion',
    from: 41,
    count: 5,
    kinds: { fire: 100 },
    effect: 0x36bd,
    sound: 0x307,
    bolt: false,
    burst: true,
  },
] as const;
/** Hit area properties: what each sends, and its sound and hue. */
const AREAS = [
  { key: 'hitPhysicalArea', kind: 'physical', sound: 0x10e, hue: 50 },
  { key: 'hitFireArea', kind: 'fire', sound: 0x11d, hue: 1160 },
  { key: 'hitColdArea', kind: 'cold', sound: 0x0fc, hue: 2100 },
  { key: 'hitPoisonArea', kind: 'poison', sound: 0x205, hue: 1166 },
  { key: 'hitEnergyArea', kind: 'energy', sound: 0x1f1, hue: 120 },
] as const;
/** Hit Lower Attack lasts ten seconds, Hit Lower Defense eight; each is worth 25 off the chance. From High Seas, from a bow, seven and five. */
const LOWERED = { attack: 10, defend: 8, by: 25 } as const;
const LOWERED_RANGED = { attack: 7, defend: 5 } as const;
/** From High Seas: the share of a player's Defense Chance Increase that Hit Lower Defense takes, in per cent. */
const LOWER_DEFENSE_SHARE = 35;
/** From High Seas: a gargoyle's Hit Chance Increase cap. */
const HS_GARGOYLE_HIT_CHANCE_CAP = 45;

const KINDS: readonly ResistKind[] = ['physical', 'fire', 'cold', 'poison', 'energy'];

/** A bonus of AOS's shape: so much of a skill or stat as a share, and a little more at a hundred. */
const bonus = (value: number, share: number, extra: number): number =>
  (value * share + (value >= 100 ? extra : 0)) / 100;

export default system(
  'combat-rules',
  ({ engine, shard, settings, provide, use, onGearChange }) => {
    const mine = settings({
      hitsRegenSeconds: {
        label: 'Seconds for a hit point to come back',
        help: 'Age of Shadows has ten.',
        type: 'number',
        default: 10,
        min: 1,
        max: 600,
        step: 0.5,
        unit: 'seconds',
      },
      stamRegenSeconds: {
        label: 'Seconds for a point of stamina to come back',
        help: 'Age of Shadows has five for someone with no Focus; Focus quickens it.',
        type: 'number',
        default: 5,
        min: 1,
        max: 600,
        step: 0.5,
        unit: 'seconds',
      },
      playerResistCap: {
        label: 'Most a player can resist of any kind of harm',
        type: 'number',
        default: 70,
        min: 0,
        max: 100,
        unit: '%',
      },
      fastestSwingSeconds: {
        label: 'Least time between blows',
        help: 'Age of Shadows has one and a quarter seconds.',
        type: 'number',
        default: 1.25,
        min: 0.25,
        max: 10,
        step: 0.05,
        unit: 'seconds',
      },
    });
    const exceptional = (): number =>
      Number(engine.settingsOf('system', 'combat')['exceptionalDamagePercent'] ?? 35);
    const combat = (): Combat | undefined => use<Combat>('combat');
    const se = (): boolean => engine.era.atLeast('se');
    const ml = (): boolean => engine.era.atLeast('ml');
    /** Bushido's and Ninjitsu's moves, the weapon special moves, and the Honor virtue: what each has to say in a fight. */
    const moves = (): Moves | undefined => use<Moves>('moves');
    const specials = (): Specials | undefined => use<Specials>('weapon-abilities');
    const icons = (): BuffIcons | undefined => use<BuffIcons>('buff-icons');
    const masteryArts = (): MasteryArts | undefined => use<MasteryArts>('mastery-abilities');
    const sa = (): boolean => engine.era.atLeast('sa');
    const hs = (): boolean => engine.era.atLeast('hs');
    /** Stygian Abyss's item properties and Throwing (game/items/sa-properties.ts, throwing.ts). */
    const saProperties = (): SaProperties | undefined => use<SaProperties>('sa-properties');
    const throwing = (): Throwing | undefined => use<Throwing>('throwing');
    const honor = (): Honor | undefined => (se() ? use<Honor>('honor') : undefined);
    /** A chance in per cent, tried: `chance` out of a hundred. */
    const chanceOf = (chance: number): boolean =>
      chance > 0 && chance > Math.floor(Math.random() * 100);
    /** Who has had their attack or defence lowered by a blow, and until when by the game's clock. */
    const lowered = { attack: new Map<number, number>(), defend: new Map<number, number>() };
    const isLowered = (which: 'attack' | 'defend', who: Being): boolean =>
      (lowered[which].get(who.serial) ?? 0) > engine.now();
    /** A property of the weapon in hand itself, not of all that is worn. */
    /** From High Seas' Publish 81: whether someone holds a Balanced weapon, which can neither parry nor evade. */
    const balancedInHand = (who: Being): boolean =>
      hs() && who.weapon.thing !== undefined && ofWeapon(who.weapon, 'balanced') > 0;
    const ofWeapon = (weapon: Weapon, key: string): number =>
      weapon.thing ? (propertiesOf(weapon.thing)[key] ?? 0) : 0;

    /** What a weapon does from Age of Shadows on: its own numbers for the era where they are known (from Mondain's Legacy its damage then, where it changed again), its old ones where not. */
    const numbers = (weapon: Weapon): { damage: readonly [number, number]; speed: number } => {
      const later = weapon.aos;
      if (!later) return weapon;
      return ml() && later.ml ? { damage: later.ml.damage, speed: later.speed } : later;
    };
    /** What a weapon does in someone's hands: a Horrific Beast's claws are five to fifteen. */
    const numbersFor = (
      who: Being,
      weapon: Weapon,
    ): { damage: readonly [number, number]; speed: number } =>
      !weapon.thing &&
      who.isPlayer &&
      use<{ formOf(who: Being): string | undefined }>('necromancy')?.formOf(who) ===
        'horrific beast'
        ? { damage: [5, 15], speed: numbers(weapon).speed }
        : numbers(weapon);

    /** A weapon's damage scaled by its wielder: strength, Tactics, Anatomy, an axe's Lumberjacking, and Damage Increase. */
    function scaled(attacker: Being, weapon: Weapon, dealt: number, train: boolean): number {
      const tactics = attacker.skill('Tactics');
      const anatomy = attacker.skill('Anatomy');
      if (train) {
        attacker.checkSkill('Tactics', tactics / 100);
        attacker.checkSkill('Anatomy', anatomy / 100);
      }
      let total =
        bonus(attacker.str, 0.3, 5) + bonus(anatomy, 0.5, 5) + bonus(tactics, 0.625, 6.25);
      if (weapon.axe) {
        const lumberjacking = attacker.skill('Lumberjacking');
        if (train) attacker.checkSkill('Lumberjacking', lumberjacking / 100);
        total += bonus(lumberjacking, 0.2, 10);
      }
      total += damageIncreaseOf(attacker, weapon) / 100;
      return dealt + Math.floor(dealt * total);
    }

    /** Damage Increase: an exceptional weapon's and what is worn, never more than a hundred per cent. */
    const damageIncreaseOf = (who: Being, weapon: Weapon): number =>
      Math.min(
        100,
        (weapon.thing?.data['quality'] === 'exceptional' ? exceptional() : 0) +
          propertyOf(who, 'damageIncrease'),
      );

    /**
     * What someone resists of a kind of harm. A creature's own is held
     * between -100 and 100. A player's is held at the cap, and kept above a
     * floor by Resisting Spells: from 40 at a hundred, from nothing at forty.
     */
    function resistOf(who: Being, kind: ResistKind): number {
      const raw = who.resists[kind];
      if (!who.isPlayer) return Math.max(-100, Math.min(100, raw));
      const cap = resistCapOf(who, kind);
      const spells = who.skill('Resisting Spells') * 10;
      const floor =
        spells >= 1000
          ? 40 + (spells - 1000) / 50
          : spells >= 400
            ? (spells - 400) / 15
            : -Infinity;
      return Math.min(cap, Math.max(-cap, Math.max(raw, Math.min(cap, floor))));
    }

    /**
     * The caps refined armour sets, from High Seas on (Publish 81,
     * game/crafting/armour-refinement.ts): each refinement of a piece worn moves a
     * resistance's most by its points, held between 65 and 75 (an elf's
     * energy five more), and
     * Defense Chance Increase's the other way, at most 70.
     */
    /** The most a player may resist of a kind of harm. */
    function resistCapOf(who: Being, kind: ResistKind): number {
      // From Mondain's Legacy on an elf may resist five more of energy.
      // From Stygian Abyss on, a mystic's Stone Form raises every one's most (its laid `resistCap`, game/magic/mysticism.ts).
      const elf = kind === 'energy' && who.race === 'elf' && ml() ? 5 : 0;
      return (
        refinedCaps(who).resist(kind, mine.playerResistCap) +
        elf +
        laidOf(who, 'resistCap') +
        // From High Seas a Defense Mastery lets physical resistance pass the cap (weapon-abilities.ts).
        laidOf(who, `${kind}ResistCap`)
      );
    }

    /** The most Defense Chance Increase counts for: from High Seas refined armour moves a player's (game/crafting/armour-refinement.ts), from Time of Legends the white tiger's form raises it by five (game/skills/mastery-abilities.ts). */
    const defendCapOf = (who: Being): number =>
      (who.isPlayer ? refinedCaps(who).defend : 45) + (masteryArts()?.defendCap(who) ?? 0);

    /** The most Hit Chance Increase counts for: forty-five, a gargoyle player's more until High Seas. */
    const hitChanceCapOf = (who: Being): number =>
      gargoylePlayer(who) ? (hs() ? HS_GARGOYLE_HIT_CHANCE_CAP : GARGOYLE_HIT_CHANCE_CAP) : 45;

    function refinedCaps(who: Being): {
      defend: number;
      resist(kind: ResistKind, cap: number): number;
    } {
      const by: Record<string, number> = {};
      if (hs())
        for (const piece of gearOf(who)) {
          const kept = piece.data['refined'];
          if (!kept || typeof kept !== 'object') continue;
          for (const [kind, value] of Object.entries(kept as Record<string, unknown>))
            if (typeof value === 'number') by[kind] = (by[kind] ?? 0) + value;
        }
      const total = Object.values(by).reduce((sum, n) => sum + n, 0);
      return {
        defend: total === 0 ? 45 : Math.min(REFINED_CAPS.defendMost, 45 - total),
        resist: (kind, cap) =>
          by[kind]
            ? Math.max(REFINED_CAPS.resistLeast, Math.min(REFINED_CAPS.resistMost, cap + by[kind]!))
            : cap,
      };
    }

    /**
     * Whether someone can parry at all: a player, someone of human shape, or a
     * pet that has learnt to wrestle as a master; from Time of Legends any
     * creature that has ("All creatures with Grandmaster and above wrestling
     * now have a chance to parry", Publish 97, 27 April 2017).
     */
    const canParry = (who: Being): boolean =>
      who.isPlayer ||
      who.body === 400 ||
      who.body === 401 ||
      ((who.masterSerial !== undefined || engine.era.atLeast('tol')) &&
        who.skill('Wrestling') >= 100);

    /**
     * The skill a blow is struck with: a Use Best Weapon Skill weapon's is the
     * best of the three hand-to-hand skills; a Mage Weapon's is Magery where
     * that is better than its own.
     */
    function attackSkill(attacker: Being, weapon: Weapon): string {
      let skill = weapon.skill;
      if (weapon.thing && !weapon.ranged && ofWeapon(weapon, 'useBestSkill') > 0) {
        for (const other of MELEE) if (attacker.skill(other) > attacker.skill(skill)) skill = other;
      }
      // (A Mage Weapon of -0 lowers nothing, but is one: it is there at 0.)
      const mage = weapon.thing !== undefined && 'mageWeapon' in propertiesOf(weapon.thing);
      if (mage && attacker.skill('Magery') > attacker.skill(skill)) skill = 'Magery';
      // From Time of Legends a Mystic Weapon is struck with Mysticism where that is better (game/skills/mastery-abilities.ts).
      if (weapon.thing) skill = masteryArts()?.attackSkill(attacker, skill) ?? skill;
      return skill;
    }

    /** A hit spell's harm: its dice, raised by Inscription, intelligence and Spell Damage Increase (held between players from Samurai Empire on, as a Magery spell's), less a Feint's share, and by Evaluating Intelligence as if it were eighty. */
    function hitSpellDamage(attacker: Being, target: Being, from: number, count: number): number {
      let damage = between(from, from + count - 1) * 100;
      const inscription = Math.floor(attacker.skill('Inscription') * 10);
      const bonus =
        Math.trunc((inscription + 1000 * Math.trunc(inscription / 1000)) / 200) +
        Math.trunc(attacker.int / 10) +
        spellDamageAgainst(
          engine.era,
          attacker,
          target,
          'Magery',
          propertyOf(attacker, 'spellDamage'),
        );
      damage = Math.trunc((damage * (100 + bonus)) / 100);
      const feinted = specials()?.feint(target, attacker) ?? 0;
      if (feinted > 0) damage -= Math.trunc((damage * feinted) / 100);
      damage = Math.trunc((damage * (30 + (9 * 800) / 100)) / 100);
      return Math.trunc(damage / 100);
    }

    /** What Hit Lower Defense takes off someone's defence chance: 25; from High Seas, of a player, a share of their own, held at its cap. */
    function defendLoweredBy(target: Being): number {
      if (!(hs() && target.isPlayer)) return LOWERED.by;
      const worn = propertyOf(target, 'defendChance');
      return Math.trunc(
        (Math.min(defendCapOf(target), Math.max(0, worn)) * LOWER_DEFENSE_SHARE) / 100,
      );
    }

    /** Lowers someone's attack or defence for a while, unless it is lowered already. */
    function lower(which: 'attack' | 'defend', target: Being, ranged = false): void {
      if (isLowered(which, target)) return;
      const seconds = ranged && hs() ? LOWERED_RANGED[which] : LOWERED[which];
      lowered[which].set(target.serial, engine.now() + seconds);
      target.sound(0x28e);
      engine.glow(target, 0x37be, 1, 4, 0);
      // "Your attack chance has been reduced!" / "Your defense chance has been reduced!"
      target.tellCliloc(which === 'attack' ? 1062319 : 1062318);
      // From High Seas' Publish 71 an icon for it, counting down: how much less, in per cent.
      if (which === 'attack')
        icons()?.show(target, 'hit lower attack', { seconds, args: [LOWERED.by] });
      else icons()?.show(target, 'hit lower defense', { seconds, args: [defendLoweredBy(target)] });
      engine.later(seconds, () => {
        if ((lowered[which].get(target.serial) ?? 0) > engine.now()) return;
        lowered[which].delete(target.serial);
        // "...has returned to normal."
        if (!target.gone) target.tellCliloc(which === 'attack' ? 1062320 : 1062321);
      });
    }

    /** Self Repair: now and then, as it is used, a thing mends two points of its condition; a piece of a whole set worn, its set's too (game/items/item-sets.ts). */
    function selfRepair(thing: Thing): void {
      const chance =
        (propertiesOf(thing)['selfRepair'] ?? 0) +
        (use<{ selfRepair(thing: Thing): number }>('item-sets')?.selfRepair(thing) ?? 0);
      const [hits, most] = [thing.data['hits'], thing.data['maxHits']];
      if (chance <= 0 || typeof hits !== 'number' || typeof most !== 'number' || hits >= most)
        return;
      if (chance > Math.floor(Math.random() * 10)) thing.set('hits', Math.min(most, hits + 2));
    }

    /**
     * A parry from Samurai Empire on, Bushido counting (see above): whether
     * it comes off. Asked only of someone who can parry at all.
     */
    function parriesSE(target: Being): boolean {
      const parrying = target.skill('Parrying');
      const bushido = target.skill('Bushido');
      const master = parrying >= 100 || bushido >= 100 ? 0.05 : 0;
      // Evasion's share: half as much again, while it holds.
      const evasion = moves()?.parryScalar?.(target) ?? 1;
      // From Time of Legends, Heightened Senses adds its share (game/skills/mastery-abilities.ts).
      const heightened = masteryArts()?.parryBonus(target) ?? 0;
      if (target.shield || !target.isPlayer) {
        let chance = (parrying - bushido) / 400;
        if (chance < 0) chance = target.isPlayer ? 0 : 0.1;
        chance = (chance + master) * evasion;
        if (target.isPlayer && target.dex < 80) chance = (chance * (20 + target.dex)) / 100;
        const parried = target.checkSkill('Parrying', chance + heightened);
        if (parried && target.shield) lastParry(target, target.shield, chance + heightened);
        return parried;
      }
      const held = target.weapon;
      if (!held.thing || held.ranged) return false;
      const oneHanded = held.thing.arms?.weapon?.twoHanded === false;
      let chance = (parrying * bushido) / (oneHanded ? 48000 : 41140) + master;
      const aosChance = parrying / 800 + (parrying >= 100 ? 0.05 : 0);
      chance *= evasion;
      if (target.dex < 80) chance = (chance * (20 + target.dex)) / 100;
      const rolled = (chance > aosChance ? chance : aosChance) + heightened;
      const parried =
        chance > aosChance ? target.checkSkill('Parrying', rolled) : rolled > Math.random();
      if (parried) lastParry(target, held.thing, rolled);
      return parried;
    }

    /**
     * From Endless Journey (Publish 104: "When players parry any attack with
     * a shield or weapon it will now display the last parry chance % on the
     * item"): the chance the parry was rolled at, in whole per cent, kept on
     * the shield or weapon that parried while its player keeps it on (1158861).
     */
    const parriedWith = new Map<number, number>();
    function lastParry(who: Being, thing: Thing, chance: number): void {
      if (!engine.era.atLeast('ej') || !who.isPlayer) return;
      const before = parriedWith.get(who.serial);
      if (before !== undefined && before !== thing.serial)
        shard.thing(before)?.set('lastParryChance', undefined);
      parriedWith.set(who.serial, thing.serial);
      thing.set('lastParryChance', Math.max(0, Math.min(100, Math.trunc(chance * 100))));
    }
    onGearChange((who) => {
      const serial = parriedWith.get(who.serial);
      if (serial === undefined || who.worn().some((one) => one.thing.serial === serial)) return;
      parriedWith.delete(who.serial);
      shard.thing(serial)?.set('lastParryChance', undefined);
    });

    /**
     * Hit points from Mondain's Legacy on: a human player has two points of
     * Hit Point Regeneration more, and a player's (the human's two among it)
     * is held at eighteen, a creature's not at all. What comes on top of the
     * cap (a Horrific Beast's twenty) still does.
     */
    function hitsMsML(who: Being): number {
      let points =
        propertyOf(who, 'regenHits') +
        (who.isPlayer && who.race === 'human' ? 2 : 0) +
        (who.data['paragon'] ? 40 : 0);
      points = Math.max(0, points);
      if (who.isPlayer) points = Math.min(18, points);
      points += propertyOf(who, 'regenHitsBonus');
      return (1 / (1 / mine.hitsRegenSeconds + 0.1 * Math.max(0, points))) * 1000;
    }

    /**
     * Mana from Mondain's Legacy on (see above). Mana Regeneration below
     * nothing leaves the usual seven seconds a point.
     */
    function manaMsML(who: Being, meditation: number): number {
      const focus = who.skill('Focus');
      const focusBonus = focus / 200;
      let medBonus = 0;
      if (!who.meditationHindered) {
        medBonus = 0.0075 * meditation + 0.0025 * who.int;
        if (who.meditating) medBonus *= 2;
      }
      // From Stygian Abyss a gargoyle player has two points of its own.
      const regen =
        propertyOf(who, 'regenMana') +
        (who.data['paragon'] ? 40 : 0) +
        (gargoylePlayer(who) ? GARGOYLE_MANA_REGEN : 0);
      if (regen < 0) return 7000;
      const itemBase = ((meditation / 2 + focus / 4) / 90) * 0.65 + 2.35;
      const intensity = Math.min(5.5, Math.sqrt(regen));
      const itemBonus = (itemBase * intensity - (itemBase - 1)) / 10;
      return (1 / (0.2 + focusBonus + medBonus + itemBonus)) * 1000;
    }

    const rules: CombatRules = {
      hitChance(attacker, target, weapon) {
        const ours = Math.max(-19.9, attacker.skill(attackSkill(attacker, weapon))) + 20;
        const theirs = Math.max(-19.9, defence(target)) + 20;
        // Hit Chance and Defense Chance Increase, each held at forty-five, less what a blow has lowered.
        // A special move may make a blow likelier or less likely (Moving Shot, Block): that counts toward the cap too,
        // as do a readied Bushido or Ninjitsu move and a form that lends accuracy, from Samurai Empire on.
        const move = (specials()?.accuracy(attacker) ?? 0) + (moves()?.accuracy(attacker) ?? 0);
        // From Stygian Abyss a gargoyle player has five of its own (Deadly Aim), and its cap is fifty.
        const gargoyle = gargoylePlayer(attacker);
        const hci = Math.min(
          hitChanceCapOf(attacker),
          propertyOf(attacker, 'hitChance') +
            (gargoyle ? GARGOYLE_HIT_CHANCE : 0) +
            move -
            (isLowered('attack', attacker) ? LOWERED.by : 0),
        );
        // Surprise Attack's malus on the target, from Samurai Empire on; the attacker's Force Arrow's, from Mondain's Legacy on.
        // From High Seas a lowered player's defence loses a share of their own, held at its cap.
        const worn = propertyOf(target, 'defendChance');
        const dciCap = defendCapOf(target);
        const loweredBy = isLowered('defend', target) ? defendLoweredBy(target) : 0;
        const dci = Math.min(
          dciCap,
          (hs() && loweredBy > 0 ? Math.min(dciCap, worn) : worn) -
            loweredBy -
            (moves()?.defendMalus?.(target) ?? 0) -
            (specials()?.defendMalus?.(target, attacker) ?? 0),
        );
        const chance = (ours * (100 + hci)) / (theirs * (100 + dci) * 2);
        // From Stygian Abyss on, throwing too close or with a shield in hand, or at a thrower with one.
        return Math.max(0.02, throwing()?.chance(attacker, target, weapon, chance) ?? chance);
      },

      attackSkill,

      landed(attacker, target, weapon, dealt) {
        tireWithMace(attacker, target, weapon);
        const fight = combat();
        if (!fight) return;
        // A readied move may make the hit properties likelier (Focus Attack): each chance is scaled, rounded down.
        const scale = moves()?.propertyBonus?.(attacker) ?? 1;
        const rolls = (chance: number): boolean => chanceOf(Math.trunc(chance * scale));
        // Leeches: life a third of the time's worth, mana two fifths, stamina all of it;
        // from Stygian Abyss on life and mana on every blow, up to the property's share of that.
        if (!attacker.dead) {
          let life = 0;
          let mana = 0;
          if (sa()) {
            life = leeched(
              dealt,
              Math.trunc(propertyOf(attacker, 'hitLeechHits') * scale),
              30,
              Math.random(),
            );
            mana = leeched(
              dealt,
              Math.trunc(propertyOf(attacker, 'hitLeechMana') * scale),
              40,
              Math.random(),
            );
          } else {
            if (rolls(propertyOf(attacker, 'hitLeechHits'))) life = Math.trunc((dealt * 30) / 100);
            if (rolls(propertyOf(attacker, 'hitLeechMana'))) mana = Math.trunc((dealt * 40) / 100);
          }
          // From High Seas a sea boss's tainted life hurts whoever leeches it (Osiredon's, Corgul's: 1116778).
          if (life > 0 && hs() && target.data['taintedLife']) {
            fight.damage(attacker, life, target);
            attacker.tellCliloc(1116778); // The tainted life force energy damages you as your body tries to absorb it.
          } else if (life > 0)
            fight.setHits(attacker, Math.min(attacker.hitsMax, attacker.hits + life));
          if (mana > 0) attacker.setMana(Math.min(attacker.manaMax, attacker.mana + mana));
          if (rolls(propertyOf(attacker, 'hitLeechStam')))
            attacker.setStam(Math.min(attacker.stamMax, attacker.stam + dealt));
          fight.recover(attacker);
        }
        // Harm to others close by: half the blow, of the property's kind.
        for (const area of AREAS) {
          if (!rolls(propertyOf(attacker, area.key))) continue;
          const near = engine
            .beingsNear(attacker, 5)
            .filter(
              (other) =>
                !other.is(attacker) &&
                other.masterSerial !== attacker.serial &&
                fight.canFight(attacker, other),
            );
          for (const other of near) {
            engine.glow(other, 0x3779, 1, 15, 0);
            fight.harm(other, Math.trunc(dealt / 2), { [area.kind]: 100 }, attacker);
          }
          if (near.length > 0) engine.soundAt(attacker, area.sound);
        }
        // Spells of the weapon's own.
        for (const hit of HIT_SPELLS) {
          if (target.dead || !rolls(propertyOf(attacker, hit.key))) continue;
          let amount = hitSpellDamage(attacker, target, hit.from, hit.count);
          // Hit Harm reaches poorly: half at two tiles, a quarter beyond.
          if (hit.key === 'hitHarm' && attacker.distanceTo(target) > 2)
            amount = Math.trunc(amount / 4);
          else if (hit.key === 'hitHarm' && attacker.distanceTo(target) > 1)
            amount = Math.trunc(amount / 2);
          attacker.sound(hit.sound);
          if (hit.bolt) {
            target.lightning();
            fight.harm(target, amount, hit.kinds, attacker);
          } else {
            if ('burst' in hit) engine.glow(target, hit.effect, 20, 10, 0);
            else engine.shoot(attacker, target, hit.effect);
            engine.later(1, () => {
              if (!target.dead && !target.gone) fight.harm(target, amount, hit.kinds, attacker);
            });
          }
        }
        if (!target.dead && target.summoned && rolls(propertyOf(attacker, 'hitDispel'))) {
          const pets = use<Pets>('pets');
          const chance = pets?.dispelChance(attacker, target);
          if (pets && chance !== undefined && chance > Math.random()) {
            engine.soundAt(target, 0x201);
            pets.dismiss(target);
          } else engine.glow(target, 0x3779, 10, 20, 0);
        }
        // From Mondain's Legacy on, a bow's Velocity: by its chance, three more harm for every tile the arrow flew.
        const velocity =
          weapon.ranged && weapon.thing ? (propertiesOf(weapon.thing)['velocity'] ?? 0) : 0;
        if (ml() && velocity > 0 && !target.dead && velocity > Math.floor(Math.random() * 100)) {
          const flown = Math.trunc(Math.hypot(attacker.x - target.x, attacker.y - target.y));
          if (flown > 0) {
            fight.harm(target, flown * 3, { physical: 100 }, attacker);
            attacker.tellCliloc(1072794); // Your arrow hits its mark with velocity!
            target.tellCliloc(1072795); // You have been hit by an arrow with velocity!
          }
        }
        const shot = weapon.ranged !== undefined;
        if (!target.dead && rolls(propertyOf(attacker, 'hitLowerAttack')))
          lower('attack', target, shot);
        if (!target.dead && rolls(propertyOf(attacker, 'hitLowerDefend')))
          lower('defend', target, shot);
        // From Stygian Abyss on, the weapon's Hit Mana Drain, Hit Fatigue, Hit Curse and Splintering Weapon.
        saProperties()?.landed(attacker, target, weapon, dealt, scale);
        // From Time of Legends, Doom's rework's Bone Breaker, Swarm and Sparks (game/items/tol-weapon-properties.ts).
        use<{ landed(attacker: Being, target: Being, weapon: Weapon): void }>(
          'tol-weapon-properties',
        )?.landed(attacker, target, weapon);
        // The weapon may mend a little as it is used, and so may what the target wears as it is struck.
        if (weapon.thing) selfRepair(weapon.thing);
        if (!target.gone)
          for (const piece of gearOf(target)) if (!piece.arms?.weapon) selfRepair(piece);
      },

      blow: (attacker, target, weapon, more = 0) => {
        const [min, max] = numbersFor(attacker, weapon).damage;
        const dealt = scaled(attacker, weapon, between(min, max), true);
        // Slayers: a super slayer doubles the blow on its creatures, a lesser one triples it; and the slayer's enemies answer it.
        const ours = weapon.thing?.data['slayer'] as string | undefined;
        const theirs = target.weapon.thing?.data['slayer'] as string | undefined;
        let bonus = 0;
        if (
          !target.isPlayer &&
          ours &&
          slays(ours, bareKind(target), (era) => engine.era.atLeast(era))
        )
          bonus += (slayerMultiplier(ours, (era) => engine.era.atLeast(era)) - 1) * 100;
        if (
          !attacker.isPlayer &&
          theirs &&
          opposes(theirs, bareKind(attacker), (era) => engine.era.atLeast(era))
        )
          bonus += opposedBonus(theirs);
        // A whole set's own slayer (Time of Legends' Aloron's and Darden's armour) doubles the blow on its creatures (game/items/item-sets.ts).
        if (
          !target.isPlayer &&
          use<{ slayersOf(who: Being): readonly string[] }>('item-sets')
            ?.slayersOf(attacker)
            .some((name) => slays(name, bareKind(target), (era) => engine.era.atLeast(era)))
        )
          bonus += 100;
        // A silver weapon hits a necromancer's forms (but a Horrific Beast's) a quarter harder.
        const form = use<{ formOf(who: Being): string | undefined }>('necromancy')?.formOf(target);
        if (ours === 'silver' && form && form !== 'horrific beast') bonus += 25;
        // Enemy of One: harder on the enemy, and twice as hard on its paladin from anyone else.
        bonus +=
          use<{ blowBonus(attacker: Being, target: Being): number }>('chivalry')?.blowBonus(
            attacker,
            target,
          ) ?? 0;
        // From Mondain's Legacy on, a talisman's slayer worn, or a weapon's of the talismans' kinds, doubles the blow (game/items/talismans.ts).
        const talismans = use<{
          slayerBonus(attacker: Being, target: Being): number;
          killerBonus(attacker: Being, target: Being): number;
        }>('talismans');
        bonus += talismans?.slayerBonus(attacker, target) ?? 0;
        // From Endless Journey, Forsaken Foes' Tincture of Silver: harder on the Soulbound, and the reponds harder on its bearer (game/features/forsaken-foes/index.ts).
        bonus +=
          use<{ slayerBonus(attacker: Being, target: Being, thing: Thing | undefined): number }>(
            'forsaken-foes',
          )?.slayerBonus(attacker, target, weapon.thing) ?? 0;
        if (bonus !== 0) engine.glow(target, 0x37b9, 10, 5, 0);
        // And a talisman's killer makes it harder on its one kind of creature, once.
        bonus += talismans?.killerBonus(attacker, target) ?? 0;
        if (se()) {
          // The Honor virtue's bonus for a player's blow (Embrace Honor, Perfection), and Block's share off a blow at a blocker.
          if (attacker.isPlayer) bonus += honor()?.damageBonus(attacker, target) ?? 0;
          bonus -= specials()?.blocking(target, 'melee') ?? 0;
        }
        // From Stygian Abyss on, Battle Lust; and a thrown weapon beyond its best reach is the weaker.
        bonus += saProperties()?.lust(attacker, target) ?? 0;
        bonus -= throwing()?.tooFar(attacker, target, weapon) ?? 0;
        // From High Seas, Assassin Honed (Publish 74): from behind (the target facing the wielder's way), 146 over the
        // weapon's swing in seconds, in per cent; a bow's half the time.
        const seconds = weapon.aos?.ml?.seconds;
        if (
          hs() &&
          weapon.thing &&
          seconds &&
          propertiesOf(weapon.thing)['assassinHoned'] &&
          target.facing === attacker.facing &&
          (!weapon.ranged || Math.random() < 0.5)
        )
          bonus += Math.trunc(146 / seconds);
        // What a special move, a readied move or a share of the blow adds or takes is one bonus among these; all of them
        // together never make a blow more than four times as hard.
        bonus = Math.min(300, bonus + more);
        let total = bonus === 0 ? dealt : Math.max(0, Math.floor((dealt * (100 + bonus)) / 100));
        // And Bane (Publish 83): on a target below half its hit points, up to three tenths of its most (350 at the most), the more the lower.
        if (
          hs() &&
          weapon.thing &&
          propertiesOf(weapon.thing)['bane'] &&
          target.hits < target.hitsMax / 2
        ) {
          const most = Math.min(350, target.hitsMax * 0.3);
          total += Math.trunc(most - (target.hits / target.hitsMax) * most);
          engine.glow(target, 0x37be, 1, 4, 0);
        }
        return total;
      },

      /**
       * A parry turns the blow aside whole. With a shield the chance is a
       * quarter of Parrying, a little more for a master, and less for the
       * clumsy; with a weapon in hand and no shield, an eighth. Otherwise the
       * blow lands, and one piece of what is worn takes its knocks: armour no
       * longer takes points off a blow, since resistances do that now.
       */
      defend(target, dealt, _weapon, struck: Struck) {
        // From High Seas' Publish 81 a Balanced weapon in hand cannot parry.
        if (balancedInHand(target)) {
          // Nothing turns it aside: the blow lands.
        } else if (canParry(target) && se()) {
          if (parriesSE(target)) {
            engine.glow(target, 0x37b9, 10, 16, 0, true);
            // A shield that turns a blow takes its knocks; a weapon that does is none the worse.
            struck.shield = target.shield;
            struck.parried = true;
            return 0;
          }
        } else if (canParry(target)) {
          const parrying = target.skill('Parrying');
          const master = parrying >= 100 ? 0.05 : 0;
          const held = target.weapon;
          let chance = 0;
          if (target.shield) {
            chance = parrying / 400 + master;
            if (target.dex < 80) chance *= (20 + target.dex) / 100;
          } else if (held.thing && !held.ranged) chance = parrying / 800 + master;
          if (chance > 0 && target.checkSkill('Parrying', chance)) {
            engine.glow(target, 0x37b9, 10, 16, 0, true);
            struck.shield = target.shield;
            struck.parried = true;
            return 0;
          }
        }
        const worn = engine.hitLocations
          .map((_chance, at) => at)
          .filter((at) => target.armourPieceAt(at) !== undefined);
        const at = worn[Math.floor(Math.random() * worn.length)];
        if (at !== undefined) {
          const half = target.armourAt(at) / 2;
          struck.piece = target.armourPieceAt(at);
          struck.turned = Math.floor(half + half * Math.random());
        }
        return dealt;
      },

      /** Each kind's share of the harm, less what the target resists of that kind; never less than one. */
      resisted(target, amount, types = { physical: 100 }, from) {
        let total = 0;
        for (const kind of KINDS) {
          const share = Math.max(0, types[kind] ?? 0);
          if (share > 0) total += (amount * share * (100 - resistOf(target, kind))) / 10000;
        }
        // Reflect Physical Damage: a share of the physical part, as it landed, goes back to whoever dealt it.
        const physical = Math.max(0, types['physical'] ?? 0);
        const reflect =
          from && !from.is(target) && physical > 0
            ? Math.min(105, propertyOf(target, 'reflectPhysical'))
            : 0;
        if (from && reflect > 0) {
          const back = Math.trunc(
            (Math.trunc((amount * physical * (100 - resistOf(target, 'physical'))) / 10000) *
              reflect) /
              100,
          );
          if (back > 0) combat()?.damage(from, back, target);
        }
        return Math.max(1, Math.floor(total));
      },

      /** Half of 40000 / ((stamina + 100) * the weapon's speed), rounded down, in seconds (from Samurai Empire on, its own formula: see above): never faster than a second and a quarter. A creature swings at its kind's own pace. */
      swingMs(who, weapon) {
        const natural = who.natural;
        if (natural) return natural.swingSeconds * 1000;
        const seconds = ml() ? weapon.aos?.ml?.seconds : undefined;
        if (seconds !== undefined) {
          const increase = Math.min(60, propertyOf(who, 'swingSpeed'));
          const ticks = Math.floor(
            (seconds * 4 - Math.trunc(who.stam / 30)) * (100 / (100 + increase)),
          );
          return Math.max(mine.fastestSwingSeconds, ticks * 0.25) * 1000;
        }
        if (se()) {
          const increase = Math.min(60, propertyOf(who, 'swingSpeed'));
          const speed = Math.max(1, Math.floor((numbers(weapon).speed * (increase + 100)) / 100));
          const ticks = Math.floor(80000 / ((who.stam + 100) * speed) - 2);
          return Math.max(mine.fastestSwingSeconds, ticks * 0.25) * 1000;
        }
        let pace = (who.stam + 100) * numbers(weapon).speed;
        // Swing Speed Increase, held at sixty per cent.
        pace += Math.trunc((pace * Math.min(60, propertyOf(who, 'swingSpeed'))) / 100);
        return (
          Math.max(mine.fastestSwingSeconds, Math.floor(40000 / Math.max(1, pace)) * 0.5) * 1000
        );
      },

      /** Hit Point Regeneration adds a tenth of a point a second for each point of it, up to eighteen. */
      // A paragon mends forty points faster, and never gets its wind back.
      // (A Horrific Beast's twenty come on top of the eighteen.)
      hitsMs: (who) =>
        ml()
          ? hitsMsML(who)
          : (1 /
              (1 / mine.hitsRegenSeconds +
                0.1 *
                  Math.max(
                    0,
                    Math.min(18, propertyOf(who, 'regenHits')) +
                      propertyOf(who, 'regenHitsBonus') +
                      (who.data['paragon'] ? 40 : 0),
                  ))) *
            1000,

      /** Focus quickens stamina: a tenth of a point a second more for every point of it; so does Stamina Regeneration. Waiting trains Focus. */
      stamMs(who, starting) {
        if (who.data['paragon']) return 3_600_000;
        if (!starting) trainByWaiting(who, 'Focus', who.stam, who.stamMax);
        // From Mondain's Legacy on a player's Stamina Regeneration is held at 24.
        const worn = propertyOf(who, 'regenStam');
        const regen = Math.max(-1, ml() && who.isPlayer ? Math.min(24, worn) : worn);
        return (
          (1 /
            Math.max(0.01, 1 / mine.stamRegenSeconds + who.skill('Focus') * 0.01 + 0.1 * regen)) *
          1000
        );
      },

      /**
       * Mana by intelligence and three times Meditation (a little more for a
       * master), as long as nothing worn blocks meditation; a trance adds as
       * much again, up to thirteen; Focus adds a twentieth of itself. Waiting
       * trains Meditation, and Focus.
       */
      manaMs(who, starting) {
        const meditation = who.skill('Meditation');
        if (!starting) {
          if (!who.meditating) trainByWaiting(who, 'Meditation', who.mana, who.manaMax);
          trainByWaiting(who, 'Focus', who.mana, who.manaMax);
        }
        if (ml()) return manaMsML(who, meditation);
        const meditated = who.meditationHindered
          ? 0
          : (who.int + meditation * 3) * (meditation < 100 ? 0.025 : 0.0275);
        // Mana Regeneration counts too, held at eighteen.
        const total = Math.max(
          -1,
          who.skill('Focus') * 0.05 +
            meditated +
            (who.meditating ? Math.min(meditated, 13) : 0) +
            Math.min(18, propertyOf(who, 'regenMana')) +
            (who.data['paragon'] ? 40 : 0),
        );
        return (1 / (0.1 * (2 + total))) * 1000;
      },

      aimMs: () => (se() ? 250 : 500),
      // Evasion's check against a spell, from Samurai Empire on: the parry a blow would meet.
      parries: (who) => se() && !balancedInHand(who) && parriesSE(who),
      // Nobody swings while held fast or while casting; nor, from Samurai Empire on, while held where they stand.
      canSwing: (who) => !who.paralyzed && !who.casting && !(se() && who.frozen),

      status(who) {
        const weapon = who.weapon;
        const [min, max] = numbersFor(who, weapon).damage;
        return {
          armour: resistOf(who, 'physical'),
          damage: [
            Math.max(1, scaled(who, weapon, min, false)),
            Math.max(1, scaled(who, weapon, max, false)),
          ],
          resists: [
            resistOf(who, 'fire'),
            resistOf(who, 'cold'),
            resistOf(who, 'poison'),
            resistOf(who, 'energy'),
          ],
          luck: propertyOf(who, 'luck'),
          // The longer status window's figures, each held at the cap it counts to.
          extended: {
            resistCaps: [
              resistCapOf(who, 'physical'),
              resistCapOf(who, 'fire'),
              resistCapOf(who, 'cold'),
              resistCapOf(who, 'poison'),
              resistCapOf(who, 'energy'),
            ],
            defendChance: Math.min(defendCapOf(who), propertyOf(who, 'defendChance')),
            defendCap: defendCapOf(who),
            hitChance: Math.min(
              hitChanceCapOf(who),
              propertyOf(who, 'hitChance') + (gargoylePlayer(who) ? GARGOYLE_HIT_CHANCE : 0),
            ),
            swingSpeed: Math.min(60, propertyOf(who, 'swingSpeed')),
            damageIncrease: damageIncreaseOf(who, weapon),
            lowerReagentCost: Math.min(100, propertyOf(who, 'lowerReagentCost')),
            spellDamage: propertyOf(who, 'spellDamage'),
            castRecovery: Math.min(6, propertyOf(who, 'castRecovery')),
            castSpeed: Math.min(4, propertyOf(who, 'castSpeed')),
            lowerManaCost: lowerManaCostOf(who),
          },
        };
      },
    };
    provide('combat-rules', { ...rules, lower });
  },
  {
    about:
      'The numbers of a fight from Age of Shadows on: resistances against five kinds of harm in place of armour rating, the chance to hit, how hard a blow is, parrying, how fast blows come, how fast people mend, and what magic weapons and armour add.',
    since: 'aos',
  },
);
