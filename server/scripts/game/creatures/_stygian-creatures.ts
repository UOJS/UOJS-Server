import type { Ability, Being, Creature, ResistKind, Stat } from '@uojs/server/scripting';
import { sayCliloc } from '../people/_people.ts';
import { buffIcons } from '../combat/_buff-icons.ts';

/**
 * What Stygian Abyss's creatures do beyond swinging, as the game had them
 * (their words are the expansion's own, 1111641 to 1112554; UOGuide's
 * accounts of each creature say what each does):
 *
 * - The kepetch's vicious bite: a festering wound, 5 at once and 5 more each
 *   twenty seconds after, to 50 a time (UOGuide: "5 hit points at first then
 *   a cumulative 5 extra hit points every twenty seconds up to 50").
 * - The bloodworm's anemia: biting, or bitten, it drains its foe's blood to
 *   mend itself 50 to 70 (repulsed by blood already diseased), and one time
 *   in four leaves them anemic for a minute: a third of each stat gone and
 *   stamina bleeding away. It also mends itself wholly from a corpse beside
 *   it (its script).
 * - The rotworm's blood disease: one time in four its bite sickens, 10 to 20
 *   poison every two seconds, seven times.
 * - The tail swipe of the stone slith and the high plains boura: stunned
 *   three seconds, or left confused, twenty dexterity and intelligence gone
 *   for five.
 * - The fire ant's explosive goo: everyone about it within five tiles
 *   bursts into flame, 30 to 40 fire.
 * - The ambush of the trapdoor spider and the kepetch ambusher: out of a
 *   fight, now and then it hides (one think in twenty; one in ten when
 *   badly hurt; seldom when poisoned), and is seen again as it is hurt or
 *   takes to a fight: its foe surprised.
 * - The raptor calls other raptors: two fight beside it while it fights,
 *   and are gone when it is done.
 *
 * Each is tried, as a creature's special abilities are, one time in ten as
 * a blow lands (or as it thinks, for the goo), thirty seconds apart, with
 * the mana it costs (the bite and the goo 20 and 30, the tail swipe 30).
 * Navrey's webbing (`webbing`) is thrown the same way and kept by the
 * Underworld (game/features/underworld/index.ts). The tangling roots' snare is the
 * stygian-creatures system's, since it is
 * done to those who come near.
 *
 * Not a script itself (files that begin with an underscore are not read as
 * scripts): the creatures of Ter Mur are made with this.
 */

interface Combat {
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<ResistKind, number>>,
    from?: Being,
  ): void;
}
interface Afflictions {
  curse(
    who: Being,
    stats: readonly Stat[],
    offsets: number | Readonly<Partial<Record<Stat, number>>>,
    seconds: number,
  ): boolean;
  paralyze(who: Being, seconds: number): void;
}

const roll = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));
const CHANCE = 0.1;
const COOLDOWN = 30;

/** Whether a creature may try one of its abilities now: one time in ten, thirty seconds since the last, and the mana for it (taken). */
function tries(self: Creature, name: string, mana = 0): boolean {
  if (Math.random() >= CHANCE || self.mana < mana || !self.ready(name, COOLDOWN)) return false;
  if (mana > 0) self.setMana(self.mana - mana);
  return true;
}
function harm(
  self: Being,
  target: Being,
  amount: number,
  kinds: Partial<Record<ResistKind, number>>,
): void {
  const combat = self.engine.service<Combat>('combat');
  if (combat) combat.harm(target, amount, kinds, self);
  else target.damage(amount, self);
}
/** Whether someone is still there to be hurt. */
const here = (who: Being): boolean => !who.gone && !who.dead;

// ---- the kepetch's vicious bite ----

const festering = new Set<number>();
export function viciousBite(): Ability {
  return {
    name: 'vicious bite',
    hit(self, target) {
      if (festering.has(target.serial) || !tries(self, 'vicious bite', 20)) return;
      festering.add(target.serial);
      target.effect(0x37cc, { speed: 1, duration: 40 });
      let tick = 1;
      const fester = (): void => {
        if (!here(target)) return void festering.delete(target.serial);
        target.damage(tick * 5, self.gone ? undefined : self);
        target.tellCliloc(1112473); // Your vicious wound is festering!
        if (tick >= 10) return void festering.delete(target.serial);
        tick++;
        self.engine.later(20, fester);
      };
      fester();
    },
  };
}

// ---- the bloodworm's anemia ----

