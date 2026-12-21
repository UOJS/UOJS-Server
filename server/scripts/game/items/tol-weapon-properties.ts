import { system, type Being, type ResistKind, type Weapon } from '@uojs/server/scripting';
import { lowerManaCostOf } from '../combat/_armour-revamp.ts';
import { propertiesOf } from './_properties.ts';
import type { BuffIcons } from '../combat/_buff-icons.ts';

/**
 * Time of Legends' new weapon properties, of Doom's rework (Publish 96, 9
 * February 2017; Glenda, the Bow and Glaive of the Infinite Swarm and The
 * Deceiver have them, game/features/doom/_rework.ts). None of them is set off
 * by a blow that is a special move ("does not trigger on special moves").
 *
 * - **Bone Breaker**: "While the wielder has 30 or more mana, victims take
 *   additional physical damage", which "consumes 30 mana and is influenced by
 *   LMC" (the wielder's Lower Mana Cost takes its share off the thirty): 50
 *   more, its resistance had its say (1157317). And "20% chance to inflict a
 *   stamina drain over time on targets for 4 seconds, which prevents
 *   consumption of refreshment potions": a tenth of their most stamina a
 *   second (never below one), 1157363; then "Victims receive a 60 second
 *   immunity from Bone Breaker" (1157316 to one who tries meanwhile).
 * - **Swarm**: "a chance to activate a swarm of insects on their targets,
 *   causing physical damage over time ... until target takes fire damage or
 *   equips a torch": 10 physical harm at once and every five seconds, for
 *   fifteen at most (1114447 over them, 1071905 and 1157362 to them; 1071925
 *   as a torch scatters it). Struck again, the swarm begins again.
 * - **Sparks**: "devastating energy sparks on their targets, causing energy
 *   damage over time. Any post-resist damage done to a target is given back
 *   to the attacker as mana. The effect is doubled on monsters": 20 to 40
 *   energy harm a second for five seconds, twice that on a creature; and
 *   "a 30 second per-target immunity timer to the victim when used in PvP
 *   Combat" (1157324 to one who tries meanwhile).
 *
 * Each has its buff icon on the one struck while it lasts, and Bone
 * Breaker's immunity its own, counting down through the drain and the
 * minute after.
 *
 * The numbers the notes do not give (the 50, the 10 every five seconds for
 * fifteen, the 20 to 40 for five) are those the emulators have. Their error
 * of taking the Lower Mana Cost's share as the cost, so that a wielder with
 * none paid nothing, is not followed, nor their Swarm's being direct harm.
 *
 * Offered as "tol-weapon-properties"; asked by the fighting rules
 * (game/combat/combat-rules-aos.ts) as a blow lands, by the fighting (game/combat/combat.ts) as harm
 * of a kind is taken, and by the potions (potions.ts).
 */

interface Combat {
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<ResistKind, number>>,
    from?: Being,
  ): void;
}

export interface TolWeaponProperties {
  /** A blow landed with a weapon: Bone Breaker, Swarm, Sparks. */
  landed(attacker: Being, target: Being, weapon: Weapon): void;
  /** Bone Breaker by a creature's own blow, as Endless Journey's Krampus breaks the bones of whom he pulled to him (game/features/krampus/index.ts). */
  breakBones(attacker: Being, target: Being): void;
  /** Harm of these kinds was taken: fire ends a swarm. */
  harmed(target: Being, kinds: Partial<Record<ResistKind, number>> | undefined): void;
  /** Whether someone's stamina is draining from Bone Breaker now, when no refresh potion may be drunk. */
  boneBroken(who: Being): boolean;
  /** What is on someone now, for staff. */
  on(who: Being): { boneBreaker: boolean; swarm: boolean; sparks: number };
}

export const BONE_BREAKER = {
  mana: 30,
  harm: 50,
  chance: 20,
  seconds: 4,
  share: 10,
  immunity: 60,
} as const;
export const SWARM = { harm: 10, every: 5, seconds: 15 } as const;
export const SPARKS = {
  harm: [20, 40] as const,
  seconds: 5,
  monsters: 2,
  pvpImmunity: 30,
} as const;
/** A torch in hand scatters a swarm. */
const TORCHES = new Set([0x0f6b, 0x0a12]);

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);

