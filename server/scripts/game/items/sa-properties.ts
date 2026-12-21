import {
  system,
  type Being,
  type ResistKind,
  type Thing,
  type Weapon,
} from '@uojs/server/scripting';
import type { BuffIcons } from '../combat/_buff-icons.ts';
import { EATER_OF, RESONANCE_OF, SA_CAPS, propertiesOf, propertyOf } from './_properties.ts';
import {
  DRAIN_SHARE,
  EATER_DELAY,
  EATER_PENDING,
  HIT_CURSE,
  LUST,
  REACTIVE_CHANCE,
  SOUL_CHARGE,
  SPLINTER_IMMUNE_SECONDS,
  SPLINTER_SECONDS,
  UNSPLINTERING_MOVES,
  eaten,
  lustBonus,
  reactiveSeconds,
} from './_sa-properties.ts';
import type { Specials } from '../combat/_specials.ts';
import { INJECTED_STRIKE } from '../skills/_masteries.ts';

/**
 * Stygian Abyss's item properties (what each is, its cap and its words are
 * in _properties.ts), from that expansion on. The publish that brought the
 * expansion (September 2009) gave them all:
 *
 * - The eaters: of the harm of their kind someone takes (physical for
 *   Kinetic Eater), their per cent, held at 30 in all, is healed three
 *   seconds later; Damage Eater does so for any kind, held at 18, where it
 *   is the better. Each kind of a harm is its own heal, and no more than
 *   twenty wait at once. Only harm of known kinds is eaten (blows, spells,
 *   fields, breath): not a bleed, a poison's tick or what goes through all
 *   resistances.
 * - Soul Charge (a shield's): by its chance, 30% of a harm taken comes back
 *   as mana; once in forty seconds.
 * - Casting Focus: by its chance, held at 12 in all, harm does not break the
 *   spell being cast ("You regain your focus and continue casting the
 *   spell.", 1113690). Resonance, by kind: by its chance, held at 40, harm
 *   all of that kind does not. (The Inscription bonus to Casting Focus came
 *   later.)
 * - Reactive Paralyze (a shield's, or a two-handed weapon's held without
 *   one): three times in ten that it parries a blow, the attacker is held
 *   fast eight seconds (or a tenth of the bearer's Evaluating Intelligence,
 *   if more) less a tenth of their Resisting Spells, at least one.
 * - A weapon's Hit Mana Drain and Hit Fatigue: by their chance, a blow takes
 *   a fifth of its harm from the target's mana or stamina. (The higher the
 *   property the likelier, never the less it takes: a reading of the game's
 *   that took more the weaker the property was is not followed, and the
 *   game itself put it right to a fifth with High Seas' Publish 69, 16
 *   December 2010. What it took before that is not recorded, so Stygian
 *   Abyss has the fifth too.)
 * - Hit Curse: by its chance, the target is cursed, ten points off each
 *   stat for thirty seconds, and not cursed by it again
 *   while that holds; both are told (1113717, 1113718).
 * - Splintering Weapon: by its chance, a shard lodges in the target (1112486,
 *   1113077): they bleed as from a Bleed Attack, begun again if they bleed
 *   already, and may only walk for four seconds, when it is taken out
 *   (1112487); not again by the same hand on them meanwhile. From Time of
 *   Legends (Publish 96) never from a Disarm; from Endless Journey (Publish
 *   103) nor from an Infectious Strike or Injected Strike, and a player
 *   splintered is immune to another splinter, its bleeding and its slowing,
 *   for fifteen seconds (Publish 103's sixteen of the bleeding, made fifteen
 *   with the slowing by Publish 108).
 * - Blood Drinker: what a Bleed Attack or a splinter of the weapon draws
 *   heals its wielder (1113606; game/combat/weapon-abilities.ts).
 * - Battle Lust: a heavy blow taken (30 or more) fuels the wearer's fury
 *   (1113748), a point every two seconds at most, to fifteen, one lost every
 *   six; their blows are harder by the points for each foe they have
 *   attacked, at most 45% on a player and 90% on a creature (15% a foe at
 *   the full fifteen, as the publish said).
 *
 * What is laid here is not saved: battle lust and the eaters' heals are
 * gone at a restart, as a fight is.
 */

interface Combat {
  setHits(who: Being, hits: number): void;
  recover(who: Being): void;
}
interface Afflictions {
  curse(
    who: Being,
    stats: readonly ('str' | 'dex' | 'int')[],
    offsets: Readonly<Partial<Record<'str' | 'dex' | 'int', number>>>,
    seconds: number,
  ): boolean;
}

