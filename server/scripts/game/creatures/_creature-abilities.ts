import type { Ability, Being, Creature, EraKey, ResistKind } from '@uojs/server/scripting';
import {
  anemia,
  bloodDisease,
  explosiveGoo,
  tailSwipe,
  viciousBite,
  webbing,
} from './_stygian-creatures.ts';
import {
  breathPoison,
  graspingClaw,
  lifeLeech,
  poisonBreath,
} from '../features/valley-of-eodon/_creatures.ts';
import { buffIcons } from '../combat/_buff-icons.ts';

/**
 * The library of what creatures do beyond swinging that many kinds share:
 * the special abilities and the area effects, each written once and known by
 * the game's own name for it ("DragonBreath", "AuraOfNausea": the names the
 * content's creatures list under `specialAbilities`), with the client's words
 * for it and what a pet pays in mana for it. Any creature's script may be
 * given one (`abilityFor`), and Time of Legends' animal training (Publish 97,
 * 27 April 2017; pet-training.ts) teaches the trainable ones to pets.
 *
 * Where the game had an ability before, it is the same one here: the
 * kepetch's Vicious Bite, the stone slith's Tail Swipe, the fire ant's
 * Explosive Goo, the bloodworm's Anemia, the rotworm's Blood Disease and
 * Navrey's Webbing (Stygian Abyss's, _stygian-creatures.ts), and Grasping
 * Claw, Life Leech and Poison Breath (the Valley of Eodon's,
 * game/features/valley-of-eodon/_creatures.ts). The others are written here:
 *
 * Special abilities, each tried one time in ten as its blow lands (unless
 * said), thirty seconds apart, for its mana:
 * - Angry Fire: 30 to 40 harm, three fifths physical and a fifth each fire
 *   and energy (1070823).
 * - Conductive Blast: half its foe's energy resistance gone (1070827, or
 *   1070828 again on one already hindered), for ten seconds, or from Time of
 *   Legends four ("Reduced pet special ability Conductive Blast duration from
 *   10 to 4 seconds", Publish 97); 1070829 as it returns.
 * - Dragon Breath: as it thinks, at its foe within twelve tiles in its
 *   sight, thirty to forty-five seconds apart: fire seen to fly, and a second
 *   later harm of a sixth of its own health (0.16 of its hit points, two
 *   hundred at most; a twentieth before Age of Shadows), all fire unless its
 *   kind breathes otherwise.
 * - Inferno: its foe's fire resistance 25 less for six seconds (1070833,
 *   1070834 after) and 46 to 79 fire.
 * - Lightning Force: a bolt, 15 to 20 energy.
 * - Mana Drain: as its blow lands or it is struck, 40 to 60 mana drawn from
 *   each of its foes within eight tiles to itself.
 * - Raging Breath: a breath that burns its foe ten fire a second for ten
 *   seconds (1070842; 1070841 if it was burning already; 1070843 as it ends).
 * - Repel: as it is struck, by a blow or a spell, the harm turned back on
 *   whoever dealt it, half of it, and none to itself (1070844). Done by the
 *   creature-abilities system, since it is the harm to the creature that is
 *   turned.
 * - Searing Wounds: its foe's wounds cauterized for ten seconds (1151177):
 *   what heals them heals half (1151178), the creature-abilities system's.
 * - Steal Life: the blow's harm again as energy, and a fifth of it mended to
 *   the creature every five seconds, five times.
 * - Venomous Bite (a pet with Poisoning): its foe and every other foe within
 *   three tiles poisoned by its Poisoning (1008097).
 * - Rune Corruption: from Mondain's Legacy on half of each of its foe's
 *   resistances (before it, each of them, up to seventy) gone for five
 *   seconds (1070846, or 1070845 again), shown as the rune beetle's
 *   corruption.
 * - Sticky Skin: as its blow lands or it is struck, its foe's swings thirty
 *   in a hundred slower for ten seconds (1153752).
 *
 * Area effects, each tried as it thinks with its foe within three tiles
 * (four for nausea), thirty seconds apart, on every foe within five tiles in
 * its sight; a wild creature pays no mana for one, a pet the effect's:
 * - Aura of Energy: 20 to 30 energy each (1072073).
 * - Aura of Nausea: forty to seventy seconds apart, everyone within four
 *   tiles nauseous for thirty seconds (1072068): their swings sixty in a
 *   hundred slower, sixty less to hit and to defend, five slower to cast.
 * - Essence of Disease: 20 to 30 poison each (1072074).
 * - Essence of Earth: 20 to 30 physical each (1072075).
 *
 * A creature's foes, for what reaches more than the one it fights: a wild
 * one's are the players and what serves them; a pet's are the wild and
 * whoever fights it or its master; never its master nor what serves them,
 * nor staff, nor one the rules forbid it to harm.
 *
 * Not a script itself (files that begin with an underscore are not read as
 * scripts): the creatures, and the pet-training and creature-abilities
 * systems, are made with this.
 */

