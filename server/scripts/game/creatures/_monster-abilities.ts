import type { Ability, Being, Creature, EraKey, ResistKind } from '@uojs/server/scripting';
import { abilityFor, foesAbout } from './_creature-abilities.ts';
import { howlOfCacophony } from './named/_peerless.ts';

/**
 * The abilities creatures had of their own in the eras before Time of
 * Legends, long before pets could be trained in them: each given here to the
 * creatures that had it, from the era it is known to be in the game. Where the library of creatures' abilities
 * (_creature-abilities.ts, shared with Time of Legends' pet training) has
 * one, it is that one (`library`); the rest are written here, as small
 * abilities any creature's script may be given.
 *
 * How each is dated: by the client's own words for it, which were numbered
 * as they were written, and by the client's buff icons. The words of Rage
 * (1070824 to 1070826), Angry Fire (1070823), Poison Spit (1070821),
 * Conductive Blast (1070827 to 1070829), Cold Wind (1070830 to 1070832),
 * Grasping Claw (1070836 to 1070838), Repel (1070844), Rune Corruption
 * (1070845, 1070846), Life Leech (1070847 to 1070849), Flurry Force (1070850,
 * 1070851) and Colossal Blow (1070695, 1070696) are Samurai Empire's, written
 * among its Tokuno creatures' (the Age of Shadows disc's words end at
 * 1062000); the Aura of Nausea's and the Howl of Cacophony's (1072068,
 * 1072069), the Essence of Disease's and the aura of energy's (1072073,
 * 1072074) Mondain's Legacy's; Colossal Rage's (1113587) Stygian Abyss's;
 * Searing Wounds' (1151177) and Sticky Skin's (1153752) High Seas'. The
 * auras of cold and of heat speak words of before Age of Shadows ("The
 * intense cold is damaging you!", 1008111, beside 1008112's heat and the
 * factions' silver, 1008113: on the Age of Shadows disc, so of Lord
 * Blackthorn's Revenge's years). So each is its creature's from the later of
 * the creature's era and its words' era. Webbing is Stygian Abyss's, with
 * the spider's webs that came with Navrey (game/features/underworld/index.ts); Poison Breath has
 * no words of its own, and its only ones (1157475) are Time of Legends' pet
 * training's, so it is given from Time of Legends. The buff icons of Rage, Webbing, True Fear, the Aura of Nausea and the rest
 * (0x452 to 0x45C) put them all in the game by High Seas' years.
 *
 * Written here, each tried as the game tries a creature's special ability
 * (one time in ten, thirty seconds apart) unless said:
 *
 * - Rage: as its blow lands, two harm a second for five seconds (1070826; a
 *   fresh rage on one already raged at, 1070825), and 1070824 as it subsides.
 * - Flurry Force: as its blow lands, fifteen in a hundred of its foe's
 *   physical resistance gone for ten seconds (1070850, or 1070851 again);
 *   1070838 as it returns (the physical resistance's words, not the
 *   energy resistance's 1070829).
 * - Poison Spit: struck, by a blow or a spell, from within ten tiles in its
 *   sight, it spits at whoever did it, who is poisoned a second later as its
 *   blows poison, or with regular poison (1070821).
 * - Cold Wind (a weapon move of the lady of the snow's, four swings in ten,
 *   20 mana): the blow half as hard again, and an icy wind about its foe, 14
 *   cold a second for five seconds (1070832, 1070831 afresh, 1070830 after).
 * - Colossal Blow: three blows in ten that land, ten seconds apart: its foe
 *   struck again and stunned five seconds (1070696), then out of the fight
 *   and themselves again (1070695).
 * - Colossal Rage: struck from beside it, half the time, fifteen seconds
 *   apart, by one with a third of their health or more: it goes into a
 *   frenzied rage for ten seconds (1113587), red (1157), its stamina whole,
 *   and a third of its blows meanwhile are colossal blows.
 * - The auras of cold and heat: as it thinks, fight or no, four times in ten,
 *   five seconds apart, everyone it may harm about it in its sight takes
 *   cold (fifteen, within two tiles: 1008111) or heat (seven, within five:
 *   1008112). Each aura reaches as far as its own range says, not ten tiles
 *   for every one.
 * - The Howl of Cacophony, as the peerless howl (game/creatures/named/_peerless.ts).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

interface Combat {
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<ResistKind, number>>,
    from?: Being,
  ): void;
}

const here = (who: Being): boolean => !who.gone && !who.dead;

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

/** Whether a creature may use an ability now: so often, so many seconds since the last, and the mana for it (taken). */
function tries(
  self: Creature,
  name: string,
  options: { chance?: number; seconds?: number; mana?: number } = {},
): boolean {
  const { chance = 0.1, seconds = 30, mana = 0 } = options;
  if (Math.random() >= chance || self.mana < mana || !self.ready(name, seconds)) return false;
  if (mana > 0) self.setMana(self.mana - mana);
  return true;
}