const anemic = new Set<number>();
function drainBlood(self: Creature, victim: Being): void {
  if (anemic.has(victim.serial)) {
    sayCliloc(victim, 1111668); // * The creature is repulsed by your diseased blood. *
  } else {
    sayCliloc(victim, 1111698); // *The creature drains some of your blood to replenish its health.*
    self.setHits(Math.min(self.hitsMax, self.hits + roll(50, 70)));
  }
  if (anemic.has(victim.serial) || self.distanceTo(victim) > 1 || Math.random() >= 0.25) return;
  anemic.add(victim.serial);
  victim.tellCliloc(1111669); // The creature's attack weakens you. You have become anemic.
  victim.sound(0x1ed);
  victim.effect(0x373a, { speed: 1, duration: 15 });
  const raw = victim.rawStats;
  const drained = {
    str: Math.floor(raw.str / 3),
    dex: Math.floor(raw.dex / 3),
    int: Math.floor(raw.int / 3),
  };
  victim.engine
    .service<Afflictions>('afflictions')
    ?.curse(victim, ['str', 'dex', 'int'], drained, 60);
  // From High Seas on, the client's Bloodworm Anemia icon for the minute: the strength, dexterity and intelligence drained.
  buffIcons(victim)?.show(victim, 'bloodworm anemia', {
    seconds: 60,
    args: [drained.str, drained.dex, drained.int],
  });
  let left = 30;
  const bleed = (): void => {
    if (!here(victim) || --left <= 0) {
      anemic.delete(victim.serial);
      if (!victim.gone) {
        buffIcons(victim)?.hide(victim, 'bloodworm anemia');
        victim.tellCliloc(1111670); // You recover from your anemia.
      }
      return;
    }
    if (victim.stam >= 2) victim.setStam(Math.max(0, victim.stam - roll(2, 5)));
    victim.engine.later(2, bleed);
  };
  victim.engine.later(2, bleed);
}
export function anemia(): Ability {
  return {
    name: 'anemia',
    hit(self, target) {
      if (tries(self, 'anemia')) drainBlood(self, target);
    },
    hurt(self, by) {
      if (by && !by.dead && self.distanceTo(by) <= 1 && tries(self, 'anemia')) drainBlood(self, by);
    },
  };
}

// ---- the rotworm's blood disease ----

const diseased = new Set<number>();
export function bloodDisease(): Ability {
  return {
    name: 'blood disease',
    hit(self, target) {
      if (diseased.has(target.serial) || self.distanceTo(target) > 1) return;
      if (!tries(self, 'blood disease') || Math.random() >= 0.25) return;
      diseased.add(target.serial);
      target.tellCliloc(1111672, undefined, { hue: 0x25 }); // The rotworm has infected you with blood disease!!
      target.sound(0x213);
      target.effect(0x373a, { speed: 1, duration: 15 });
      // From High Seas on, the client's Rotworm Blood Disease icon while it lasts: seven bouts two seconds apart.
      buffIcons(target)?.show(target, 'rotworm blood disease', { seconds: 16 });
      let count = 0;
      const sicken = (): void => {
        count++;
        if (!here(target) || count > 7) {
          diseased.delete(target.serial);
          if (!target.gone) {
            buffIcons(target)?.hide(target, 'rotworm blood disease');
            target.tellCliloc(1111673); // You no longer feel sick.
          }
          return;
        }
        harm(self, target, roll(10, 20), { poison: 100 });
        self.engine.later(2, sicken);
      };
      self.engine.later(2, sicken);
    },
  };
}

// ---- the tail swipe ----

export function tailSwipe(): Ability {
  return {
    name: 'tail swipe',
    hit(self, target) {
      if (!tries(self, 'tail swipe', 30)) return;
      target.sound(0x204);
      target.effect(0x376a, { speed: 6, duration: 1 });
      const afflictions = self.engine.service<Afflictions>('afflictions');
      if (Math.random() < 0.5) {
        target.tellCliloc(1112554); // You're stunned as the creature's tail knocks the wind out of you.
        self.engine.later(0, () => here(target) && target.paralyze(3));
      } else {
        target.tellCliloc(1112555); // You're left confused as the creature's tail catches you right in the face!
        afflictions?.curse(target, ['dex', 'int'], 20, 5);
      }
    },
  };
}

// ---- the fire ant's explosive goo ----

export function explosiveGoo(): Ability {
  return {
    name: 'explosive goo',
    think(self) {
      if (!tries(self, 'explosive goo', 30)) return;
      self.effect(0x3709, { speed: 10, duration: 15 });
      self.sound(0x348);
      self.engine.later(1, () => {
        if (self.gone || self.dead) return;
        for (const foe of self.engine.beingsNear(self, 5)) {
          const player = foe.isPlayer ? foe : foe.master?.isPlayer ? foe.master : undefined;
          if (!player || foe.dead || foe.isStaff || foe.is(self)) continue;
          self.engine.later(Math.random(), () => {
            if (!here(foe) || self.gone) return;
            self.engine.sparkle({ map: foe.map, x: foe.x, y: foe.y, z: foe.z }, 0x3728, 0);
            harm(self, foe, roll(30, 40), { fire: 100 });
            foe.tellCliloc(1112366); // The flammable goo covering you bursts into flame!
          });
        }
      });
    },
  };
}