/** Where an ability is from: what each is called and says in the client's words, what a pet pays, and how it is made. */
export interface LibraryAbility {
  /** The game's own name: "DragonBreath". */
  readonly key: string;
  readonly category: 'special' | 'area';
  /** The client's words for its name and what it does (the lore and training windows' own). */
  readonly cliloc: number;
  readonly description: number;
  /** The mana a pet pays for it from Time of Legends (Publish 97). */
  readonly mana: number;
  /** Whether animal training may teach it; the rest are only what some kinds have of their own. */
  readonly trainable: boolean;
  /** The era it is from, for a creature's own; what training teaches is Time of Legends'. */
  readonly since: EraKey;
  /** The names a kind's script gives the same thing ("fire breath" is a dragon's breath). */
  readonly names: readonly string[];
  /** The ability, at the mana it costs (its own, if not said). */
  make(options?: { mana?: number }): Ability;
}

interface Combat {
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<ResistKind, number>>,
    from?: Being,
  ): void;
}

const roll = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));
const here = (who: Being): boolean => !who.gone && !who.dead;

/** Harm from a creature, by its kinds, as a blow's is resisted. */
function harm(
  self: Being,
  target: Being,
  amount: number,
  kinds: Partial<Record<ResistKind, number>>,
): void {
  self.engine.harmed(self, target);
  const combat = self.engine.service<Combat>('combat');
  if (combat) combat.harm(target, amount, kinds, self);
  else target.damage(amount, self);
}

/**
 * Whether a creature may use an ability now: one time in `chance`, so many
 * seconds since the last, and the mana for it, which is taken.
 */
export function tries(
  self: Creature,
  name: string,
  mana: number,
  options: { chance?: number; seconds?: number } = {},
): boolean {
  const { chance = 0.1, seconds = 30 } = options;
  if (Math.random() >= chance || self.mana < mana || !self.ready(name, seconds)) return false;
  if (mana > 0) self.setMana(self.mana - mana);
  return true;
}

/** Whether someone is one of a creature's foes, for what reaches beyond the one it fights (see above). */
export function isFoeOf(self: Being, who: Being): boolean {
  if (who.is(self) || who.dead || who.isStaff || who.invulnerable) return false;
  if (self.engine.forbidden('harm', self, who) !== undefined) return false;
  const master = self.masterSerial;
  if (master === undefined) return who.isPlayer || who.master?.isPlayer === true;
  // A pet: never its master, nor what serves them.
  if (who.serial === master || who.masterSerial === master) return false;
  const theirs = who.fighting;
  if (theirs && (theirs.is(self) || theirs.serial === master)) return true;
  return !who.isPlayer && who.masterSerial === undefined;
}

/** A creature's foes within so many tiles, in its sight; the one it fights among them whatever else. */
export function foesAbout(self: Creature, range: number): Being[] {
  const target = self.target;
  return self
    .nearby(range)
    .filter(
      (who) => self.lineTo(who) && ((target !== undefined && who.is(target)) || isFoeOf(self, who)),
    );
}

// ---- the special abilities written here ----------------------------------------------------

function angryFire(mana = 30): Ability {
  return {
    name: 'angry fire',
    hit(self, target) {
      if (!tries(self, 'angry fire', mana)) return;
      harm(self, target, roll(30, 40), { physical: 60, fire: 20, energy: 20 });
      target.effect(0x3709, { speed: 10, duration: 30 });
      target.sound(0x208);
      target.tellCliloc(1070823); // The creature hits you with its Angry Fire.
    },
  };
}