/** Whoever a creature may harm: players and what serves them, not staff, not one the rules forbid. */
const mayHarm = (self: Being, who: Being): boolean =>
  !who.is(self) &&
  !who.dead &&
  !who.isStaff &&
  !who.invulnerable &&
  (who.isPlayer || who.masterSerial !== undefined || who.summoned) &&
  self.engine.forbidden('harm', self, who) === undefined;

/**
 * An ability that works only from an era on: before it the creature has it
 * in name and it does nothing. Its name is kept, so that what is said of the
 * creature's abilities names it.
 */
export function fromEra(era: EraKey, ability: Ability): Ability {
  const on = (self: Creature): boolean => self.engine.era.atLeast(era);
  return {
    name: ability.name,
    ...(ability.poisonLevel !== undefined ? { poisonLevel: ability.poisonLevel } : {}),
    ...(ability.think
      ? { think: (self, target) => on(self) && ability.think?.(self, target) }
      : {}),
    ...(ability.hit
      ? {
          hit: (self, target, damage) =>
            on(self) ? ability.hit?.(self, target, damage) : undefined,
        }
      : {}),
    ...(ability.hurt
      ? { hurt: (self, by, amount) => on(self) && ability.hurt?.(self, by, amount) }
      : {}),
    ...(ability.death
      ? { death: (self, killer) => on(self) && ability.death?.(self, killer) }
      : {}),
  };
}

/** One of the shared library's abilities, by the game's name for it ("AngryFire"). */
export function library(key: string): Ability {
  const made = abilityFor(key);
  if (!made) throw new Error(`the library of creatures' abilities has no ${key}`);
  return made;
}

// ---- Rage ----

const raging = new Map<number, number>();
export function rage(): Ability {
  return {
    name: 'rage',
    hit(self, target) {
      if (!tries(self, 'rage')) return;
      const run = (raging.get(target.serial) ?? 0) + 1;
      target.tellCliloc(
        raging.has(target.serial)
          ? 1070825 // The creature continues to rage!
          : 1070826, // The creature goes into a rage, inflicting heavy damage!
      );
      raging.set(target.serial, run);
      let ticks = 0;
      const drain = (): void => {
        if (raging.get(target.serial) !== run) return;
        if (!here(target)) return void raging.delete(target.serial);
        target.damage(2, self.gone ? undefined : self);
        if (++ticks >= 5) {
          raging.delete(target.serial);
          if (!target.gone) target.tellCliloc(1070824); // The creature's rage subsides.
          return;
        }
        self.engine.later(1, drain);
      };
      self.engine.later(1, drain);
    },
  };
}

// ---- Flurry Force ----

const flurried = new Map<number, number>();
export function flurryForce(): Ability {
  return {
    name: 'flurry force',
    hit(self, target) {
      if (!tries(self, 'flurry force')) return;
      const again = flurried.has(target.serial);
      if (again) target.setResistMod('flurry force', undefined);
      target.tellCliloc(
        again
          ? 1070851 // The creature lands another blow in your weakened state.
          : 1070850, // The creature's flurry of twigs has made you more susceptible to physical attacks!
      );
      target.setResistMod('flurry force', {
        physical: -Math.trunc((target.resists.physical * 15) / 100),
      });
      target.effect(0x37b9, { speed: 10, duration: 5 });
      const ends = self.engine.now() + 10;
      flurried.set(target.serial, ends);
      self.engine.later(10, () => {
        if (flurried.get(target.serial) !== ends) return;
        flurried.delete(target.serial);
        if (target.gone) return;
        target.setResistMod('flurry force', undefined);
        target.tellCliloc(1070838); // Your resistance to physical attacks has returned.
      });
    },
  };
}

// ---- Poison Spit ----