// ---- the ambush ----

/** Hides now and then out of a fight; seen again as it is hurt or takes to one. */
export function ambush(): Ability {
  return {
    name: 'ambush',
    think(self) {
      if (self.hidden) self.reveal();
    },
    hurt(self) {
      if (self.hidden) self.reveal();
    },
  };
}
/** Out of a fight, as it thinks: whether it hides now. */
export function ambushThink(self: Creature): void {
  if (self.hidden || self.dead || self.target) return;
  const chance = self.poisoned ? 0.01 : self.hits < 20 ? 0.1 : 0.05;
  if (Math.random() < chance) self.hide();
}

// ---- the raptor's call ----

/** The raptors called to each raptor's side, by its serial; and those called, who call none. */
const called = new Map<number, Creature[]>();
/** The raptors that called, by serial: any gone without dying (taken away, deleted) are forgotten as another calls. */
const calling = new Map<number, Being>();
const callers = new Set<number>();
/** The raptors watched until they are done fighting, so that their friends go with it. */
const watching = new Set<number>();
export function callsRaptors(kind = 'raptor', most = 2): Ability {
  const dismiss = (self: Being): void => {
    for (const one of called.get(self.serial) ?? []) {
      if (!one.gone && !one.dead) one.remove();
      callers.delete(one.serial);
    }
    called.delete(self.serial);
    calling.delete(self.serial);
    watching.delete(self.serial);
  };
  const sweep = (): void => {
    for (const one of [...calling.values()]) if (one.gone || one.dead) dismiss(one);
  };
  return {
    name: 'calls raptors',
    think(self, target) {
      if (callers.has(self.serial) || !self.ready('calls raptors', 30)) return;
      sweep();
      calling.set(self.serial, self);
      const mine = (called.get(self.serial) ?? []).filter((one) => !one.gone && !one.dead);
      for (const friend of self.spawn(kind, {
        count: Math.max(0, most - mine.length),
        passing: true,
      })) {
        callers.add(friend.serial);
        mine.push(friend);
        friend.attack(target);
      }
      called.set(self.serial, mine);
      // Gone again once it is no longer fighting.
      if (watching.has(self.serial)) return;
      watching.add(self.serial);
      const check = (): void => {
        if (self.gone || self.dead || !self.target) return dismiss(self);
        self.after(30, check);
      };
      self.after(30, check);
    },
    death(self) {
      dismiss(self);
    },
  };
}

// ---- the bloodworm's feeding ----

/** The bones a corpse becomes, the first of nine. */
const FIRST_BONES = 0xeca;
/** As it thinks, hurt: once a second, one time in four, it drains a corpse beside it to bones, and is whole again. */
export function mendFromCorpse(self: Creature): void {
  if (self.hits >= self.hitsMax || self.dead || !self.ready('feed', 1) || Math.random() >= 0.25)
    return;
  const corpse = self.engine
    .thingsNear(self, 1)
    .find(
      (thing) =>
        thing.graphic === 0x2006 &&
        thing.container === undefined &&
        thing.kind !== 'tomb gargoyle corpse',
    );
  if (!corpse) return;
  self.engine.turnToBones(corpse, FIRST_BONES + Math.floor(Math.random() * 9));
  self.setHits(self.hitsMax);
  sayCliloc(self, 1111699); // * The creature drains blood from a nearby corpse to heal itself. *
}

/**
 * Navrey's webbing: as one of her blows lands, or she is struck, one time
 * in ten (thirty seconds apart, no mana), she throws a web over someone
 * about her (within twelve tiles: a player or another's pet), which the
 * Underworld keeps (game/features/underworld/index.ts): it holds them ten seconds, and whoever
 * else steps on it, with the client's Webbing icon from High Seas on.
 */
export function webbing(): Ability {
  const throwWeb = (self: Creature): void => {
    if (!tries(self, 'webbing')) return;
    const about = self
      .nearby(12)
      .filter(
        (one) =>
          !one.dead &&
          !one.is(self) &&
          (one.isPlayer || one.masterSerial !== undefined) &&
          !one.isStaff,
      );
    const target = about[Math.floor(Math.random() * about.length)];
    if (!target) return;
    self.engine.service<{ web(by: Being, target: Being): void }>('underworld')?.web(self, target);
  };
  return {
    name: 'webbing',
    hit(self) {
      throwWeb(self);
    },
    hurt(self) {
      throwWeb(self);
    },
  };
}