/** Who has a lowered resistance on them, by the ability and serial: when it ends (the engine's seconds). */
const lowered = new Map<string, number>();
/** Lays a lowering of resistance on someone for a while under an ability's name, ended early by a fresh one. */
function lowerFor(
  target: Being,
  name: string,
  change: Partial<Record<ResistKind, number>>,
  seconds: number,
  back: () => void,
): void {
  const key = `${name} ${target.serial}`;
  target.setResistMod(name, change);
  const ends = target.engine.now() + seconds;
  lowered.set(key, ends);
  target.engine.later(seconds, () => {
    if (lowered.get(key) !== ends) return;
    lowered.delete(key);
    if (target.gone) return;
    target.setResistMod(name, undefined);
    back();
  });
}
const isLowered = (target: Being, name: string): boolean =>
  (lowered.get(`${name} ${target.serial}`) ?? 0) > target.engine.now();

function conductiveBlast(mana = 30): Ability {
  return {
    name: 'conductive blast',
    hit(self, target) {
      if (!tries(self, 'conductive blast', mana)) return;
      const again = isLowered(target, 'conductive blast');
      if (again) target.setResistMod('conductive blast', undefined);
      target.tellCliloc(
        again
          ? 1070828 // The creature continues to hinder your energy resistance!
          : 1070827, // The creature's attack has made you more susceptible to energy attacks!
      );
      target.effect(0x37b9, { speed: 10, duration: 5 });
      // From Time of Legends four seconds (Publish 97), ten before.
      const seconds = self.engine.era.atLeast('tol') ? 4 : 10;
      lowerFor(
        target,
        'conductive blast',
        { energy: -Math.trunc(target.resists.energy / 2) },
        seconds,
        () => target.tellCliloc(1070829), // Your resistance to energy attacks has returned.
      );
    },
  };
}

/**
 * A dragon's breath, as the game breathes it: at its foe within twelve tiles
 * in its sight, thirty to forty-five seconds apart (or as it says), for its
 * mana; a sixth of its own health in harm (a twentieth before Age of
 * Shadows), two hundred at most, of its kinds (all fire, if not said).
 */
export function dragonBreath(
  options: {
    mana?: number;
    kinds?: Partial<Record<ResistKind, number>>;
    scalar?: number;
    wait?: readonly [number, number];
    hue?: number;
  } = {},
): Ability {
  const { mana = 30, kinds = { fire: 100 }, wait = [30, 45] } = options;
  return {
    name: 'dragon breath',
    think(self, target) {
      if (self.distanceTo(target) > 12 || !self.lineTo(target) || self.mana < mana) return;
      if (self.engine.now() < Number(self.data['next dragon breath'] ?? 0)) return;
      self.data['next dragon breath'] = self.engine.now() + roll(wait[0], wait[1]);
      if (mana > 0) self.setMana(self.mana - mana);
      if (self.hidden) self.reveal();
      // Its anger sound: its kind's own where it says one, else counted from its first.
      const natural = self.natural;
      const anger =
        natural?.sounds?.anger ?? (natural?.sound !== undefined ? natural.sound + 1 : 0x16a);
      if (anger > 0) self.sound(anger);
      self.animate(12, 5);
      const scalar = options.scalar ?? (self.engine.era.atLeast('aos') ? 0.16 : 0.05);
      self.engine.later(1.3, () => {
        if (!here(self) || !here(target)) return;
        self.shoot(target, 0x36d4, { speed: 5 });
        self.sound(0x227);
        self.engine.later(1, () => {
          if (!here(target) || !here(self)) return;
          harm(self, target, Math.min(200, Math.trunc(self.hits * scalar)), kinds);
        });
      });
    },
  };
}