export function poisonSpit(): Ability {
  return {
    name: 'poison spit',
    hurt(self, by) {
      if (!by || !here(by) || by.map !== self.map || self.distanceTo(by) > 10) return;
      if (!self.lineTo(by) || !mayHarm(self, by) || !tries(self, 'poison spit')) return;
      self.shoot(by, 0x36d4, { speed: 5 });
      self.engine.later(1, () => {
        if (!here(by) || !here(self)) return;
        self.engine.harmed(self, by);
        // Its blows' poison (1 lesser to 5 lethal), or a regular poison.
        const carried = self.natural?.poisonLevel;
        by.poison(carried !== undefined ? Math.max(0, carried - 1) : 1, self);
        by.tellCliloc(1070821, undefined, { args: self.name }); // ~1_CREATURE~ spits a poisonous substance at you!
      });
    },
  };
}

// ---- Cold Wind ----

const winds = new Map<number, number>();
/**
 * The icy wind itself, about someone: 14 cold a second for five seconds
 * (1070832; 1070831 if one blew already, which it takes the place of;
 * 1070830 as it dies away). The lady of the snow's, below, and a trained
 * pet's Cold Wind move of Time of Legends (game/combat/weapon-abilities.ts).
 */
export function icyWind(self: Being, target: Being): void {
  const run = (winds.get(target.serial) ?? 0) + 1;
  target.tellCliloc(
    winds.has(target.serial)
      ? 1070831 // The freezing wind continues to blow!
      : 1070832, // An icy wind surrounds you, freezing your lungs as you breathe!
  );
  winds.set(target.serial, run);
  let ticks = 0;
  const blow = (): void => {
    if (winds.get(target.serial) !== run) return;
    if (!here(target)) return void winds.delete(target.serial);
    harm(self, target, 14, { cold: 100 });
    target.effect(0x374a, { speed: 1, duration: 15 });
    if (++ticks >= 5) {
      winds.delete(target.serial);
      if (!target.gone) target.tellCliloc(1070830); // The icy wind dissipates.
      return;
    }
    self.engine.later(1, blow);
  };
  self.engine.later(1, blow);
}

export function coldWind(): Ability {
  return {
    name: 'cold wind',
    hit(self, target, damage) {
      // A weapon move of its own: readied four swings in ten, for 20 mana.
      if (!tries(self, 'cold wind', { chance: 0.4, seconds: 0, mana: 20 })) return;
      icyWind(self, target);
      return Math.trunc(damage * 1.5);
    },
  };
}

// ---- Colossal Blow ----

/** The stunning blow itself: struck again, stunned five seconds, and out of the fight. */
export function colossalBlowOn(self: Creature, target: Being, damage: number): void {
  if (!here(target)) return;
  // Knocked staggering.
  target.animate(21, 6);
  self.sound(0xee);
  target.tellCliloc(1070696, target); // You have been stunned by a colossal blow!
  if (damage > 0) harm(self, target, damage, self.natural?.damageTypes ?? { physical: 100 });
  if (!here(target)) return;
  // Stunned five seconds from the last such blow: one that lands meanwhile holds them on.
  const blows = Number(target.data['colossal blows'] ?? 0) + 1;
  target.data['colossal blows'] = blows;
  target.setFrozen(true);
  self.engine.later(5, () => {
    if (target.gone || target.data['colossal blows'] !== blows) return;
    delete target.data['colossal blows'];
    target.setFrozen(false);
    target.setFighting(undefined);
    target.tellCliloc(1070695, target); // You recover your senses.
  });
}

export function colossalBlow(): Ability {
  return {
    name: 'colossal blow',
    hit(self, target, damage) {
      if (tries(self, 'colossal blow', { chance: 0.3, seconds: 10 }))
        colossalBlowOn(self, target, damage);
    },
  };
}

// ---- Colossal Rage ----

const RAGE_HUE = 1157;
/** Out of its rage: its own colour again. */
function calm(self: Being): void {
  const hue = self.data['colossal rage hue'];
  delete self.data['colossal rage until'];
  delete self.data['colossal rage hue'];
  if (typeof hue === 'number') self.setHue(hue);
}
/** One with Colossal Rage put back after a restart: a rage it was in ends when it was to, or now. */
export function restoreColossalRage(self: Creature): void {
  const until = self.data['colossal rage until'];
  if (until === undefined) return;
  const left = Number(until) - self.engine.now();
  if (!(left > 0)) return calm(self);
  self.after(left, () => {
    if (self.data['colossal rage until'] === until) calm(self);
  });
}
export const inColossalRage = (self: Being): boolean =>
  Number(self.data['colossal rage until'] ?? 0) > self.engine.now();
