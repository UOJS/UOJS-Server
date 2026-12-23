import {
  client,
  system,
  type Being,
  type ResistKind,
  type Thing,
  type Weapon,
} from '@uojs/server/scripting';
import type { CombatRules, Struck } from './_combat-rules.ts';
import type { Honor } from '../social/_honor.ts';
import type { Moves } from './_moves.ts';
import type { Specials } from './_specials.ts';
import type { TwoHandedBlows } from './_two-handed.ts';
import type { WrestlingMoves } from './_wrestling.ts';
import type { MasteryArts } from '../skills/_masteries.ts';
import { SLAYER_GROUPS } from '../items/_slayers.ts';
import { staminaLossReduction } from './_armour-revamp.ts';
import { settledCondition } from './_condition.ts';
import type { SaProperties } from '../items/sa-properties.ts';
import type { Throwing } from './throwing.ts';

/**
 * Hit points, fighting hand to hand and with bows, and death.
 *
 * The numbers of a fight (the chance to hit, how hard a blow is, what armour
 * and a shield do about it, how fast blows come, how fast people mend) are
 * the era's: they are asked of "combat-rules", which is pre-AOS until Age of
 * Shadows and that era's from it (combat-rules-pre-aos.ts, combat-rules-aos.ts).
 * Everything around them is the same in every era, and is here: one swing
 * timer per fighter, no polling, and all hit-point changes going through one
 * function so clients and the save always agree.
 *
 * What the server keeps is only what is so and how the client is shown it:
 * that someone has so many hit points, whom they are fighting, what is in
 * their hands. When a blow falls, whether it lands and what it does is all
 * here, and it is offered to the rest of the game under the name "combat": a
 * Being's `damage`, `heal`, `attack` and `slay` are asked of this.
 *
 * Weapons and armour wear out. Before Age of Shadows one blow in
 * twenty-five costs the weapon a point of its condition, and one in forty
 * from it on. One blow in four costs the armour that took it: a point or
 * none, or from a mace half of what the armour turned aside. A thing with no condition left loses what
 * it can ever have, and with none of that left it is destroyed. Arms Lore
 * tells what state a thing is in; nothing mends one yet.
 *
 * A weapon's special move (weapon-abilities.ts, from Age of Shadows on) and
 * a readied Bushido or Ninjitsu move (the "moves" system, from Samurai
 * Empire on: _moves.ts) are asked at these moments of a blow:
 * before the swing, for the chance to hit, for the blow's weight,
 * before its harm, once it has landed, and when it misses; the Honor virtue
 * (game/social/_honor.ts, from Samurai Empire on) is told of each blow at someone
 * honoured, landed or missed. A parried blow spends the move, at no cost
 * from Samurai Empire on. Dual Wield's second blow, at six tenths, follows a
 * blow that lands, once all that blow has done is done. From Samurai Empire on an arrow that misses
 * is no longer left on the ground: four in ten are kept for the archer, who
 * finds them in their pack ten seconds after leaving war mode, or after
 * killing another player ("You recover ~1_NUM~ ~2_AMMO~.", 1073504). They are
 * kept with the character, while the archer is away and through a restart.
 *
 * From Stygian Abyss on a thrown weapon (throwing.ts) uses nothing up: it
 * flies as itself and comes back, reaches as far as its thrower's strength
 * lets it, and is seen thrown (the new movement, 0xE2, to clients that know
 * it). Its item properties (game/items/sa-properties.ts) hear of every harm taken, with
 * its kinds where they are known, of every parry, and of every blow that lands.
 */

/** Times in here are in milliseconds, whole, so that sums of them stay exact; the server's clock and timers are in seconds. */
/** Mana can come as fast as about every four tenths of a second (a trance, from Age of Shadows on), so regeneration is looked at oftener than that. */
const REGEN_CHECK = 0.25;
/** How far apart two may be and still be fighting: as far as either can see. */
const SIGHT = 18;
/** How often an arrow that missed, or one that struck a beast, can be picked up again. */
const AMMO_KEPT = 0.4;
const BOLT = 0x1bfb;
/** The new movement (0xE2) of a throw, from Stygian Abyss on. */
const THROW_ACTION = 9;
const GOLD = 0x0eed;
/** A creature's five sounds, in the order the client's numbers run from a kind's first. */
const VOICES = ['idle', 'anger', 'attack', 'hurt', 'death'] as const;

const between = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));

/** What a share of a blow adds to it or takes from it, in whole per cent: nine tenths takes ten, half as much again adds fifty. */
const percentOf = (share: number | undefined): number =>
  share === undefined ? 0 : Math.trunc(share * 100 + 1e-6) - 100;

/**
 * What a weapon's blows are made of, in per cent: what it has been given of fire, cold, poison and energy (`damageKinds` in its
 * data, from its metal or its magic), and physical the rest. Chaos (a Mondain's Legacy artifact's) is, blow by blow, one of the
 * five at random; `keepChaos` keeps it as chaos, for a tooltip.
 */
export function weaponKinds(
  thing: Thing | undefined,
  keepChaos = false,
): Partial<Record<ResistKind | 'chaos', number>> {
  const given = thing?.data['damageKinds'];
  const kinds: Partial<Record<ResistKind | 'chaos', number>> = {};
  let rest = 100;
  if (given && typeof given === 'object') {
    for (const kind of ['fire', 'cold', 'poison', 'energy', 'chaos'] as const) {
      const share = Math.max(
        0,
        Math.min(rest, Number((given as Record<string, unknown>)[kind]) || 0),
      );
      if (share > 0) kinds[kind] = share;
      rest -= share;
    }
  }
  if (rest > 0) kinds.physical = rest;
  return keepChaos ? kinds : withoutChaos(kinds);
}

/** Chaos made one of the five kinds of harm, at random, for this blow. */
export function withoutChaos(
  kinds: Partial<Record<ResistKind | 'chaos', number>>,
): Partial<Record<ResistKind, number>> {
  const { chaos, ...rest } = kinds;
  if (!chaos) return rest;
  const five = ['physical', 'fire', 'cold', 'poison', 'energy'] as const;
  const kind = five[Math.floor(Math.random() * five.length)]!;
  return { ...rest, [kind]: (rest[kind] ?? 0) + chaos };
}

export { conditionOf, settledCondition } from './_condition.ts';

/** Animation numbers differ by kind of body: monsters, animals and people each have their own sets. */
function attackAction(who: Being, weapon: Weapon): number {
  const sort = who.bodyType;
  // Sea creatures swing as animals do.
  if (sort === 'monster') return between(4, 6);
  if (sort === 'animal' || sort === 'sea monster') return between(5, 6);
  const action = weapon.action ?? 9;
  if (!riding(who)) return action;
  // On a mount: a one-handed blow or a fist, a two-handed one, a bow, a crossbow.
  return [12, 13, 14].includes(action) ? 29 : action === 18 ? 27 : action === 19 ? 28 : 26;
}

/** Whether someone is on a mount. */
const riding = (who: Being): boolean =>
  who.worn().some(({ layer }) => layer === client.layers.mount);

/** The flinch of something struck: the animation and how many frames of it there are. */
function hurtAction(who: Being): [action: number, frames: number] {
  const sort = who.bodyType;
  if (sort === 'monster') return [10, 4];
  if (sort === 'animal' || sort === 'sea monster') return [7, 5];
  return [20, 5];
}

/** The first thing of a graphic inside a container, however deep. */
function findCarried(container: Thing, graphic: number): Thing | undefined {
  for (const child of container.contents()) {
    const found = child.graphic === graphic ? child : findCarried(child, graphic);
    if (found) return found;
  }
  return undefined;
}

interface Corpses {
  layOut(victim: Being, killer?: Being): Thing;
  dressGhost(ghost: Being): void;
  dressRisen(risen: Being): void;
}