function inferno(mana = 30): Ability {
  return {
    name: 'inferno',
    hit(self, target) {
      if (!tries(self, 'inferno', mana)) return;
      if (isLowered(target, 'inferno')) target.setResistMod('inferno', undefined);
      target.tellCliloc(1070833); // The creature fans you with fire, reducing your resistance to fire attacks.
      self.engine.sparkle(target, 0x3709, 0x208);
      lowerFor(
        target,
        'inferno',
        { fire: -25 },
        6,
        () => target.tellCliloc(1070834), // Your resistance to fire attacks has returned.
      );
      harm(self, target, roll(46, 79), { fire: 100 });
    },
  };
}

function lightningForce(mana = 30): Ability {
  return {
    name: 'lightning force',
    hit(self, target) {
      if (!tries(self, 'lightning force', mana)) return;
      self.engine.bolt(target, 0x29);
      harm(self, target, roll(15, 20), { energy: 100 });
    },
  };
}

function manaDrainAbout(mana = 10): Ability {
  const drain = (self: Creature): void => {
    if (!tries(self, 'drains mana', mana)) return;
    for (const foe of foesAbout(self, 8)) {
      self.engine.harmed(self, foe);
      foe.effect(0x374a, { speed: 10, duration: 15 });
      foe.sound(0x231);
      foe.tell('You feel the mana drain out of you!');
      const taken = foe.drainMana(roll(40, 60));
      self.setMana(Math.min(self.manaMax, self.mana + taken));
    }
  };
  return {
    name: 'drains mana',
    hit(self) {
      drain(self);
    },
    hurt(self, by) {
      if (by && self.distanceTo(by) <= 1) drain(self);
    },
  };
}

const burning = new Map<number, number>();
function ragingBreath(mana = 30): Ability {
  return {
    name: 'raging breath',
    hit(self, target) {
      if (!tries(self, 'raging breath', mana)) return;
      const run = (burning.get(target.serial) ?? 0) + 1;
      target.tellCliloc(
        burning.has(target.serial)
          ? 1070841 // The creature's breath continues to burn you!
          : 1070842, // The creature's breath is burning you!
      );
      burning.set(target.serial, run);
      target.effect(0x3709, { speed: 10, duration: 30 });
      target.sound(520);
      let tick = 0;
      const burn = (): void => {
        if (burning.get(target.serial) !== run) return;
        if (++tick > 10 || !here(target)) {
          burning.delete(target.serial);
          if (!target.gone) target.tellCliloc(1070843); // The fiery breath dissipates.
          return;
        }
        target.effect(0x3709, { speed: 1, duration: 15 });
        harm(self, target, 10, { fire: 100 });
        self.engine.later(1, burn);
      };
      self.engine.later(1, burn);
    },
  };
}

/** Repel is the creature-abilities system's, which turns the harm: here it is only named, with its mana and chance. */
export const REPEL = { name: 'repel', mana: 30, chance: 0.1, seconds: 30 } as const;
const repel = (): Ability => ({ name: REPEL.name });

/** Who has seared wounds on them, by serial: until when (the engine's seconds). */
export const seared = new Map<number, number>();
/** Whether someone's wounds are cauterized: what heals them heals half. */
export const isSeared = (who: Being): boolean => (seared.get(who.serial) ?? 0) > who.engine.now();
function searingWounds(mana = 25): Ability {
  return {
    name: 'searing wounds',
    hit(self, target) {
      if (isSeared(target) || !tries(self, 'searing wounds', mana)) return;
      seared.set(target.serial, self.engine.now() + 10);
      target.effect(0x374a, { speed: 10, duration: 15 });
      target.tellCliloc(1151177); // The searing attack cauterizes the wound on impact.
    },
  };
}

function stealLife(mana = 30): Ability {
  return {
    name: 'steal life',
    hit(self, target, damage) {
      if (!tries(self, 'steal life', mana)) return;
      target.effect(0x374a, { speed: 1, duration: 15 });
      target.sound(0x1f9);
      harm(self, target, damage, { energy: 100 });
      let ticks = 0;
      const mend = (): void => {
        if (++ticks > 5 || !here(self)) return;
        if (here(target)) target.effect(0x374a, { speed: 10, duration: 15 });
        self.setHits(Math.min(self.hitsMax, self.hits + Math.trunc(damage / 5)));
        self.engine.later(5, mend);
      };
      self.engine.later(5, mend);
    },
  };
}