export function colossalRage(): Ability {
  return {
    name: 'colossal rage',
    hurt(self, by) {
      if (!by || !here(by) || self.distanceTo(by) > 1 || inColossalRage(self)) return;
      if (by.hits < by.hitsMax * 0.33) return;
      if (!tries(self, 'colossal rage', { chance: 0.5, seconds: 15 })) return;
      const until = self.engine.now() + 10;
      const hue = self.hue;
      self.data['colossal rage until'] = until;
      // Its own colour, kept on it: a restart in the middle of a rage does not leave it red.
      self.data['colossal rage hue'] = hue;
      self.setHue(RAGE_HUE);
      self.setStam(self.stamMax);
      self.engine.later(0.25, () => {
        if (here(self))
          for (const who of self.nearby(12))
            if (who.isPlayer) who.tellCliloc(1113587, self, { hue: 0x20 }); // The creature goes into a frenzied rage!
      });
      self.engine.later(10, () => {
        if (self.gone || self.data['colossal rage until'] !== until) return;
        calm(self);
      });
    },
    hit(self, target, damage) {
      if (inColossalRage(self) && Math.random() <= 0.33) colossalBlowOn(self, target, damage);
    },
  };
}

// ---- the auras of cold and heat ----

export interface Aura {
  /** Named among the creature's abilities. */
  readonly ability: Ability;
  /** As it thinks, fight or no: its script's onThink. */
  think(self: Creature): void;
}
const AURAS = {
  cold: { range: 2, damage: 15, kinds: { cold: 100 }, cliloc: 1008111 }, // The intense cold is damaging you!
  heat: { range: 5, damage: 7, kinds: { fire: 100 }, cliloc: 1008112 }, // The intense heat is damaging you!
} as const;
export function aura(sort: keyof typeof AURAS): Aura {
  const { range, damage, kinds, cliloc } = AURAS[sort];
  const name = sort === 'cold' ? 'cold aura' : 'heat aura';
  return {
    ability: { name },
    think(self) {
      // Its words are of Lord Blackthorn's Revenge's years (2002).
      if (self.dead || self.gone || !self.engine.era.atLeast('lbr')) return;
      if (Math.random() >= 0.4 || !self.ready(name, 5)) return;
      for (const who of self.nearby(range)) {
        if (!mayHarm(self, who) || !self.lineTo(who)) continue;
        harm(self, who, damage, kinds);
        if (who.hidden) who.reveal();
        if (sort === 'cold') {
          who.effect(0x374a, { speed: 10, duration: 30 });
          who.sound(0x5c6);
        }
        // The cold's words begin with the creature's name (" : The intense cold is damaging you!"); the heat's do not.
        if (sort === 'cold')
          who.tellCliloc(cliloc, undefined, { affix: { text: self.name, before: true } });
        else who.tellCliloc(cliloc);
      }
    },
  };
}

// ---- the Howl of Cacophony ----

export function howl(): Ability {
  return {
    name: 'howl of cacophony',
    hit(self, target) {
      howlOfCacophony(self, target);
    },
  };
}

// ---- Life Drain ----

export interface LifeDrainOptions {
  /** Women it does not drain: the succubus's way. */
  sparesWomen?: boolean;
  /** Men it drains twice as much from: Semidar's, the succubus queen. */
  doubleOnMen?: boolean;
}

/**
 * Life Drain, the succubus's from pre-AOS on, and the Nightmare Fairy's of
 * the Treasures of the Sorcerer's Dungeon (Publish 98): one time in ten as
 * it strikes or is struck, a second at least between, each foe within two
 * paces loses 10 to 40, which it gains ("You feel the life drain out of
 * you!"). A succubus spares women; Semidar drains men twice over (her
 * drain "does much more damage to male characters"). Each foe about is
 * drained once, by their own sex.
 */
export function lifeDrain(options: LifeDrainOptions = {}): Ability {
  const drain = (self: Creature): void => {
    const now = self.engine.now();
    if (now < Number(self.data['life drain'] ?? 0) || Math.random() >= 0.1) return;
    self.data['life drain'] = now + 1;
    for (const foe of foesAbout(self, 2)) {
      if (options.sparesWomen && foe.female) continue;
      let amount = 10 + Math.floor(Math.random() * 31);
      if (options.doubleOnMen && !foe.female) amount *= 2;
      foe.effect(0x374a, { speed: 10, duration: 15 });
      foe.sound(0x231);
      foe.tell('You feel the life drain out of you!');
      foe.damage(amount, self);
      self.heal(amount);
    }
  };
  return {
    name: 'life drain',
    hit: (self) => drain(self),
    hurt: (self) => drain(self),
  };
}