export default system(
  'tol-weapon-properties',
  ({ engine, shard, provide, use, every, onDeath, onLogin, onLogout }) => {
    const tol = (): boolean => engine.era.atLeast('tol');
    const combat = (): Combat | undefined => use<Combat>('combat');
    const icons = (): BuffIcons | undefined => use<BuffIcons>('buff-icons');
    const ofWeapon = (weapon: Weapon, key: string): number =>
      weapon.thing ? (propertiesOf(weapon.thing)[key] ?? 0) : 0;
    /** Whether the blow is a special move: a weapon's, a Bushido or Ninjitsu move readied, or a mastery's. */
    const special = (who: Being): boolean =>
      use<{ chosen(who: Being): string | undefined }>('weapon-abilities')?.chosen(who) !==
        undefined || use<{ current(who: Being): unknown }>('moves')?.current(who) !== undefined;

    /** Bone Breaker's drain, by target: until when; its immunity, by target, until when. */
    const draining = new Map<number, { until: number; by: number }>();
    const boneSpared = new Map<number, number>();
    /** A swarm on a target: who set it, when it next stings, until when. */
    const swarms = new Map<number, { by: number; next: number; until: number }>();
    /** Sparks: by "attacker target", until when; a player's immunity, by target, until when. */
    const sparks = new Map<string, { by: number; target: number; until: number }>();
    const sparksSpared = new Map<number, number>();

    function boneBreaker(attacker: Being, target: Being): void {
      const now = engine.now();
      if (attacker.mana >= BONE_BREAKER.mana) {
        const cost = Math.trunc(BONE_BREAKER.mana * (1 - lowerManaCostOf(attacker) / 100));
        attacker.setMana(Math.max(0, attacker.mana - cost));
        combat()?.harm(target, BONE_BREAKER.harm, { physical: 100 }, attacker);
        target.tellCliloc(1157317); // The attack shatters your bones!
      }
      if (target.dead) return;
      if ((boneSpared.get(target.serial) ?? 0) > now) return attacker.tellCliloc(1157316); // Your target is currently immune to bone breaking!
      if (random(100) >= BONE_BREAKER.chance || draining.has(target.serial)) return;
      draining.set(target.serial, { until: now + BONE_BREAKER.seconds, by: attacker.serial });
      // Its icons: the drain while it lasts, and the immunity counting down through it and the minute after.
      icons()?.show(target, 'bone breaker');
      icons()?.show(target, 'bone breaker immune', {
        seconds: BONE_BREAKER.seconds + BONE_BREAKER.immunity,
      });
      target.tellCliloc(1157363); // Your bones are broken! Stamina drain over time!
      target.sound(0x204);
      engine.glow(target, 0x376a, 9, 32, 0);
      engine.glow(target, 0x3779, 10, 20, 1365);
    }

    function swarm(attacker: Being, target: Being): void {
      const now = engine.now();
      swarms.set(target.serial, {
        by: attacker.serial,
        next: now + SWARM.every,
        until: now + SWARM.seconds,
      });
      icons()?.show(target, 'swarm');
      for (const near of engine.beingsNear(target, 12))
        if (near.isPlayer && !near.is(target))
          near.tellCliloc(1114447, target, { args: target.name, hue: 0x5c }); // * ~1_NAME~ is stung by a swarm of insects *
      target.tellCliloc(1071905, target, { hue: 0x5c }); // * The swarm of insects bites and stings your flesh! *
      sting(target, attacker);
    }
    function sting(target: Being, by: Being | undefined): void {
      combat()?.harm(target, SWARM.harm, { physical: 100 }, by);
      target.tellCliloc(1157362); // Biting insects are attacking you!
      target.sound(0x00e);
      target.sound(0x1bc);
    }
    const holdsTorch = (who: Being): boolean =>
      who.worn().some(({ thing }) => TORCHES.has(thing.graphic));

    function spark(attacker: Being, target: Being): void {
      const now = engine.now();
      if ((sparksSpared.get(target.serial) ?? 0) > now) return attacker.tellCliloc(1157324); // Your target is currently immune to sparks!
      const pair = `${attacker.serial} ${target.serial}`;
      if (sparks.has(pair)) return;
      sparks.set(pair, { by: attacker.serial, target: target.serial, until: now + SPARKS.seconds });
      icons()?.show(target, 'sparks');
      attacker.sound(0x20a);
      engine.glow(target, 0x3818, 1, 11, 0);
    }

    function landed(attacker: Being, target: Being, weapon: Weapon): void {
      if (!tol() || !weapon.thing || target.dead || special(attacker)) return;
      if (ofWeapon(weapon, 'boneBreaker') > 0) boneBreaker(attacker, target);
      const swarmChance = ofWeapon(weapon, 'hitSwarm');
      if (!target.dead && swarmChance > random(100)) swarm(attacker, target);
      const sparkChance = ofWeapon(weapon, 'hitSparks');
      if (!target.dead && sparkChance > random(100)) spark(attacker, target);
    }

    function harmed(target: Being, kinds: Partial<Record<ResistKind, number>> | undefined): void {
      if ((kinds?.fire ?? 0) > 0 && swarms.delete(target.serial)) icons()?.hide(target, 'swarm');
    }

    /** Sparks on someone gone out: their icon goes once no one's sparks are left on them. */
    function sparksOut(serial: number): void {
      if ([...sparks.values()].some((on) => on.target === serial)) return;
      const who = shard.being(serial);
      if (who) icons()?.hide(who, 'sparks');
    }

    every(1, () => {
      const now = engine.now();
      for (const [serial, drain] of draining) {
        const who = shard.being(serial);
        if (!who || who.dead || now >= drain.until) {
          draining.delete(serial);
          if (who) icons()?.hide(who, 'bone breaker');
          if (who && !who.dead) boneSpared.set(serial, now + BONE_BREAKER.immunity);
          continue;
        }
        const less = Math.trunc((who.stamMax * BONE_BREAKER.share) / 100);
        who.setStam(who.stam - less >= 3 ? who.stam - less : Math.max(1, who.stam - 1));
      }
      for (const [serial, held] of swarms) {
        const who = shard.being(serial);
        if (!who || who.dead || now >= held.until) {
          swarms.delete(serial);
          if (who) icons()?.hide(who, 'swarm');
          continue;
        }
        if (holdsTorch(who)) {
          who.tellCliloc(1071925, who, { hue: 0x61 }); // * The open flame begins to scatter the swarm of insects! *
          swarms.delete(serial);
          icons()?.hide(who, 'swarm');
          continue;
        }
        if (now < held.next) continue;
        held.next = now + SWARM.every;
        sting(who, shard.being(held.by));
      }
      for (const [pair, on] of sparks) {
        const target = shard.being(on.target);
        const by = shard.being(on.by);
        if (!target || target.dead || now > on.until) {
          sparks.delete(pair);
          sparksOut(on.target);
          if (target && by?.isPlayer && target.isPlayer)
            sparksSpared.set(on.target, now + SPARKS.pvpImmunity);
          continue;
        }
        const before = target.hits;
        const amount =
          between(SPARKS.harm[0], SPARKS.harm[1]) * (target.isPlayer ? 1 : SPARKS.monsters);
        combat()?.harm(target, amount, { energy: 100 }, by);
        const through = Math.max(0, before - target.hits);
        if (by && !by.dead && through > 0) by.setMana(Math.min(by.manaMax, by.mana + through));
      }
    });

    const forget = (serial: number): void => {
      draining.delete(serial);
      swarms.delete(serial);
      const who = shard.being(serial);
      if (who) icons()?.hide(who, 'bone breaker', 'swarm');
      for (const [pair, on] of sparks)
        if (on.target === serial || on.by === serial) {
          sparks.delete(pair);
          sparksOut(on.target);
        }
    };
    // Back in the game, what ended while they were out has no icon left.
    onLogin((who) => {
      if (!draining.has(who.serial)) icons()?.hide(who, 'bone breaker');
      if (!swarms.has(who.serial)) icons()?.hide(who, 'swarm');
      sparksOut(who.serial);
    });
    onDeath((victim) => {
      forget(victim.serial);
      // A creature's body keeps no immunity.
      if (!victim.isPlayer) boneSpared.delete(victim.serial);
    });
    onLogout(({ serial }) => {
      forget(serial);
      boneSpared.delete(serial);
      sparksSpared.delete(serial);
    });

    provide('tol-weapon-properties', {
      landed,
      harmed,
      breakBones: (attacker, target) => {
        if (tol() && !target.dead) boneBreaker(attacker, target);
      },
      boneBroken: (who) => tol() && draining.has(who.serial),
      on: (who) => ({
        boneBreaker: draining.has(who.serial),
        swarm: swarms.has(who.serial),
        sparks: [...sparks.values()].filter((one) => one.target === who.serial).length,
      }),
    } satisfies TolWeaponProperties);
  },
  {
    about:
      "Time of Legends' weapon properties of Doom's rework (Publish 96): Bone Breaker, Swarm and Sparks.",
    since: 'tol',
  },
);