/**
 * The poison a creature's blows carry by its Poisoning, at least what its kind's carry: 0 lesser to 4 lethal.
 * By its skill it is regular poison at the least, greater above 65, deadly above 85 and lethal at 100; its
 * kind's is told from 1 (lesser) to 5 (lethal), as abilities tell theirs.
 */
export function hitPoisonOf(self: Being): number {
  const skill = self.skill('Poisoning');
  const trained = skill >= 100 ? 4 : skill > 85 ? 3 : skill > 65 ? 2 : 1;
  return Math.min(4, Math.max(trained, (self.natural?.poisonLevel ?? 0) - 1));
}

function venomousBite(mana = 30): Ability {
  return {
    name: 'venomous bite',
    hit(self, target) {
      if (self.skill('Poisoning') <= 0 || !tries(self, 'venomous bite', mana)) return;
      const level = hitPoisonOf(self);
      const bitten = [
        target,
        ...foesAbout(self, 3).filter((who) => !who.is(target) && isFoeOf(self, who)),
      ];
      target.sound(0xdd);
      target.effect(0x3728, { speed: 244, duration: 25 });
      for (const who of bitten) {
        who.tellCliloc(1008097, undefined, { affix: { text: self.name, before: true } }); // : poisoned you!
        who.poison(level, self);
      }
    },
  };
}

const corrupted = new Map<number, number>();
function runeCorruption(mana = 30): Ability {
  return {
    name: 'rune corruption',
    hit(self, target) {
      if (!tries(self, 'rune corruption', mana)) return;
      const again = (corrupted.get(target.serial) ?? 0) > self.engine.now();
      if (again) target.setResistMod('rune corruption', undefined);
      target.tellCliloc(
        again
          ? 1070845 // The creature continues to corrupt your armor!
          : 1070846, // The creature magically corrupts your armor!
      );
      const ml = self.engine.era.atLeast('ml');
      const resists = target.resists;
      const change: Partial<Record<ResistKind, number>> = {};
      for (const kind of ['physical', 'fire', 'cold', 'poison', 'energy'] as const) {
        const now = resists[kind];
        if (now > 0) change[kind] = -(ml ? Math.trunc(now / 2) : Math.min(70, now));
      }
      target.effect(0x37b9, { speed: 10, duration: 5 });
      const ends = self.engine.now() + 5;
      corrupted.set(target.serial, ends);
      target.setResistMod('rune corruption', change);
      // The rune beetle's corruption, from High Seas on: physical, cold, poison, energy and fire lost, counting down.
      buffIcons(target)?.show(target, 'rune beetle corruption', {
        seconds: 5,
        args: [change.physical, change.cold, change.poison, change.energy, change.fire].map((n) =>
          Math.abs(n ?? 0),
        ),
      });
      self.engine.later(5, () => {
        if (corrupted.get(target.serial) !== ends) return;
        corrupted.delete(target.serial);
        if (target.gone) return;
        target.setResistMod('rune corruption', undefined);
        buffIcons(target)?.hide(target, 'rune beetle corruption');
        target.tell('The corruption of your armor has worn off');
      });
    },
  };
}

/** Lays a property on someone for a while under a name ("laid sticky skin"), as spells lay theirs; a fresh one lasts from now. */
function layFor(who: Being, name: string, props: Record<string, number>, seconds: number): void {
  const key = `laid ${name}`;
  const ends = who.engine.now() + seconds;
  who.data[key] = { ...props, ends };
  who.engine.later(seconds, () => {
    const laid = who.data[key] as { ends?: number } | undefined;
    if (laid?.ends === ends) delete who.data[key];
  });
}
/** Whether something laid under a name is still on someone. */
export const isLaid = (who: Being, name: string): boolean =>
  (Number((who.data[`laid ${name}`] as { ends?: number } | undefined)?.ends) || 0) >
  who.engine.now();

function stickySkin(mana = 5): Ability {
  const stick = (self: Creature, foe: Being): void => {
    if (!tries(self, 'sticky skin', mana)) return;
    foe.tellCliloc(1153752); // Your attack speed has been slowed.
    layFor(foe, 'sticky skin', { swingSpeed: -30 }, 10);
  };
  return {
    name: 'sticky skin',
    hit(self, target) {
      stick(self, target);
    },
    hurt(self, by) {
      if (by && self.distanceTo(by) <= 1) stick(self, by);
    },
  };
}