export default system(
  'combat',
  ({ engine, shard, settings, provide, use, after, every, on, onDeath, onHurt, onLogout }) => {
    const mine = settings({
      resurrectedHits: {
        label: 'Hit points on coming back to life',
        type: 'number',
        default: 10,
        min: 1,
        max: 100,
      },
      creatureCorpseSeconds: {
        label: "How long a creature's body lies",
        help: 'With whatever is still on it when the time is up. The game has seven minutes.',
        type: 'number',
        default: 420,
        min: 5,
        max: 3600,
        unit: 'seconds',
      },
      wear: {
        label: 'Weapons and armour wear out',
        help: 'With this off nothing loses condition in a fight, and nothing is ever destroyed by use.',
        type: 'boolean',
        default: true,
      },
      weaponWearOneIn: {
        label: 'Blows between a weapon losing condition',
        help: 'One blow in this many costs the weapon a point: twenty-five before Age of Shadows, forty from it on.',
        type: 'number',
        default: 25,
        byEra: { aos: 40 },
        min: 1,
        max: 1000,
      },
      armourWearPercent: {
        label: 'Chance a blow wears the armour it lands on',
        type: 'number',
        default: 25,
        min: 0,
        max: 100,
        unit: '%',
      },
      exceptionalDamagePercent: {
        label: 'How much harder an exceptional weapon hits',
        help: 'A fifth before Age of Shadows; from it on, a Damage Increase of thirty-five.',
        type: 'number',
        default: 20,
        byEra: { aos: 35 },
        min: 0,
        max: 100,
        unit: '%',
      },
    });

    /** The era's numbers. A fight cannot be had without them, so their absence is a mistake that is said at once. */
    const rules = (): CombatRules => {
      const found = use<CombatRules>('combat-rules');
      if (!found)
        throw new Error(
          'no system provides "combat-rules": the fight needs the numbers of an era (combat-rules-pre-aos.ts or combat-rules-aos.ts)',
        );
      return found;
    };

    const now = (): number => Math.round(engine.now() * 1000);
    /** Weapon special moves, where the era has them (from Age of Shadows on); nothing before. */
    const specials = (): Specials | undefined => use<Specials>('weapon-abilities');
    /** Bushido's and Ninjitsu's moves, where the era has them (from Samurai Empire on); nothing before. */
    const moves = (): Moves | undefined => use<Moves>('moves');
    /** A wrestler's stun punch and disarm, from Renaissance until Age of Shadows. */
    const wrestling = (): WrestlingMoves | undefined => use<WrestlingMoves>('wrestling-moves');
    /** Two-handed weapons' special blows, in those same eras. */
    const twoHanded = (): TwoHandedBlows | undefined => use<TwoHandedBlows>('two-handed-blows');
    /** The Honor virtue, from Samurai Empire on. */
    const honor = (): Honor | undefined =>
      engine.era.atLeast('se') ? use<Honor>('honor') : undefined;
    /** Throwing and Stygian Abyss's item properties, from that era on. */
    const throwing = (): Throwing | undefined => use<Throwing>('throwing');
    const saProperties = (): SaProperties | undefined => use<SaProperties>('sa-properties');
    /** Whether a weapon is thrown: nothing to use up, and it comes back. */
    const thrown = (weapon: Weapon): boolean => throwing()?.thrown(weapon) ?? false;
    /** How far someone reaches with a weapon (a thrown one by their strength). */
    const reachOf = (who: Being, weapon: Weapon): number => {
      const reach = throwing()?.reach(who, weapon) ?? weapon.ranged?.range ?? 1;
      // From Time of Legends, Playing the Odds halves an archer's (game/skills/mastery-abilities.ts).
      return masteryArts()?.reach(who, weapon, reach) ?? reach;
    };
    /** Time of Legends' mastery abilities, where they run. */
    const masteryArts = (): MasteryArts | undefined => use<MasteryArts>('mastery-abilities');
    /** Whether a shot needs something to shoot: a bow's arrow, never a thrown weapon. */
    const needsAmmo = (who: Being, weapon: Weapon): boolean =>
      weapon.ranged !== undefined && who.isPlayer && weapon.ranged.ammo !== 0 && !thrown(weapon);

    /**
     * Those below full health, stamina or mana, which are the only ones regeneration looks at, with
     * when each is next due a point (`FULL` for one that was full), and when they were last looked at.
     */
    /** The hit points the blow that kills someone took, while their death is told. */
    const killingBlows = new Map<number, number>();
    const recovering = new Map<
      number,
      { who: Being; seen: number; hits: number; stam: number; mana: number }
    >();
    const FULL = -1;
    /** Each fighter's swing: the timer for the next, if one is coming, and the moment before which none may be made. */
    const swings = new Map<number, { cancel?: () => void; nextAt: number }>();
    /** Arrows a beast has carried off in its hide, by graphic: they are found on its body. */
    const lodged = new Map<number, Map<number, number>>();
    /** When each archer was last told they had nothing to shoot. */
    const ammoTold = new Map<number, number>();

    // ---- hit points -------------------------------------------------------

    /** The one place hit points change. Tells the owner the real number and onlookers a scaled one. */
    function setHits(who: Being, hits: number): void {
      // Nothing heals the mortally wounded, nor the raised dead.
      if (
        hits > who.hits &&
        !who.dead &&
        (specials()?.wounded(who) ||
          use<{ unhealable(who: Being): boolean }>('necromancy')?.unhealable(who))
      )
        return;
      who.setHits(hits);
      if (who.hits < who.hitsMax && !who.dead) recover(who);
    }

    /** Whether someone's health is all it will be: a summoned creature never heals itself, and what it lost stays lost until it is dispelled or its time runs out. */
    const mended = (who: Being): boolean => who.hits >= who.hitsMax || who.summoned;

    /** Call after spending stamina or mana, so regeneration picks them up. */
    function recover(who: Being): void {
      // Someone who left and came back is another being under the same serial: what was kept for the one who left is no use.
      if (who.dead || recovering.get(who.serial)?.who === who) return;
      const at = now();
      const era = rules();
      recovering.set(who.serial, {
        who,
        seen: at,
        hits: mended(who) ? FULL : at + era.hitsMs(who),
        stam: who.stam >= who.stamMax ? FULL : at + era.stamMs(who),
        mana: who.mana >= who.manaMax ? FULL : at + era.manaMs(who),
      });
    }

    /** A point at a time, each at the pace the era's rules give it, which may change as it goes (a trance, a skill). */
    function regenerate(): void {
      const era = rules();
      const at = now();
      for (const [serial, due] of recovering) {
        const { who } = due;
        if (who.dead || who.gone) {
          recovering.delete(serial);
          continue;
        }
        const { seen } = due;
        due.seen = at;
        // Each clock starts when that vital drops below full, so the first point is a full interval
        // away from when it was last seen full. What is full is not timed: the pace is dear to work out.
        // Poison does not stop it: hit points come back through poison in every era.
        if (mended(who)) due.hits = FULL;
        else {
          if (due.hits === FULL) due.hits = seen + era.hitsMs(who, true);
          if (at >= due.hits) {
            // Counted from when the point was due, not from when it was noticed, so the rate is exact.
            due.hits += era.hitsMs(who);
            setHits(who, who.hits + 1);
          }
        }
        if (who.stam >= who.stamMax) due.stam = FULL;
        else {
          if (due.stam === FULL) due.stam = seen + era.stamMs(who, true);
          if (at >= due.stam) {
            due.stam += era.stamMs(who);
            who.setStam(who.stam + 1);
          }
        }
        if (who.mana >= who.manaMax) due.mana = FULL;
        else {
          if (due.mana === FULL) due.mana = seen + era.manaMs(who, true);
          if (at >= due.mana) {
            who.setMana(who.mana + 1);
            due.mana += era.manaMs(who);
            // Full: the trance has done its work.
            if (who.meditating && who.mana >= who.manaMax) {
              who.meditate(false);
              who.tell('You are at peace.');
            }
          }
        }
        // Asked afresh: waiting may have raised a skill, and a stat with it, and so what full is.
        if (mended(who) && who.stam >= who.stamMax && who.mana >= who.manaMax)
          recovering.delete(serial);
      }
    }

    // ---- fighting ---------------------------------------------------------

    /** Whether `attacker` may start or keep fighting `target`. */
    function canFight(attacker: Being, target: Being | undefined): target is Being {
      return (
        target !== undefined &&
        // What is quick to tell first: the shard's rules are asked only of one who could be fought at all.
        !target.is(attacker) &&
        !attacker.dead &&
        !target.dead &&
        target.map === attacker.map &&
        attacker.distanceTo(target) <= SIGHT &&
        !target.gone &&
        !attacker.gone &&
        !target.invulnerable &&
        attacker.notices(target) &&
        engine.forbidden('harm', attacker, target) === undefined
      );
    }

    /** Makes `attacker` fight `target`. Returns false if it may not. */
    function attack(attacker: Being, target: Being | undefined): boolean {
      // A rule of the shard's own may stand in the way, and says why.
      const why =
        target && !target.is(attacker) && !target.dead
          ? engine.forbidden('harm', attacker, target)
          : undefined;
      if (why) attacker.tell(why);
      if (!canFight(attacker, target)) {
        stop(attacker);
        return false;
      }
      attacker.setFighting(target);
      // The first blow comes at once, unless the last one is still being recovered from: stopping and starting buys nothing.
      const swing = swings.get(attacker.serial);
      if (!swing?.cancel) swingAfter(attacker, Math.max(0, (swing?.nextAt ?? 0) - now()));
      return true;
    }

    function stop(who: Being): void {
      who.setFighting(undefined);
      const swing = swings.get(who.serial);
      if (!swing) return;
      swing.cancel?.();
      delete swing.cancel;
      // Nothing is kept of a fighter who owes no wait.
      if (swing.nextAt <= now()) swings.delete(who.serial);
    }

    /** Milliseconds between blows, as the era has it. */
    const swingDelay = (who: Being, weapon: Weapon): number => rules().swingMs(who, weapon);

    /** What a blow is made of: a creature's own kinds of harm; a weapon's, where it deals some of its harm as fire, cold, poison or energy (the rest physical); otherwise all physical. */
    const blowKinds = (attacker: Being, target: Being): Partial<Record<ResistKind, number>> =>
      // From Time of Legends a Moving Shot is all physical, whatever else would change it (weapon-abilities.ts).
      (specials()?.allPhysical?.(attacker) ? { physical: 100 } : undefined) ??
      // So is a Shield Bash's (game/skills/mastery-abilities.ts).
      (masteryArts()?.forBlow(attacker, target)?.physical ? { physical: 100 } : undefined) ??
      // A consecrated weapon strikes at the target's weakest resistance.
      use<{
        blowKinds(attacker: Being, target: Being): Partial<Record<ResistKind, number>> | undefined;
      }>('chivalry')?.blowKinds(attacker, target) ??
      attacker.natural?.damageTypes ??
      // From Mondain's Legacy on, a quiver may change what a bow's shots are made of (game/items/quivers.ts).
      quiverKinds(attacker) ??
      weaponKinds(attacker.weapon.thing);
    const quiverKinds = (attacker: Being): Partial<Record<ResistKind, number>> | undefined => {
      const kinds = use<{
        blowKinds(attacker: Being): Partial<Record<ResistKind | 'chaos', number>> | undefined;
      }>('quivers')?.blowKinds(attacker);
      return kinds && withoutChaos(kinds);
    };

    /** Takes one arrow or bolt from the archer's pack, wherever in it they are. Returns false if there are none. */
    function takeAmmo(archer: Being, ammo: number): boolean {
      // From Mondain's Legacy on, what a quiver worn holds is shot first (game/items/quivers.ts).
      if (
        use<{ takeAmmo(archer: Being, ammo: number): boolean }>('quivers')?.takeAmmo(archer, ammo)
      )
        return true;
      const pack = archer.pack;
      const stack = pack && findCarried(pack, ammo);
      if (!stack) {
        const told = ammoTold.get(archer.serial);
        if (told === undefined || now() - told >= 10_000) {
          ammoTold.set(archer.serial, now());
          archer.tell(
            ammo === BOLT ? 'You have no bolts to shoot.' : 'You have no arrows to shoot.',
          );
        }
        return false;
      }
      stack.consume(1);
      return true;
    }

    /**
     * The swing seen: the movement, and what flies from a bow. A thrown weapon
     * is seen thrown and coming back (unless a Mystic Arc sends it on); from
     * Stygian Abyss on a thrower's movement is the new one, 0xE2.
     */
    function loose(attacker: Being, target: Being, weapon: Weapon): void {
      if (thrown(weapon)) {
        attacker.animateAs('attack', THROW_ACTION);
        throwing()?.fly(attacker, target, weapon, specials()?.chosen(attacker) === 'MysticArc');
        return;
      }
      attacker.animate(attackAction(attacker, weapon), 7);
      if (weapon.ranged) engine.shoot(attacker, target, weapon.ranged.effect);
    }

    function swingAfter(who: Being, ms: number): void {
      let swing = swings.get(who.serial);
      if (!swing) swings.set(who.serial, (swing = { nextAt: 0 }));
      swing.cancel?.();
      swing.cancel = after(ms / 1000, () => swingNow(who));
    }

    function swingNow(attacker: Being): void {
      const state = swings.get(attacker.serial);
      if (state) delete state.cancel;
      const target = attacker.fighting;
      if (!canFight(attacker, target)) return stop(attacker);
      const weapon = attacker.weapon;
      // Not close enough yet: keep the fight on and look again shortly.
      if (
        attacker.distanceTo(target) > reachOf(attacker, weapon) ||
        Math.abs(attacker.z - target.z) > 16
      )
        return swingAfter(attacker, 250);
      // Nor is anything struck, or shot, through a wall.
      if (!attacker.lineTo(target)) return swingAfter(attacker, 250);
      // A readied Bushido or Ninjitsu move is looked at as the swing begins, before the swing gives the attacker away
      // (the move first, then the reveal): Surprise Attack and Backstab are only for the hidden.
      moves()?.beforeSwing(attacker, target);
      attacker.reveal();
      // A bow cannot be drawn on the move: the archer must have stood for a moment.
      const era = rules();
      // (Unless a special move lets them shoot on the move.)
      if (
        weapon.ranged &&
        attacker.isPlayer &&
        now() < Math.round(attacker.movingUntil * 1000) + era.aimMs() &&
        !specials()?.shootsMoving(attacker)
      )
        return swingAfter(attacker, 250);
      // Some eras let nobody swing while held fast, or while casting: the fight waits.
      if (!era.canSwing(attacker)) return swingAfter(attacker, 250);

      const again = (): void => {
        const nextAt = now() + swingDelay(attacker, weapon);
        const swing = swings.get(attacker.serial) ?? { nextAt };
        swing.nextAt = nextAt;
        swings.set(attacker.serial, swing);
        if (attacker.fighting) swingAfter(attacker, nextAt - now());
      };
      // A swing is an attack whether or not it lands.
      engine.harmed(attacker, target);
      attacker.showSwingAt(target);
      voice(attacker, 2);
      // A creature's script may have it do something other than swing, this time.
      if (!attacker.isPlayer && !engine.creatureSwings(attacker, target)) return again();
      // An archer with nothing to shoot has still spent the time (a Lightning Arrow spends none).
      if (
        needsAmmo(attacker, weapon) &&
        !specials()?.spendsNoAmmo?.(attacker) &&
        !takeAmmo(attacker, weapon.ranged!.ammo)
      )
        return again();

      // A special move may make itself ready, or fall away, as the swing begins.
      specials()?.beforeSwing(attacker, target);
      loose(attacker, target, weapon);
      swing(attacker, target, weapon, era);
      // Whoever is attacked fights back unless already fighting someone.
      fightBack(target, attacker);
      again();
    }

    /**
     * Whoever is attacked fights back, unless already fighting someone, or
     * (from Mondain's Legacy on) a pet told to follow, stop or stay.
     */
    function fightBack(target: Being, attacker: Being): void {
      if (target.dead || target.fighting) return;
      if (use<{ holdsBack(creature: Being): boolean }>('pets')?.holdsBack(target)) return;
      target.attack(attacker);
    }

    /** One swing at someone: skill against skill, and if it lands, the blow (at a `share` of its weight, if one is said); a special move's second blow follows at once. */
    function swing(
      attacker: Being,
      target: Being,
      weapon: Weapon,
      era: CombatRules,
      share?: number,
    ): boolean {
      // Skill against skill, as the era reckons it. Only the one swinging learns from it.
      // From Time of Legends a white tiger may evade a blow whole (game/skills/mastery-abilities.ts).
      const hit =
        attacker.checkSkill(
          era.attackSkill(attacker, weapon),
          engine.adjusted('hitChance', attacker, target, era.hitChance(attacker, target, weapon)),
        ) && !(masteryArts()?.evades(target) ?? false);
      const heard = hit ? weapon.hitSound : weapon.missSound;
      if (heard) attacker.sound(heard);
      if (!hit) {
        // An arrow that missed may be lying somewhere about the target, or from Samurai Empire on kept for the archer.
        if (
          needsAmmo(attacker, weapon) &&
          !specials()?.spendsNoAmmo?.(attacker) &&
          Math.random() < AMMO_KEPT
        )
          arrowMissed(attacker, target, weapon.ranged!.ammo);
        const again = specials()?.missed(attacker, target) ?? false;
        moves()?.missed(attacker, target);
        wrestling()?.swung(attacker, target, false);
        masteryArts()?.missed(attacker, target);
        honor()?.targetMissed(target, attacker);
        // Double Shot looses its second arrow, hit or miss.
        if (again) followUp(attacker, target, weapon, era);
        return false;
      }
      // A Mirror Image clone may take the blow in its maker's place.
      const struck = moves()?.deflect?.(attacker, target) ?? target;
      const landed = blow(attacker, struck, weapon, era, share === undefined ? {} : { share });
      if (landed === 'again') followUp(attacker, struck, weapon, era);
      return landed !== false;
    }

    /**
     * A thrown weapon sent on from one it struck to another (Mystic Arc): a
     * swing at once, without the wait, the movement or anything used up,
     * the weapon flying on from the first and back to its thrower. True if
     * it landed.
     */
    function arc(attacker: Being, from: Being, target: Being): boolean {
      if (!canFight(attacker, target)) return false;
      const weapon = attacker.weapon;
      const graphic = weapon.ranged?.effect ?? weapon.thing?.graphic;
      if (graphic) engine.shoot(from, target, graphic);
      engine.harmed(attacker, target);
      const landed = swing(attacker, target, weapon, rules());
      if (graphic)
        engine.later(1 / 3, () => {
          if (!target.gone && !attacker.gone) engine.shoot(target, attacker, graphic);
        });
      fightBack(target, attacker);
      return landed;
    }

    /**
     * The second of a Double Strike, or the second arrow of a Double Shot:
     * another swing at once. From Samurai Empire on, an archer's takes an
     * arrow of its own, and is seen to fly.
     */
    function followUp(attacker: Being, target: Being, weapon: Weapon, era: CombatRules): void {
      if (target.dead || !canFight(attacker, target)) return;
      if (weapon.ranged && engine.era.atLeast('se')) {
        if (needsAmmo(attacker, weapon) && !takeAmmo(attacker, weapon.ranged.ammo)) return;
        loose(attacker, target, weapon);
      }
      swing(attacker, target, weapon, era);
    }

    /** Counter Attack's riposte: one swing of the defender's at once at whoever's blow they parried, without the wait. */
    function counter(defender: Being, attacker: Being): void {
      if (!canFight(defender, attacker)) return;
      const era = rules();
      if (!era.canSwing(defender)) return;
      const weapon = defender.weapon;
      if (needsAmmo(defender, weapon) && !takeAmmo(defender, weapon.ranged!.ammo)) return;
      engine.harmed(defender, attacker);
      defender.showSwingAt(attacker);
      loose(defender, attacker, weapon);
      swing(defender, attacker, weapon, era);
    }

    /**
     * Momentum Strike's blow at another: a whole swing of the attacker's at once at someone else,
     * hit or miss, at a `share` of its weight, without the wait; whoever is
     * struck fights back.
     */
    function swingAt(attacker: Being, target: Being, share: number): void {
      if (!canFight(attacker, target)) return;
      const era = rules();
      if (!era.canSwing(attacker)) return;
      const weapon = attacker.weapon;
      if (needsAmmo(attacker, weapon) && !takeAmmo(attacker, weapon.ranged!.ammo)) return;
      engine.harmed(attacker, target);
      attacker.showSwingAt(target);
      loose(attacker, target, weapon);
      swing(attacker, target, weapon, era, share);
      fightBack(target, attacker);
    }

    /** Where an archer's kept arrows are saved with the character, by graphic, so they last while the archer is away and through a restart. */
    const KEPT_ARROWS = 'kept arrows';
    /** The arrows an archer has kept, from Samurai Empire on, by graphic, until they are found. */
    function keptArrows(archer: Being): Map<number, number> | undefined {
      const saved = archer.saved[KEPT_ARROWS];
      if (!saved || typeof saved !== 'object') return undefined;
      const kept = new Map<number, number>();
      for (const [graphic, count] of Object.entries(saved as Record<string, unknown>))
        if (typeof count === 'number' && count > 0) kept.set(Number(graphic), count);
      return kept.size ? kept : undefined;
    }

    /** An arrow that missed: on the ground about the target, or from Samurai Empire on kept for the archer. */
    function arrowMissed(archer: Being, target: Being, ammo: number): void {
      if (!engine.era.atLeast('se')) {
        engine.leaveOnGround(ammo, {
          map: target.map,
          x: target.x + between(-1, 1),
          y: target.y + between(-1, 1),
          z: target.z,
        });
        return;
      }
      const kept = keptArrows(archer) ?? new Map<number, number>();
      kept.set(ammo, (kept.get(ammo) ?? 0) + 1);
      archer.save(KEPT_ARROWS, Object.fromEntries(kept));
      if (!archer.warMode) after(10, () => recoverAmmo(archer));
    }

    /** An archer who has fallen finds what they kept as they fell: with their body, told how many. */
    function arrowsToBody(archer: Being): void {
      const kept = keptArrows(archer);
      if (!kept) return;
      archer.save(KEPT_ARROWS, undefined);
      const body = engine
        .corpses()
        .map((thing) => ({ thing, kept: engine.corpseOf(thing) }))
        .filter(({ kept: one }) => one?.owner === archer.serial && !one.bones)
        .sort((a, b) => b.kept!.died - a.kept!.died)[0]?.thing;
      for (const [ammo, count] of kept) {
        if (count <= 0) continue;
        if (body) body.add(ammo, count);
        else archer.give(ammo, count);
        const name = ammo === BOLT ? 'bolt' : 'arrow';
        archer.tellCliloc(1073504, undefined, { args: `${count}\t${name}${count > 1 ? 's' : ''}` }); // You recover ~1_NUM~ ~2_AMMO~.
      }
    }

    /** The archer finds the arrows they kept: in their pack, and told how many. Not while dead. */
    function recoverAmmo(archer: Being): void {
      const kept = keptArrows(archer);
      if (!kept || archer.dead || archer.gone) return;
      archer.save(KEPT_ARROWS, undefined);
      for (const [ammo, count] of kept) {
        if (count <= 0 || !archer.give(ammo, count)) continue;
        const name = ammo === BOLT ? 'bolt' : 'arrow';
        archer.tellCliloc(1073504, undefined, { args: `${count}\t${name}${count > 1 ? 's' : ''}` }); // You recover ~1_NUM~ ~2_AMMO~.
      }
    }

    /**
     * A blow that has landed on someone: its weight, what a shield or armour
     * does about it, and from Age of Shadows on what the target resists of the
     * kinds of harm it is made of; then what the attacker and what it holds
     * add, and the harm. A special move, and a readied Bushido or Ninjitsu
     * move, has its say, unless this is a blow struck in passing (`aside`,
     * as a whirlwind strikes those about, or Dual Wield's second, which
     * strikes at a `share` of its weight). False if it was parried and did
     * nothing; "again" if a special move strikes again at once.
     */
    function blow(
      attacker: Being,
      target: Being,
      weapon: Weapon,
      era: CombatRules,
      how: { aside?: boolean; share?: number; bonus?: number } = {},
    ): false | 'landed' | 'again' {
      const landed = strike(attacker, target, weapon, era, how);
      // It tells on the weapon now and then, six times as often on an Antique one (from High Seas, Publish 86): only
      // when all the blow does is done, so that the one a weapon breaks on is a whole one.
      if (
        mine.wear &&
        weapon.thing?.exists &&
        Math.floor(Math.random() * mine.weaponWearOneIn) < (antique(weapon.thing) ? 6 : 1)
      )
        wearOut(attacker, weapon.thing, 1);
      return landed;
    }

    /** What a blow does, all but its wear on the weapon that struck it. */
    function strike(
      attacker: Being,
      target: Being,
      weapon: Weapon,
      era: CombatRules,
      how: { aside?: boolean; share?: number; bonus?: number },
    ): false | 'landed' | 'again' {
      const aside = how.aside === true;
      const special = aside ? undefined : specials()?.forBlow(attacker, target);
      const move = aside ? undefined : moves()?.forBlow(attacker, target);
      // From Time of Legends, what a mastery's abilities make of it (Stagger, Thrust, Called Shot, Shield Bash, Knockout).
      const mastery = masteryArts()?.forBlow(attacker, target);
      // What each adds to or takes from the blow, in whole per cent, added together: the era's rules add it to the
      // blow's other bonuses (a slayer's, Enemy of One's), so that a Crushing Blow with a slayer is not both multiplied.
      const more =
        percentOf(special?.scalar) +
        percentOf(move?.scalar) +
        percentOf(mastery?.scalar) +
        percentOf(how.share) +
        percentOf(how.bonus) +
        (aside ? 0 : (twoHanded()?.crush(attacker) ?? 0));
      const struck: Struck = {};
      // What the blow is made of, drawn once (chaos is one kind at random).
      const kinds = blowKinds(attacker, target);
      let raised = era.blow(attacker, target, weapon, more);
      // A Called Shot is held to a hundred before armour, between players.
      if (mastery?.before !== undefined) raised = Math.min(raised, mastery.before);
      const defended = era.defend(target, raised, weapon, struck);
      // Through all resistances, for a move that ignores armour.
      const dealt =
        defended > 0
          ? special?.ignoreArmour || move?.ignoreArmour
            ? defended
            : era.resisted(target, defended, kinds, attacker)
          : 0;
      {
        // A blow that lands tells on the armour that met it, and now and then on the weapon (`blow`, once it is all done).
        // From High Seas Antique armour (the random item generator's, Publish 86) wears four times in five, where other
        // armour does a quarter of the time.
        for (const [piece, turned] of [
          [struck.shield, 0],
          [struck.piece, struck.turned ?? 0],
        ] as const) {
          if (
            mine.wear &&
            piece &&
            Math.random() * 100 <
              (antique(piece)
                ? Math.min(100, (mine.armourWearPercent * 80) / 25)
                : mine.armourWearPercent)
          )
            wearOut(
              target,
              piece,
              weapon.skill === 'Mace Fighting' && turned > 0
                ? Math.floor(turned / 2)
                : Math.floor(Math.random() * 2),
            );
        }
        // From Age of Shadows on a parry turns the blow aside whole; a special move is spent on it all the same
        // (from Samurai Empire on at no cost, and a readied Bushido or Ninjitsu move with it).
        if (struck.parried) {
          if (!aside) {
            let spent = specials()?.parried(attacker) ?? false;
            const readied = moves();
            if (engine.era.atLeast('se') && readied?.current(attacker) !== undefined) {
              readied.clear(attacker);
              spent = true;
            }
            if (spent) attacker.tellCliloc(1061140); // Your attack was parried!
          }
          // What the parry sets off for the defender: Counter Attack, Confidence, the end of a penalty; a Reactive Paralyze.
          moves()?.parriedBy?.(target, attacker);
          saProperties()?.parried(target, attacker);
          // A Rampage ends; a Shield Bash answers it (game/skills/mastery-abilities.ts).
          masteryArts()?.parried(attacker, target);
          return false;
        }
        // What the attacker is, and what it holds, may have something to add.
        let landed = engine.blowLanded(attacker, target, weapon.thing, dealt);
        landed = Math.max(0, Math.round(engine.adjusted('damage', attacker, target, landed)));
        // A move's own most (Armor Ignore's between players, from Time of Legends).
        if (special?.cap !== undefined) landed = Math.min(landed, special.cap);
        // A mastery's own most between players (Stagger's and Shield Bash's thirty-five).
        if (mastery?.cap !== undefined) landed = Math.min(landed, mastery.cap);
        // From Mondain's Legacy on a blow that goes through all armour does a player no more than thirty-five; from
        // Time of Legends a bow's no more than thirty.
        if (
          (special?.ignoreArmour || move?.ignoreArmour) &&
          target.isPlayer &&
          engine.era.atLeast('ml')
        )
          landed = Math.min(landed, engine.era.atLeast('tol') && weapon.ranged ? 30 : 35);
        // Reactive Armor soaks up a blow struck by hand that it can take whole and gives a fifth of it back; a blow too
        // big for it ends it. An arrow is none of its business.
        const ward = weapon.ranged ? 0 : target.wards.reactiveArmour;
        if (ward > 0) {
          if (ward > landed) {
            target.setWard('reactiveArmour', ward - landed);
            damage(attacker, Math.max(1, Math.floor(landed / 5)), target);
            engine.glow(attacker, 0x374a, 10, 16, 0x1f1);
            landed = 0;
          } else {
            target.setWard('reactiveArmour', 0);
            target.tellCliloc(1005556); // Your reactive armor spell has been nullified.
            engine.tellWardSpent(target);
          }
        }
        // A beast carries off some of the arrows that strike it; they are found on its body.
        if (
          needsAmmo(attacker, weapon) &&
          !specials()?.spendsNoAmmo?.(attacker) &&
          !target.isPlayer &&
          target.bodyType !== 'human' &&
          target.bodyType !== 'equipment' &&
          Math.random() < AMMO_KEPT
        ) {
          const ammo = weapon.ranged!.ammo;
          let carried = lodged.get(target.serial);
          if (!carried) lodged.set(target.serial, (carried = new Map()));
          carried.set(ammo, (carried.get(ammo) ?? 0) + 1);
        }
        // However little gets through, a blow that lands always hurts.
        if (attacker.isPlayer || target.isPlayer) {
          engine.announce('combat.hit', {
            attacker: engine.describe(attacker),
            target: engine.describe(target),
            damage: Math.max(1, landed),
            weapon: weapon.thing?.graphic ?? 0,
            ranged: weapon.ranged !== undefined,
          });
        }
        if (!aside) {
          specials()?.beforeDamage(attacker, target);
          moves()?.beforeDamage(attacker, target);
        }
        // Its kinds, where resistances had their say on it, for what eats harm of a kind.
        const ignored = special?.ignoreArmour || move?.ignoreArmour;
        const lost = withBlow(weaponBlow(attacker, weapon), () =>
          damage(target, Math.max(1, landed), attacker, ignored ? undefined : kinds),
        );
        era.landed(attacker, target, weapon, Math.max(1, landed));
        // A cursed weapon gives life back; a vampire bat its master's.
        use<{ blowLanded(attacker: Being, weapon: Weapon, harm: number): void }>(
          'necromancy',
        )?.blowLanded(attacker, weapon, lost);
        // An immolated weapon burns as it strikes, from Mondain's Legacy on (game/magic/spellweaving.ts).
        use<{ blowLanded(attacker: Being, target: Being, weapon: Weapon): void }>(
          'spellweaving',
        )?.blowLanded(attacker, target, weapon);
        // A poisoned blade may poison (before Age of Shadows; from it, only by Infectious Strike).
        use<{ blowLanded(attacker: Being, target: Being, weapon: Weapon): void }>(
          'poisoning',
        )?.blowLanded(attacker, target, weapon);
        // The special move does what it does, then the readied Bushido or Ninjitsu move; the Honor virtue hears of it; a form has its say.
        const harm = Math.max(1, landed);
        const again = aside ? false : (specials()?.landed(attacker, target, weapon, harm) ?? false);
        if (!aside) moves()?.landed(attacker, target, weapon, harm);
        if (!aside) {
          wrestling()?.swung(attacker, target, true);
          twoHanded()?.landed(attacker, target);
        }
        // A mastery's readied move and what its abilities do with a blow that lands.
        masteryArts()?.landed(attacker, target, weapon, harm);
        honor()?.targetHit(target, attacker);
        moves()?.struck?.(attacker, target, weapon);
        // Dual Wield: now and then a second blow with the other hand, at six tenths (never a third).
        if (
          how.share === undefined &&
          !target.dead &&
          specials()?.secondBlow(attacker) &&
          canFight(attacker, target)
        )
          blow(attacker, target, weapon, era, { aside: true, share: 0.6 });
        return again ? 'again' : 'landed';
      }
    }

    /** Strikes someone else with a blow of the attacker's weapon as it would land, in passing, at a share of its weight if one is said: for Whirlwind Attack. */
    function strikeAlso(attacker: Being, target: Being, bonus?: number): void {
      if (!canFight(attacker, target)) return;
      engine.harmed(attacker, target);
      blow(attacker, target, attacker.weapon, rules(), {
        aside: true,
        ...(bonus === undefined ? {} : { bonus }),
      });
      fightBack(target, attacker);
    }

    /** Takes so much off the condition of something its owner fights with or in. Told when it is failing; and when it is gone, it is gone. */
    /** Whether a thing is Antique, from High Seas on. */
    const antique = (thing: Thing): boolean =>
      engine.era.atLeast('hs') &&
      !!(thing.data['properties'] as Record<string, unknown> | undefined)?.['antique'];

    function wearOut(owner: Being, thing: Thing, wear: number): void {
      if (wear <= 0 || !thing.exists) return;
      const state = { ...settledCondition(thing) };
      if (state.hits >= wear) state.hits -= wear;
      else {
        // Nothing left to lose but what it can ever be.
        const over = wear - state.hits;
        state.hits = 0;
        if (state.most <= over) {
          owner.tell(`Your ${thing.name || 'equipment'} has been destroyed.`);
          thing.remove();
          owner.refreshStatus();
          return;
        }
        state.most -= over;
        owner.tellCliloc(1061121); // Your equipment is severely damaged.
      }
      thing.set('hits', state.hits);
      thing.set('maxHits', state.most);
    }

    /**
     * A creature's own sound for the moment: its kind has five in a row, of which attacking is the third, being hurt
     * the fourth and dying the fifth, unless the kind says one of its own for that moment (`sounds`: none where it says 0).
     */
    function voice(who: Being, which: 2 | 3 | 4): void {
      const natural = who.natural;
      if (!natural) return;
      const own = natural.sounds?.[VOICES[which]];
      const first = natural.sound;
      const number = own ?? (first !== undefined && first > 0 ? first + which : undefined);
      if (number !== undefined && number > 0) who.sound(number);
    }

    /** Taking a weapon up, or putting one away, costs the time of a blow with what is then in hand. */
    function handsChanged(who: Being): void {
      specials()?.handsChanged?.(who);
      wrestling()?.handsChanged(who);
      resetSwing(who);
    }

    /** A player's swing begins again: the next blow a whole blow's time from now (from Time of Legends' Publish 92, after some spells: game/magic/magic.ts). */
    function resetSwing(who: Being): void {
      if (!who.isPlayer) return;
      const swing = swings.get(who.serial) ?? { nextAt: 0 };
      swings.set(who.serial, swing);
      swing.nextAt = now() + swingDelay(who, who.weapon);
      if (swing.cancel) swingAfter(who, swing.nextAt - now());
    }

    /** What is left of a blow of so much once the target's shield and armour have had their say, and what they resist of it: for those who ask (a ranged blow, or a hand weapon's). */
    function absorbed(target: Being, dealt: number, ranged = false): number {
      const era = rules();
      const weapon: Weapon = {
        skill: ranged ? 'Archery' : 'Wrestling',
        damage: [dealt, dealt],
        speed: 0,
        ...(ranged ? { ranged: { range: 10, ammo: 0, effect: 0 } } : {}),
      };
      const defended = era.defend(target, dealt, weapon, {});
      return defended > 0 ? era.resisted(target, defended) : 0;
    }

    /** How deep in a spell's harm the fight is now: harm dealt meanwhile is a spell's (`asSpell`). */
    let spellDepth = 0;
    /**
     * What the harm being dealt now comes from, innermost last: a weapon's
     * blow or a spell, for the death's news. Harm from anything else (poison,
     * a field, a fall) has none.
     */
    type Blow =
      | { kind: 'weapon'; name: string; graphic: number; serial: number | null }
      | { kind: 'spell'; name: string | null };
    const blows: Blow[] = [];
    function withBlow<T>(blow: Blow, run: () => T): T {
      blows.push(blow);
      try {
        return run();
      } finally {
        blows.pop();
      }
    }
    /** Runs what a spell does: the harm it deals meanwhile is a spell's (by its name, where said), for what asks (a hidden one revealed, a guard's share, a death's news). */
    function asSpell<T>(run: () => T, name?: string): T {
      spellDepth++;
      try {
        return withBlow({ kind: 'spell', name: name ?? null }, run);
      } finally {
        spellDepth--;
      }
    }
    /** A weapon's blow, as the death's news says it: the thing, or bare hands or a creature's own. */
    const weaponBlow = (attacker: Being, weapon: Weapon): Blow => {
      const thing = weapon.thing;
      if (thing)
        return {
          kind: 'weapon',
          name: thing.name || engine.tileInfo(thing.graphic).name,
          graphic: thing.graphic,
          serial: thing.serial,
        };
      return {
        kind: 'weapon',
        name: attacker.isPlayer ? 'bare hands' : 'natural weapons',
        graphic: 0,
        serial: null,
      };
    };

    /** Hurts someone, shows it, kills them if needed, and returns the hit points they lost. */
    function damage(
      target: Being,
      amount: number,
      from?: Being,
      kinds?: Partial<Record<ResistKind, number>>,
    ): number {
      if (target.dead || amount <= 0 || target.invulnerable) return 0;
      if (kinds) amount = specials()?.piercedDamage(target, amount) ?? amount;
      // From Age of Shadows on, a necromancer's curses and forms have their say on any harm: Evil Omen, Blood Oath, the vampire's and the wraith's drinking.
      const necromancy = use<{ dealt(target: Being, amount: number, from?: Being): number }>(
        'necromancy',
      );
      if (necromancy) amount = necromancy.dealt(target, amount, from);
      // From High Seas, the fish pies its target has eaten soak harm of their kinds (game/skills/sea-fishing.ts); from Endless Journey none from a player.
      if (kinds)
        amount =
          use<{
            soak(
              target: Being,
              amount: number,
              kinds: Partial<Record<string, number>>,
              from?: Being,
            ): number;
          }>('sea-fishing')?.soak(target, amount, kinds, from) ?? amount;
      if (amount <= 0) return 0;
      // However the harm comes (a blow, a spell, a field of fire), a rule against it holds.
      if (from && !from.is(target) && engine.forbidden('harm', from, target) !== undefined)
        return 0;
      if (from) engine.harmed(from, target);
      // Last, what the systems make of any harm, however it comes (a swamp dragon's barding takes its share).
      amount = Math.max(0, Math.round(engine.adjusted('harm', target, from, amount)));
      if (amount <= 0) return 0;
      // A rider does not flinch: the client has no such animation on a mount.
      if (!riding(target)) target.animate(...hurtAction(target));
      voice(target, 3);
      target.showDamage(amount, from);
      if (amount < target.hits) tire(target, amount);
      const before = target.hits;
      setHits(target, before - amount);
      const lost = before - target.hits;
      if (target.hits <= 0) {
        // What the blow took is known to the death's handlers while they run (killingBlow).
        killingBlows.set(target.serial, lost);
        try {
          kill(target, from);
        } finally {
          killingBlows.delete(target.serial);
        }
        return lost;
      }
      // From Mondain's Legacy, a spell's harm may give the hidden away: a chance in three, less under a ninja's Shadow (Time of Legends).
      if (spellDepth > 0 && target.hidden && engine.era.atLeast('ml')) {
        const shadow =
          use<{ shadow(who: Being): number }>('mastery-abilities')?.shadow(target) ?? 0;
        const chance = Math.min(33, 100 - shadow * 100);
        if (Math.floor(Math.random() * 100) < chance) {
          target.reveal();
          // And they may not hide again at once: twelve seconds, less a tenth of a second a point of Hiding.
          target.waitBeforeSkill(Math.max(0, 12 - target.skill('Hiding') / 10));
        }
      }
      target.disrupt();
      // From Stygian Abyss on what is worn may eat the harm, charge the soul or fuel a lust (game/items/sa-properties.ts), before a spell is looked at.
      saProperties()?.harmed(target, amount, kinds, from);
      // From Time of Legends fire harm drives a swarm off (game/items/tol-weapon-properties.ts).
      use<{ harmed(target: Being, kinds?: Partial<Record<ResistKind, number>>): void }>(
        'tol-weapon-properties',
      )?.harmed(target, kinds);
      engine.tellHurt(target, amount, from);
      return lost;
    }

    /**
     * Being hurt is tiring: a wound costs stamina by how much of what is left
     * it takes, less for those already winded, and nothing at all for a scratch.
     * Someone nearly spent loses less the worse hurt they are, so pain alone
     * never quite drops anyone. From High Seas' Publish 81 their armour
     * lessens it (_armour-revamp.ts).
     */
    function tire(target: Being, amount: number): void {
      if (!target.isPlayer || target.stamMax <= 0) return;
      const hits = Math.max(1, target.hits);
      let fatigue = amount * Math.floor(target.hitsMax / hits) * (target.stam / target.stamMax) - 5;
      const reduction = staminaLossReduction(target);
      if (reduction > 0) fatigue /= 1 + reduction;
      if (fatigue <= 0) return;
      const lost = Math.floor(
        target.stam - fatigue <= 10 ? fatigue * (target.hits / target.hitsMax) : fatigue,
      );
      if (lost <= 0) return;
      target.setStam(Math.max(0, target.stam - lost));
      recover(target);
    }

    // ---- death ------------------------------------------------------------

    /**
     * Notes on a body who killed its owner, for Forensic Evaluation:
     * whoever the owner last fought (attacked them or was
     * attacked by them), and nobody if they fought nobody; and whether the body
     * was a person's, for only of a person is it said who killed them.
     */
    function noteKiller(victim: Being, corpse: Thing): void {
      let last: { serial: number; name: string; at: number } | undefined;
      for (const list of [victim.quarrels.aggressors, victim.quarrels.aggressed]) {
        for (const [serial, quarrel] of list)
          if (!last || quarrel.at > last.at) last = { serial, name: quarrel.name, at: quarrel.at };
      }
      corpse.set('killer', last ? { serial: last.serial, name: last.name } : undefined);
      if (victim.bodyType === 'human') corpse.set('human', true);
    }

    // ---- who hurt whom, for the death's news ----------------------------------

    /** The harm each has done someone not yet dead (a pet's as its own), and their hits when last hurt. */
    const harmed = new Map<
      number,
      { by: Map<number, { name: string; player: boolean; harm: number }>; hits: number; at: number }
    >();
    /** The most kept of who hurt someone, the most harm first: a champion's or a boss's crowd is cut short. */
    const MOST_DAMAGERS = 25;
    /** Harm older than this, the one hurt not dying, is forgotten. */
    const HARM_KEPT_MS = 10 * 60_000;
    onHurt((who, by, amount) => {
      if (amount <= 0) return;
      const entry = harmed.get(who.serial) ?? { by: new Map(), hits: who.hitsMax, at: 0 };
      if (by && by.serial !== who.serial) {
        const one = entry.by.get(by.serial) ?? { name: by.name, player: by.isPlayer, harm: 0 };
        one.harm += amount;
        entry.by.set(by.serial, one);
      }
      entry.hits = who.hits;
      entry.at = Date.now();
      harmed.set(who.serial, entry);
    });
    every(60, () => {
      const old = Date.now() - HARM_KEPT_MS;
      for (const [serial, entry] of harmed)
        if (entry.at < old || !shard.being(serial)) harmed.delete(serial);
    });

    /** The creature groups a slayer knows a kind by ('undead', 'reptilian'...): what its group's super slayer slays. */
    const groupsOf = (kind: string): string[] =>
      kind
        ? SLAYER_GROUPS.filter((one) => one.super.kinds.includes(kind)).map((one) => one.group)
        : [];

    /** Someone at a death, for the news: who they are, what they are, and where (its regions). */
    const atDeath = (who: Being): Record<string, unknown> => ({
      ...engine.describe(who),
      ...(who.kind ? { kind: who.kind, groups: groupsOf(who.kind) } : {}),
      ...(who.isPlayer ? {} : { paragon: who.data['paragon'] === true, summoned: who.summoned }),
      regions: [...who.regions],
    });

    /**
     * Everyone who hurt the dead, the most harm first: the killing blow
     * counted as what was left of them when it fell.
     */
    function damagersOf(victim: Being, by: Being | undefined): Record<string, unknown>[] {
      const entry = harmed.get(victim.serial);
      harmed.delete(victim.serial);
      const tally = new Map(entry?.by ?? []);
      if (by && by.serial !== victim.serial) {
        const one = tally.get(by.serial) ?? { name: by.name, player: by.isPlayer, harm: 0 };
        tally.set(by.serial, {
          ...one,
          harm: one.harm + Math.max(0, entry?.hits ?? victim.hitsMax),
        });
      }
      return [...tally]
        .sort((a, b) => b[1].harm - a[1].harm)
        .slice(0, MOST_DAMAGERS)
        .map(([serial, one]) => {
          const owner = shard.being(serial)?.master;
          return {
            serial,
            name: one.name,
            player: one.player,
            harm: one.harm,
            ...(owner ? { owner: owner.serial } : {}),
          };
        });
    }

    function kill(victim: Being, by?: Being): void {
      if (victim.dead) return;
      voice(victim, 4);
      const owner = by?.master;
      engine.announce('mobile.death', {
        victim: atDeath(victim),
        killer: by ? atDeath(by) : null,
        // A pet's or a summoned creature's kill is its master's too.
        owner: owner ? engine.describe(owner) : null,
        damagers: damagersOf(victim, by),
        // What landed the killing blow: a weapon (or bare hands, or a creature's own), a spell, or null for anything else.
        blow: blows.at(-1) ?? null,
      });
      for (const other of engine.beingsNear(victim, SIGHT + 2))
        if (other.fighting?.is(victim)) stop(other);
      stop(victim);
      victim.setDead(true);
      victim.unhide();
      victim.disrupt();
      recovering.delete(victim.serial);
      swings.delete(victim.serial);
      ammoTold.delete(victim.serial);

      // A bonded pet does not die: it stays, a ghost, until it is brought back.
      if (use<{ bondedDeath(pet: Being): boolean }>('pets')?.bondedDeath(victim)) return;

      if (victim.summoned) {
        // What magic called up leaves nothing behind.
        engine.tellDied(victim, by, undefined);
        engine.sparkle({ map: victim.map, x: victim.x, y: victim.y, z: victim.z }, 0x3728, 0x1fe);
        lodged.delete(victim.serial);
        engine.remove(victim);
        return;
      }

      if (!victim.isPlayer) {
        // The body stays behind as a corpse for a while, with what the creature carried and any arrows it took with it.
        const loot: { graphic: number; amount: number; x: number; y: number }[] = [];
        // What it carried: what is left of its purse if anyone begged from it (game/skills/begging.ts), else what its kind carries.
        const gold = victim.natural?.gold;
        const purse = victim.data['purse'];
        const carried = typeof purse === 'number' ? purse : gold ? between(gold[0], gold[1]) : 0;
        if (carried > 0) loot.push({ graphic: GOLD, amount: carried, x: 60, y: 60 });
        for (const [ammo, count] of lodged.get(victim.serial) ?? [])
          loot.push({ graphic: ammo, amount: count, x: between(40, 100), y: between(50, 90) });
        lodged.delete(victim.serial);
        // It lies its time on the game's clock, over a restart too.
        const corpse = engine.layCarcass(victim, loot, mine.creatureCorpseSeconds);
        // What it was, for a taxidermist (game/items/taxidermy.ts), whether or not it has been carved.
        if (victim.kind) corpse.set('creature', victim.kind);
        // What a blade would have from the body is left with it, for whoever carves it (game/items/blade.ts).
        const carves = victim.natural?.carves;
        // And whose they were, for the hides of beasts that have their own sort.
        if (carves)
          corpse.set('carves', {
            ...carves,
            ...(victim.natural?.hideKind ? { hideKind: victim.natural.hideKind } : {}),
            // And what it was, for the meat of beasts that have their own (a rotworm's, game/items/blade.ts).
            ...(victim.kind ? { creature: victim.kind } : {}),
          });
        noteKiller(victim, corpse);
        engine.tellDied(victim, by, corpse);
        victim.showDeath(corpse);
        engine.remove(victim);
        return;
      }

      // A player becomes a ghost where they fell, and what they had lies in the corpse beside them.
      use<{ playerDied(victim: Being): void }>('law')?.playerDied(victim);
      victim.putBack();
      victim.closeBank();
      const corpses = use<Corpses>('corpses');
      const corpse = corpses?.layOut(victim, by);
      if (corpse) noteKiller(victim, corpse);
      engine.tellDied(victim, by, corpse);
      // Onlookers see the fall while they still know the living body; the one who died does not need showing.
      victim.showDeath(corpse);
      victim.setVitalsQuietly({ hits: 0, stam: 0, mana: 0 });
      victim.setWarMode(false, false);
      // A ghost of their own people: a human's, an elf's or a gargoyle's.
      victim.setBody(victim.ghostBody);
      corpses?.dressGhost(victim);
      victim.showDeathScreen();
      victim.redraw();
    }

    /**
     * Brings a dead player back to life where they stand: barely alive, rested,
     * and with no mana, as the game has always had it. Their things are still
     * wherever their corpse is.
     */
    function resurrect(who: Being): boolean {
      if (!who.dead || !who.isPlayer) return false;
      who.setDead(false);
      who.setBody();
      who.setVitalsQuietly({ stam: who.stamMax, mana: 0 });
      use<Corpses>('corpses')?.dressRisen(who);
      who.redraw();
      setHits(who, Math.min(who.hitsMax, mine.resurrectedHits));
      recover(who);
      engine.announce('player.resurrected', engine.describe(who));
      return true;
    }

    every(REGEN_CHECK, regenerate);

    // An archer finds the arrows they kept ten seconds after leaving war mode, or after killing another player.
    on('player.warmode', (data) => {
      const who = data['on'] === false ? shard.being(Number(data['serial'])) : undefined;
      if (who) after(10, () => recoverAmmo(who));
    });
    onDeath((victim, killer) => {
      if (victim.isPlayer && killer?.isPlayer && !killer.is(victim))
        after(10, () => recoverAmmo(killer));
      // They are found as the archer falls, into the pack and so with the body.
      if (victim.isPlayer) arrowsToBody(victim);
    });
    // Kept with the character while the archer is away: found when next they leave war mode.
    // The rest of what is kept of a player goes as they leave: their swing, their mending, when they were last told of an empty quiver.
    onLogout((who) => {
      swings.get(who.serial)?.cancel?.();
      swings.delete(who.serial);
      recovering.delete(who.serial);
      ammoTold.delete(who.serial);
    });

    // Whoever was fighting, or mending, when the scripts were last read was being timed by what has been taken down: they are picked up here.
    for (const who of shard.everyone()) {
      if (who.dead) continue;
      if (who.fighting) swingAfter(who, 0);
      if (who.hits < who.hitsMax || who.stam < who.stamMax || who.mana < who.manaMax) recover(who);
    }

    /** Harm of a kind, or of kinds by their share, as its maker means it: what the target resists of it is taken off before it lands. For spells, fields, poison and the like. */
    function harm(
      target: Being,
      amount: number,
      kinds: Partial<Record<ResistKind, number>>,
      from?: Being,
    ): void {
      if (amount <= 0) return;
      damage(target, rules().resisted(target, amount, kinds, from), from, kinds);
    }

    provide('combat', {
      /** While a death is being told: the hit points the blow that killed took (what was left of them); nothing for a death of no blow (a staff kill). */
      killingBlow: (victim: Being): number | undefined => killingBlows.get(victim.serial),
      asSpell,
      /** Whether the harm being dealt now is a spell's. */
      bySpell: () => spellDepth > 0,
      setHits,
      recover,
      canFight,
      attack,
      stop,
      absorbed,
      damage,
      harm,
      kill,
      resurrect,
      handsChanged,
      resetSwing,
      strikeAlso,
      counter,
      swingAt,
      arc,
      reachOf,
      /** Takes one arrow or bolt for a shot, from a quiver worn first and then anywhere in the pack; false, and the archer told, if there are none. */
      takeAmmo,
    });
  },
  {
    about:
      'Hit points, fighting hand to hand and with bows, death and resurrection, how fast people mend, and weapons and armour wearing out.',
    // Whoever is fighting or mending as the scripts are read is picked up at once, by the era's numbers: those are set up first.
    after: ['combat-rules'],
  },
);