/** What sa-properties offers the fight and the spells, under "sa-properties". */
export interface SaProperties {
  /** Someone has taken harm (after it landed): the eaters, Soul Charge and Battle Lust. `kinds` if the harm's kinds are known. */
  harmed(
    target: Being,
    amount: number,
    kinds: Partial<Record<ResistKind, number>> | undefined,
    from: Being | undefined,
  ): void;
  /** Whether a caster just hurt keeps their spell: Casting Focus, or Resonance with the harm's kind. */
  keepsFocus(caster: Being): boolean;
  /** A blow was parried: Reactive Paralyze. */
  parried(defender: Being, attacker: Being): void;
  /** A blow landed with a weapon: Hit Mana Drain, Hit Fatigue, Hit Curse, Splintering Weapon. `scale` is a readied move's share of the chances. */
  landed(attacker: Being, target: Being, weapon: Weapon, dealt: number, scale: number): void;
  /** What Battle Lust adds to `attacker`'s blow at `target`, in per cent. */
  lust(attacker: Being, target: Being): number;
  /** Someone's battle lust points now (for staff). */
  lustOf(who: Being): number;
}

export default system(
  'sa-properties',
  ({ engine, provide, use, onDeath, onLogout, every }) => {
    const sa = (): boolean => engine.era.atLeast('sa');
    const combat = (): Combat | undefined => use<Combat>('combat');
    const icons = (): BuffIcons | undefined => use<BuffIcons>('buff-icons');
    const chanceOf = (chance: number): boolean =>
      chance > 0 && chance > Math.floor(Math.random() * 100);
    const ofThing = (thing: Thing | undefined, key: string): number =>
      thing ? (propertiesOf(thing)[key] ?? 0) : 0;

    /** The kinds of the harm each was last dealt, for Resonance as the spell is looked at. */
    const lastKinds = new Map<number, Partial<Record<ResistKind, number>> | undefined>();
    /** Heals the eaters have waiting, by person. */
    const pending = new Map<number, number>();
    /** Until when (by the game's clock) Soul Charge rests, by person. */
    const soulRests = new Map<number, number>();
    /** Battle lust: its points, and when it may next gain, by person. */
    const lusts = new Map<number, { points: number; gainAt: number; loseAt: number }>();
    /** Who is cursed by a Hit Curse until when, and whose splinters are in whom until when ("attacker target"). */
    const cursed = new Map<number, number>();
    const splinters = new Map<string, number>();
    /** From Endless Journey: until when each player is immune to being splintered again. */
    const splinterImmune = new Map<number, number>();

    function harmed(
      target: Being,
      amount: number,
      kinds: Partial<Record<ResistKind, number>> | undefined,
      from: Being | undefined,
    ): void {
      // Kept for Resonance, which only a player's casting asks after.
      if (target.isPlayer) lastKinds.set(target.serial, kinds);
      if (!sa() || target.dead || amount <= 0) return;
      if (kinds) eat(target, amount, kinds);
      if (from && !from.is(target)) soulCharge(target, amount);
      fuelLust(target, amount);
    }

    /** The eaters: heals three seconds later, one for each kind they take from. */
    function eat(who: Being, amount: number, kinds: Partial<Record<ResistKind, number>>): void {
      const eaters: Partial<Record<ResistKind, number>> = {};
      for (const [kind, key] of Object.entries(EATER_OF))
        eaters[kind as ResistKind] = propertyOf(who, key);
      const heals = eaten(amount, kinds, eaters, propertyOf(who, 'eaterDamage'));
      for (const heal of heals) {
        const waiting = pending.get(who.serial) ?? 0;
        if (waiting >= EATER_PENDING) return;
        pending.set(who.serial, waiting + 1);
        engine.later(EATER_DELAY, () => {
          const left = (pending.get(who.serial) ?? 1) - 1;
          if (left > 0) pending.set(who.serial, left);
          else pending.delete(who.serial);
          if (heal <= 0 || who.dead || who.gone) return;
          combat()?.setHits(who, Math.min(who.hitsMax, who.hits + heal));
          who.tellCliloc(1113617); // Some of the damage you received has been converted to heal you.
          engine.glow(who, 0x375a, 1, 10, 0);
        });
      }
    }

    /** Soul Charge: the shield's chance, once in forty seconds. */
    function soulCharge(who: Being, amount: number): void {
      const charge = ofThing(who.shield, 'soulCharge');
      if (!chanceOf(charge) || (soulRests.get(who.serial) ?? 0) > engine.now()) return;
      soulRests.set(who.serial, engine.now() + SOUL_CHARGE.seconds);
      // From High Seas a lava fish pie raises the share (game/skills/sea-fishing.ts).
      const share =
        use<{ soulChargeShare(who: Being): number }>('sea-fishing')?.soulChargeShare(who) ??
        SOUL_CHARGE.share;
      const mana = Math.min(who.manaMax, Math.trunc((amount * share) / 100));
      who.setMana(Math.min(who.manaMax, who.mana + mana));
      combat()?.recover(who);
      engine.glow(who, 0x375a, 1, 10, 0);
      who.tellCliloc(1113636); // The soul charge effect converts some of the damage you received into mana.
    }

    /** Battle Lust: a heavy blow taken is a point, at most one in two seconds. */
    function fuelLust(who: Being, amount: number): void {
      if (amount < LUST.least || propertyOf(who, 'battleLust') <= 0) return;
      const now = engine.now();
      const lust = lusts.get(who.serial);
      if (!lust) {
        lusts.set(who.serial, {
          points: 1,
          gainAt: now + LUST.gainSeconds,
          loseAt: now + LUST.loseSeconds,
        });
        who.tellCliloc(1113748); // The damage you received fuels your battle fury.
        return;
      }
      if (now < lust.gainAt) return;
      lust.points = Math.min(LUST.most, lust.points + 1);
      lust.gainAt = now + LUST.gainSeconds;
    }
    // A point is lost every six seconds; at none the fury is spent.
    every(1, () => {
      const now = engine.now();
      for (const [serial, lust] of lusts) {
        if (now < lust.loseAt) continue;
        lust.points--;
        lust.loseAt = now + LUST.loseSeconds;
        if (lust.points <= 0) lusts.delete(serial);
      }
    });

    function lust(attacker: Being, target: Being): number {
      const held = lusts.get(attacker.serial);
      if (!sa() || !held) return 0;
      return lustBonus(held.points, attacker.quarrels.aggressed.size, target.isPlayer);
    }

    function keepsFocus(caster: Being): boolean {
      if (!sa() || !caster.isPlayer) return false;
      const focus = Math.min(SA_CAPS.castingFocus, propertyOf(caster, 'castingFocus'));
      if (chanceOf(focus)) {
        caster.tellCliloc(1113690); // You regain your focus and continue casting the spell.
        return true;
      }
      // Resonance: only harm all of one kind.
      const kinds = lastKinds.get(caster.serial);
      const kind = kinds
        ? (Object.entries(kinds).find(([, share]) => share === 100)?.[0] as ResistKind | undefined)
        : undefined;
      const key = kind && RESONANCE_OF[kind];
      return key !== undefined && chanceOf(Math.min(SA_CAPS.resonance, propertyOf(caster, key)));
    }

    function parried(defender: Being, attacker: Being): void {
      if (!sa() || attacker.dead) return;
      const shield = defender.shield;
      const held = defender.weapon.thing;
      const paralysing = shield
        ? ofThing(shield, 'reactiveParalyze') > 0
        : held?.arms?.weapon?.twoHanded === true && ofThing(held, 'reactiveParalyze') > 0;
      if (!paralysing || !chanceOf(REACTIVE_CHANCE)) return;
      attacker.paralyze(
        reactiveSeconds(
          defender.skill('Evaluating Intelligence'),
          attacker.skill('Resisting Spells'),
        ),
      );
      attacker.sound(0x204);
      engine.glow(attacker, 0x376a, 6, 1, 0);
    }

    function landed(
      attacker: Being,
      target: Being,
      weapon: Weapon,
      dealt: number,
      scale: number,
    ): void {
      if (!sa() || !weapon.thing) return;
      const rolls = (key: string): boolean =>
        chanceOf(Math.trunc(ofThing(weapon.thing, key) * scale));
      if (!target.dead && rolls('hitCurse')) hitCurse(attacker, target);
      if (!target.dead && rolls('hitFatigue'))
        target.setStam(Math.max(0, target.stam - Math.trunc((dealt * DRAIN_SHARE) / 100)));
      if (!target.dead && rolls('hitManaDrain')) {
        engine.glow(target, 0x3789, 10, 25, 0x1f8);
        target.setMana(Math.max(0, target.mana - Math.trunc((dealt * DRAIN_SHARE) / 100)));
      }
      // From Time of Legends' Publish 96: "Splintering weapon proc no longer triggers when performing Disarm."
      // From Endless Journey's Publish 103, "on Disarm, Infectious Strike, or Injected Strike".
      const move = use<{ chosen(who: Being): string | undefined }>('weapon-abilities')?.chosen(
        attacker,
      );
      const injecting =
        engine.era.atLeast('ej') &&
        use<{ going(who: Being, spell: number): unknown }>('mastery-abilities')?.going(
          attacker,
          INJECTED_STRIKE,
        ) !== undefined;
      const sparing =
        (engine.era.atLeast('tol') && move === 'Disarm') ||
        (engine.era.atLeast('ej') && move !== undefined && UNSPLINTERING_MOVES.has(move)) ||
        injecting;
      if (!target.dead && !sparing && chanceOf(ofThing(weapon.thing, 'splintering')))
        splinter(attacker, target);
      combat()?.recover(target);
    }

    /** Hit Curse: ten points off each stat for thirty seconds; not again while it holds. */
    function hitCurse(attacker: Being, target: Being): void {
      if ((cursed.get(target.serial) ?? 0) > engine.now()) return;
      // A mystic in Stone Form may shrug a curse off (game/magic/mysticism.ts).
      if (use<{ stoneResists(who: Being): boolean }>('mysticism')?.stoneResists(target)) return;
      const laid = use<Afflictions>('afflictions')?.curse(
        target,
        ['str', 'dex', 'int'],
        { str: HIT_CURSE.points, dex: HIT_CURSE.points, int: HIT_CURSE.points },
        HIT_CURSE.seconds,
      );
      if (!laid) return;
      cursed.set(target.serial, engine.now() + HIT_CURSE.seconds);
      attacker.tellCliloc(1113717); // You have hit your target with a curse effect.
      target.tellCliloc(1113718); // You have been hit with a curse effect.
      engine.glow(target, 0x374a, 10, 15, 0x1ea);
      icons()?.show(target, 'curse', {
        seconds: HIT_CURSE.seconds,
        args: [HIT_CURSE.points, HIT_CURSE.points, HIT_CURSE.points],
      });
      engine.harmed(attacker, target);
    }

    /** A splinter: a bleed begun (again), and walking only for four seconds. */
    function splinter(attacker: Being, target: Being): void {
      const pair = `${attacker.serial} ${target.serial}`;
      if ((splinters.get(pair) ?? 0) > engine.now()) return;
      // From Endless Journey a player splintered is immune for fifteen seconds after, to the bleeding and the slowing alike.
      const pvpImmune = engine.era.atLeast('ej') && target.isPlayer;
      if (pvpImmune && (splinterImmune.get(target.serial) ?? 0) > engine.now()) return;
      const specials = use<Specials>('weapon-abilities');
      if (!specials?.beginBleed?.(attacker, target, true)) return;
      if (pvpImmune) splinterImmune.set(target.serial, engine.now() + SPLINTER_IMMUNE_SECONDS);
      const until = engine.now() + SPLINTER_SECONDS;
      splinters.set(pair, until);
      target.tellCliloc(1112486); // A shard of the brittle weapon has become lodged in you!
      attacker.tellCliloc(1113077); // A shard of your blade breaks off and sticks in your opponent!
      engine.soundAt(target, 0x1df);
      const walked = target.isPlayer && !target.isStaff && target.speed !== 'walk';
      const before = target.speed;
      if (walked) target.setSpeed('walk');
      // From High Seas' Publish 81 the one splintered has the slowed icon for as long, titled for the splinter.
      if (engine.era.atLeast('hs'))
        icons()?.show(target, 'slowed', { seconds: SPLINTER_SECONDS, title: 1154670 });
      engine.later(SPLINTER_SECONDS, () => {
        if (splinters.get(pair) !== until) return;
        splinters.delete(pair);
        if (target.gone) return;
        const pace: string = target.speed;
        if (walked && pace === 'walk') target.setSpeed(before);
        if (!target.dead) target.tellCliloc(1112487); // The shard is successfully removed.
      });
    }

    onDeath((victim) => {
      lusts.delete(victim.serial);
      pending.delete(victim.serial);
      cursed.delete(victim.serial);
      // A creature's body keeps nothing; a player's rest is theirs until they leave.
      if (!victim.isPlayer) soulRests.delete(victim.serial);
    });
    onLogout(({ serial }) => {
      lusts.delete(serial);
      lastKinds.delete(serial);
      pending.delete(serial);
      soulRests.delete(serial);
      cursed.delete(serial);
      splinterImmune.delete(serial);
    });

    const api: SaProperties = {
      harmed,
      keepsFocus,
      parried,
      landed,
      lust,
      lustOf: (who) => lusts.get(who.serial)?.points ?? 0,
    };
    provide('sa-properties', api);
  },
  {
    about:
      "Stygian Abyss's item properties at work: the eaters, Soul Charge, Casting Focus and Resonance, Reactive Paralyze, Hit Mana Drain, Hit Fatigue, Hit Curse, Splintering Weapon and Battle Lust.",
    since: 'sa',
  },
);