// ---- the area effects written here ---------------------------------------------------------

/** An area effect: as it thinks with its foe in reach, thirty seconds apart (or as it says), on each foe about it; a pet pays its mana. */
function areaEffect(
  name: string,
  mana: number,
  each: (self: Creature, foe: Being) => void,
  options: { reach?: number; range?: number; seconds?: () => number; chance?: number } = {},
): Ability {
  const { reach = 3, range = 5, chance = 1 } = options;
  return {
    name,
    think(self, target) {
      if (self.distanceTo(target) > reach || !self.lineTo(target)) return;
      const pays = self.masterSerial !== undefined;
      if (pays && self.mana < mana) return;
      if (self.engine.now() < Number(self.data[`next ${name}`] ?? 0)) return;
      if (Math.random() >= chance) return;
      self.data[`next ${name}`] = self.engine.now() + (options.seconds?.() ?? 30);
      if (pays) self.setMana(self.mana - mana);
      for (const foe of foesAbout(self, range)) each(self, foe);
    },
  };
}

function auraOfEnergy(mana = 20): Ability {
  return areaEffect('aura of energy', mana, (self, foe) => {
    harm(self, foe, roll(20, 30), { energy: 100 });
    foe.tellCliloc(1072073, undefined, { affix: { text: self.name, before: true } }); // : The creature's aura of energy is damaging you!
    foe.effect(0x374a, { speed: 10, duration: 30 });
    foe.sound(0x51d);
  });
}

function essenceOfDisease(mana = 20): Ability {
  return areaEffect('essence of disease', mana, (self, foe) => {
    harm(self, foe, roll(20, 30), { poison: 100 });
    foe.tellCliloc(1072074, undefined, { affix: { text: self.name, before: true } }); // : The creature's essence of disease is damaging you!
    foe.effect(0x374a, { speed: 10, duration: 30 });
    foe.sound(0x476);
  });
}

function essenceOfEarth(mana = 20): Ability {
  return areaEffect('essence of earth', mana, (self, foe) => {
    harm(self, foe, roll(20, 30), { physical: 100 });
    foe.tellCliloc(1072075, undefined, { affix: { text: self.name, before: true } }); // : The creature's essence of earth is damaging you!
    foe.effect(0x374a, { speed: 10, duration: 30 });
    foe.sound(0x22c);
  });
}

function auraOfNausea(mana = 100): Ability {
  return areaEffect(
    'aura of nausea',
    mana,
    (self, foe) => {
      self.engine.harmed(self, foe);
      foe.animate(32, 5);
      foe.tellCliloc(1072068); // Your enemy's putrid presence envelops you, overwhelming you with nausea.
      layFor(
        foe,
        'aura of nausea',
        { swingSpeed: -60, hitChance: -60, defendChance: -60, castSpeed: -5 },
        30,
      );
      // From High Seas on, the client's icon for it, counting down: swings, hits and defence 60 worse, casting 5 slower.
      buffIcons(foe)?.show(foe, 'aura of nausea', { seconds: 30, args: [60, 60, 60, 5] });
    },
    { reach: 4, range: 4, seconds: () => 40 + Math.random() * 30 },
  );
}

// ---- the library ------------------------------------------------------------------------------

const entry = (
  key: string,
  category: LibraryAbility['category'],
  cliloc: number,
  description: number,
  mana: number,
  make: (mana?: number) => Ability,
  more: { trainable?: boolean; since?: EraKey; names?: readonly string[] } = {},
): LibraryAbility => ({
  key,
  category,
  cliloc,
  description,
  mana,
  trainable: more.trainable ?? true,
  since: more.since ?? 'tol',
  names: more.names ?? [],
  make: (options = {}) => make(options.mana),
});

/** The existing abilities taken as they are, which set their own mana: a pet pays the same. */
const asIs = (make: () => Ability) => (): Ability => make();

/**
 * Every ability in the library, in the order the training window lists them
 * (the game's own), the trainable first and then those only some kinds have.
 */
export const CREATURE_ABILITIES: readonly LibraryAbility[] = [
  entry('AngryFire', 'special', 1157412, 1157413, 30, angryFire),
  entry('ConductiveBlast', 'special', 1157406, 1157407, 30, conductiveBlast),
  entry(
    'DragonBreath',
    'special',
    1157414,
    1157415,
    30,
    (mana) => dragonBreath({ mana: mana ?? 30 }),
    {
      names: ['fire breath', 'dragon breath'],
    },
  ),
  entry('GraspingClaw', 'special', 1157400, 1157401, 30, asIs(graspingClaw), {
    names: ['grasping claw'],
  }),
  entry('Inferno', 'special', 1157416, 1157417, 30, inferno),
  entry('LightningForce', 'special', 1157408, 1157409, 30, lightningForce),
  entry('ManaDrain', 'special', 1157432, 1157433, 30, manaDrainAbout, { names: ['drains mana'] }),
  entry('RagingBreath', 'special', 1157404, 1157405, 30, ragingBreath),
  entry('Repel', 'special', 1157434, 1157435, 30, repel),
  entry('SearingWounds', 'special', 1157422, 1157423, 25, searingWounds),
  entry('StealLife', 'special', 1157410, 1157411, 30, stealLife),
  entry('VenomousBite', 'special', 1157430, 1157431, 30, venomousBite),
  entry('ViciousBite', 'special', 1157420, 1157421, 20, asIs(viciousBite), {
    since: 'sa',
    names: ['vicious bite'],
  }),
  entry('RuneCorruption', 'special', 1157398, 1157399, 30, runeCorruption),
  entry('LifeLeech', 'special', 1157424, 1157425, 5, asIs(lifeLeech), { names: ['life leech'] }),
  entry('StickySkin', 'special', 1157426, 1157427, 5, stickySkin),
  entry('TailSwipe', 'special', 1157428, 1157429, 30, asIs(tailSwipe), {
    since: 'sa',
    names: ['tail swipe'],
  }),
  entry('AuraOfEnergy', 'area', 1157459, 1157460, 20, auraOfEnergy),
  entry('AuraOfNausea', 'area', 1157467, 1157468, 100, auraOfNausea),
  entry('EssenceOfDisease', 'area', 1157469, 1157470, 20, essenceOfDisease),
  entry('EssenceOfEarth', 'area', 1157465, 1157466, 20, essenceOfEarth),
  entry('ExplosiveGoo', 'area', 1157463, 1157464, 30, asIs(explosiveGoo), {
    since: 'sa',
    names: ['explosive goo'],
  }),
  entry('PoisonBreath', 'area', 1157475, 1157476, 50, asIs(poisonBreath), {
    names: ['poison breath'],
  }),
  // Only what some kinds have of their own, never taught.
  entry('Anemia', 'special', 1153797, 0, 0, asIs(anemia), {
    trainable: false,
    since: 'sa',
    names: ['anemia'],
  }),
  entry('BloodDisease', 'special', 1153798, 0, 0, asIs(bloodDisease), {
    trainable: false,
    since: 'sa',
    names: ['blood disease'],
  }),
  entry('Webbing', 'special', 1153789, 0, 0, asIs(webbing), {
    trainable: false,
    since: 'sa',
    names: ['webbing'],
  }),
];

const BY_KEY = new Map(CREATURE_ABILITIES.map((one) => [one.key, one]));
const BY_NAME = new Map(CREATURE_ABILITIES.flatMap((one) => one.names.map((name) => [name, one])));

/** An ability of the library by the game's name for it ("DragonBreath"), if it has one. */
export const libraryAbility = (key: string): LibraryAbility | undefined => BY_KEY.get(key);
/** The library's entry for what a kind's script calls one of its abilities ("fire breath"), if it is one. */
export const libraryAbilityNamed = (name: string): LibraryAbility | undefined => BY_NAME.get(name);
/** An ability of the library made for a creature, at its own mana or so much. */
export function abilityFor(key: string, options: { mana?: number } = {}): Ability | undefined {
  return BY_KEY.get(key)?.make(options);
}

export { breathPoison };
