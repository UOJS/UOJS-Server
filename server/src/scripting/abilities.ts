import type { Ability, Being, Creature } from './api.ts';

/**
 * Abilities that come with the server: things a creature can do beyond
 * swinging, each written once and given to any creature by name.
 *
 *     abilities: [fireBreath({ every: 12 }), summon('drake', { below: 0.5 })]
 *
 * They are ordinary scripts, written against the same handles any script
 * gets, and are as good a place as any to see how to write another.
 */

type Range = readonly [min: number, max: number];
const roll = ([min, max]: Range): number => min + Math.floor(Math.random() * (max - min + 1));
/** Whether a creature's health is at or below a share of its full health. */
const below = (self: Creature, share: number): boolean => self.hits <= self.hitsMax * share;
/** Something that happens once in a creature's life. True the first time it is asked. */
function once(self: Creature, name: string): boolean {
  if (self.data[name]) return false;
  self.data[name] = true;
  return true;
}

/** Breathes fire at whoever it is fighting, from a distance, every so often. */
export function fireBreath(
  options: { every?: number; damage?: Range; range?: number } = {},
): Ability {
  const { every = 12, damage = [20, 30], range = 8 } = options;
  return {
    name: 'fire breath',
    think(self, target) {
      if (
        self.distanceTo(target) > range ||
        !self.canSee(target) ||
        !self.ready('fire breath', every)
      )
        return;
      self.shoot(target, 0x36d4, { speed: 5, explodes: true });
      self.sound(0x227);
      const victim = target;
      // The fire takes a moment to arrive.
      self.after(0.8, () => victim.damage(roll(damage), self));
    },
  };
}

/** Its bite may poison, at a strength from 0 (lesser) to 4 (lethal), as `poison` takes it. */
export function poisonBite(options: { chance?: number; level?: number } = {}): Ability {
  const { chance = 0.3, level = 1 } = options;
  return {
    name: 'poison bite',
    // An ability tells the poison it carries from 1 (lesser) to 5 (lethal).
    poisonLevel: level + 1,
    hit(self, target) {
      if (Math.random() < chance) target.poison(level, self);
    },
  };
}

/** Calls others to its side, once, when its health has fallen to a share of what it was. */
export function summon(
  kind: string,
  options: { below?: number; count?: number; says?: string } = {},
): Ability {
  const { below: share = 0.5, count = 2, says } = options;
  return {
    name: `summons ${kind}`,
    hurt(self) {
      if (!below(self, share) || !once(self, `summoned ${kind}`)) return;
      if (says) self.say(says);
      const helpers = self.spawn(kind, { count });
      const foe = self.target;
      if (foe) for (const helper of helpers) helper.attack(foe);
    },
  };
}

/** Fights harder when badly hurt: its blows count for more once its health has fallen to a share of what it was. */
export function enrage(options: { below?: number; bonus?: number; emote?: string } = {}): Ability {
  const { below: share = 0.3, bonus = 0.5, emote = 'flies into a rage' } = options;
  return {
    name: 'enrages',
    hurt(self) {
      if (below(self, share) && once(self, 'enraged')) self.emote(emote);
    },
    hit(self, _target, damage) {
      return below(self, share) ? Math.round(damage * (1 + bonus)) : undefined;
    },
  };
}

/** Strikes the ground, every so often, hurting every player near it. */
export function stomp(options: { every?: number; damage?: Range; range?: number } = {}): Ability {
  const { every = 15, damage = [10, 20], range = 2 } = options;
  return {
    name: 'stomp',
    think(self) {
      const near = self
        .nearby(range)
        .filter((being: Being) => being.isPlayer && !being.dead && !being.isStaff);
      if (near.length === 0 || !self.ready('stomp', every)) return;
      self.sound(0x2f3);
      self.effect(0x3728, { speed: 10, duration: 20 });
      for (const being of near) being.damage(roll(damage), self);
    },
  };
}

/** Appears beside whoever it is fighting when they have got away from it. */
export function blink(options: { every?: number; beyond?: number } = {}): Ability {
  const { every = 10, beyond = 3 } = options;
  return {
    name: 'blink',
    think(self, target) {
      if (self.distanceTo(target) <= beyond || !self.ready('blink', every)) return;
      self.effect(0x3728);
      if (self.moveTo({ x: target.x, y: target.y, z: target.z })) {
        self.effect(0x3728);
        self.sound(0x1fe);
      }
    },
  };
}

/** Its blows may take mana as well as blood. */
export function manaDrain(options: { chance?: number; amount?: Range } = {}): Ability {
  const { chance = 0.25, amount = [5, 15] } = options;
  return {
    name: 'mana drain',
    hit(self, target) {
      if (Math.random() >= chance) return;
      if (target.drainMana(roll(amount)) > 0) target.effect(0x374a);
    },
  };
}

/** Mends itself, every so often, while it is hurt. */
export function regenerate(options: { every?: number; amount?: Range } = {}): Ability {
  const { every = 8, amount = [8, 16] } = options;
  return {
    name: 'regenerates',
    think(self) {
      if (self.hits < self.hitsMax && self.ready('regenerate', every)) self.heal(roll(amount));
    },
  };
}

/** Bursts when it dies, hurting every player near it. */
export function deathBurst(options: { damage?: Range; range?: number } = {}): Ability {
  const { damage = [15, 25], range = 2 } = options;
  return {
    name: 'death burst',
    death(self) {
      self.effect(0x36bd, { speed: 20, duration: 10 });
      self.sound(0x307);
      for (const being of self.nearby(range))
        if (being.isPlayer && !being.dead && !being.isStaff) being.damage(roll(damage));
    },
  };
}

/** The spells a creature that casts reaches for in a fight, each with its circle: the higher its Magery, the further down the list it can go. */
const BATTLE_SPELLS: readonly (readonly [name: string, circle: number])[] = [
  ['Magic Arrow', 1],
  ['Weaken', 1],
  ['Clumsy', 1],
  ['Feeblemind', 1],
  ['Harm', 2],
  ['Fireball', 3],
  ['Poison', 3],
  ['Lightning', 4],
  ['Curse', 4],
  ['Mana Drain', 4],
  ['Mind Blast', 5],
  ['Paralyze', 5],
  ['Energy Bolt', 6],
  ['Explosion', 6],
  ['Flame Strike', 7],
];

/**
 * A mystic's spells a creature reaches for, from Stygian Abyss on: to harm,
 * the more it may the more mana it has (Nether Bolt from the least, Eagle
 * Strike from nine, Bombard from twenty... up to Nether Cyclone from fifty),
 * and to curse (Purge Magic; Sleep from eight, Mass Sleep from fourteen,
 * Spell Plague from forty).
 */
const MYSTIC_HARM: readonly (readonly [name: string, mana: number])[] = [
  ['Nether Bolt', 0],
  ['Eagle Strike', 9],
  ['Bombard', 20],
  ['Hail Storm', 20],
  ['Nether Cyclone', 50],
];
const MYSTIC_CURSES: readonly (readonly [name: string, mana: number])[] = [
  ['Purge Magic', 0],
  ['Sleep', 8],
  ['Mass Sleep', 14],
  ['Spell Plague', 40],
];
/** An arcanist's harm, by the mana each wants before it is one of the choices: Thunderstorm always, Essence of Wind from 30, Wildfire from 40, Word of Death from 50. */
const WEAVER_HARM: readonly (readonly [name: string, mana: number])[] = [
  ['Thunderstorm', 0],
  ['Essence of Wind', 30],
  ['Wildfire', 40],
  ['Word of Death', 50],
];
/**
 * A necromancer's spells a creature reaches for, from Age of Shadows on, each
 * by the mana it wants before it is one of the choices: to harm, Pain Spike
 * always, Poison Strike from 17, Wither from 23, Strangle from 29; to curse,
 * Evil Omen from 11, Blood Oath from 13, Mind Rot from 17, and below them
 * Corpse Skin (one that knows no Magery, Curse Weapon on itself too, and
 * Corpse Skin only from 11). Never Vengeful Spirit ("Necromage will no
 * longer cast vengeful spirit", Publish 97), nor Exorcism.
 */
const NECRO_HARM: readonly (readonly [name: string, mana: number])[] = [
  ['Pain Spike', 0],
  ['Poison Strike', 17],
  ['Wither', 23],
  ['Strangle', 29],
];
const NECROMAGE_CURSES: readonly (readonly [name: string, mana: number])[] = [
  ['Corpse Skin', 0],
  ['Evil Omen', 11],
  ['Blood Oath', 13],
  ['Mind Rot', 17],
];
const NECRO_CURSES: readonly (readonly [name: string, mana: number])[] = [
  ['Curse Weapon', 0],
  ['Corpse Skin', 11],
  ['Evil Omen', 11],
  ['Blood Oath', 13],
  ['Mind Rot', 17],
];
/** Whether its own blows are all physical or all cold, which Corpse Skin would only help its foe against. */
const allPhysicalOrCold = (self: Creature): boolean => {
  const kinds = self.natural?.damageTypes;
  if (!kinds) return true;
  return (kinds.physical ?? 0) >= 100 || (kinds.cold ?? 0) >= 100;
};

/**
 * A necromancer's turn: true if it cast something (or channelled). A mage
 * too (`necromage`, twenty Magery or more) heals by Spirit Speak only one
 * time in ten, its magery doing the rest, and calls up the dead (Animate
 * Dead on a body near, from 23 mana, if it is nobody's) half the times it
 * would ward itself.
 */
function necromancerTurn(
  self: Creature,
  target: Being,
  range: number,
  healsBelow: number,
  necromage: boolean,
): boolean {
  if (below(self, healsBelow)) {
    // A necromage's Magery heals it the rest of the time.
    if (necromage && Math.random() >= 0.1) return false;
    const speak = self.engine.service<{ channel(who: Being): boolean }>('spirit-speak');
    if (speak?.channel(self)) return true;
  }
  if (self.distanceTo(target) > range || !self.canSee(target)) return false;
  const roll6 = Math.floor(Math.random() * 6);
  if (roll6 === 0) {
    // Warding itself: Curse Weapon, or for a necromage half the time the dead called up.
    if (
      necromage &&
      Math.random() < 0.5 &&
      self.mana >= 23 &&
      self.masterSerial === undefined &&
      !self.summoned
    ) {
      const body = self.engine
        .thingsNear(self, 8)
        .find((thing) => thing.graphic === 0x2006 && thing.data['animated'] !== true);
      if (body && self.cast('Animate Dead', { at: body, free: true })) return true;
    }
    return self.cast('Curse Weapon', { at: self, free: true });
  }
  if (roll6 === 1) {
    let spell = byMana(self, necromage ? NECROMAGE_CURSES : NECRO_CURSES);
    if (spell === 'Corpse Skin' && allPhysicalOrCold(self))
      spell = necromage ? 'Evil Omen' : 'Curse Weapon';
    if (!spell) return false;
    return self.cast(spell, { at: spell === 'Curse Weapon' ? self : target, free: true });
  }
  const spell = byMana(self, NECRO_HARM);
  return spell !== undefined && self.cast(spell, { at: target, free: true });
}

/** Of a list, one at random of those its mana reaches. */
const byMana = (
  self: Creature,
  list: readonly (readonly [string, number])[],
): string | undefined => {
  const within = list.filter(([, mana]) => self.mana >= mana);
  return within[Math.floor(Math.random() * within.length)]?.[0];
};

/**
 * Casts spells in a fight, as a mage would: something harmful at whoever it
 * is fighting, of a circle its Magery reaches, and a healing or a cure on
 * itself when it is badly hurt or poisoned. It needs the mana for each, as
 * anyone does, and can be knocked out of a casting by a blow; with no mana
 * left it fights with what it has.
 *
 * One that knows Mysticism (from Stygian Abyss on) casts as a mystic: its
 * spells by the mana it has, one time in six a curse and otherwise harm,
 * and Cleansing Winds on itself when hurt or poisoned, from twenty mana.
 * With twenty Magery or more as well, it casts as a mage half the time.
 *
 * One that knows Spellweaving (from Mondain's Legacy on: a Spellweaving
 * master's summoned reaper, from Time of Legends) weaves as an arcanist:
 * Gift of Renewal on itself when badly hurt (from 24 mana), Arcane
 * Empowerment now and then (from 50) and Immolating Weapon on a weapon it
 * holds (from 32), and otherwise harm by its mana (Thunderstorm, and from
 * 30 Essence of Wind, 40 Wildfire, 50 Word of Death). With twenty Magery or
 * more as well, it casts as a mage half the time.
 *
 * One that knows Necromancy (from Age of Shadows on) casts as the game's
 * necromancers do: four times in six harm by its mana, once a curse, once a
 * ward on itself (Curse Weapon), and Spirit Speak to heal when badly hurt;
 * with twenty Magery or more as well (a necromage), half the time as a mage,
 * and its curses, healing and calling up of the dead as a necromage's.
 */
export function castsSpells(
  options: { every?: Range; range?: number; healsBelow?: number } = {},
): Ability {
  const { every = [2, 5], range = 10, healsBelow = 0.4 } = options;
  return {
    name: 'casts spells',
    think(self, target) {
      if (self.casting || self.aiming || self.paralyzed) return;
      // A pause between spells that is not always the same, so it is not a metronome.
      const pause =
        typeof self.data['spellPause'] === 'number' ? self.data['spellPause'] : every[0];
      if (!self.ready('casts spells', pause)) return;
      self.data['spellPause'] = roll(every);
      // An arcanist, half the time if it is a mage too; the spells are there only from Mondain's Legacy on.
      const weaver =
        self.skill('Spellweaving') > 0 &&
        (self.skill('Magery') < 20 || Math.random() < 0.5) &&
        self.engine.spell(601) !== undefined;
      if (weaver) {
        if (below(self, healsBelow) && self.mana >= 24)
          if (self.cast('Gift of Renewal', { at: self, free: true })) return;
        if (self.mana >= 50 && Math.random() < 0.5 && self.ready('arcane empowerment', 60))
          if (self.cast('Arcane Empowerment', { free: true })) return;
        if (
          self.mana >= 32 &&
          self.weapon.thing &&
          self.ready('immolating weapon', 30) &&
          self.cast('Immolating Weapon', { free: true })
        )
          return;
        if (self.distanceTo(target) > range || !self.canSee(target)) return;
        const spell = byMana(self, WEAVER_HARM);
        if (!spell) return;
        // The storm and the wind are about itself; the fire at its foe's feet, the word at its foe.
        const aimed = spell === 'Thunderstorm' || spell === 'Essence of Wind' ? self : target;
        if (self.cast(spell, { at: aimed, free: true }) || self.skill('Magery') < 20) return;
      }
      // A mystic, half the time if it is a mage too; the spells are there only from Stygian Abyss on, and otherwise it is a mage.
      const mystic =
        self.skill('Mysticism') > 0 &&
        (self.skill('Magery') < 20 || Math.random() < 0.5) &&
        self.engine.spell(678) !== undefined;
      if (mystic) {
        if ((self.poisoned || below(self, healsBelow)) && self.mana >= 20)
          if (self.cast('Cleansing Winds', { at: self, free: true })) return;
        if (self.distanceTo(target) > range || !self.canSee(target)) return;
        const spell = byMana(self, Math.random() < 1 / 6 ? MYSTIC_CURSES : MYSTIC_HARM);
        if (!spell) return;
        // A storm of hail or of the nether is let loose on its foe when near enough, else about itself.
        const aimed =
          (spell === 'Hail Storm' || spell === 'Nether Cyclone') && self.distanceTo(target) > 8
            ? self
            : target;
        // One that is no mage has nothing else to cast.
        if (self.cast(spell, { at: aimed, free: true }) || self.skill('Magery') < 20) return;
      }
      // A necromancer, half the time if it is a mage too; the spells are there only from Age of Shadows on.
      const necromage = self.skill('Magery') >= 20;
      const necro =
        self.skill('Necromancy') > 0 &&
        (!necromage || Math.random() < 0.5) &&
        self.engine.spell(101) !== undefined;
      if (necro) {
        // One that is no mage has nothing else to cast.
        if (necromancerTurn(self, target, range, healsBelow, necromage) || !necromage) return;
      }
      // Its Magery reaches a circle for every twelve and a half points, and no spell above it.
      const reach = Math.max(1, Math.min(8, Math.floor(self.skill('Magery') / 12.5)));
      if (self.poisoned && reach >= 2 && self.cast('Cure', { at: self, free: true })) return;
      if (
        below(self, healsBelow) &&
        self.cast(reach >= 4 ? 'Greater Heal' : 'Heal', { at: self, free: true })
      )
        return;
      if (self.distanceTo(target) > range || !self.canSee(target)) return;
      // Mostly the strongest it can manage; sometimes something lesser, as a curse is.
      const known = BATTLE_SPELLS.filter(([, circle]) => circle <= reach);
      const strongest = known.filter(([, circle]) => circle >= reach - 1);
      const from = Math.random() < 0.7 ? strongest : known;
      const [spell] = from[Math.floor(Math.random() * from.length)] ?? [];
      if (spell) self.cast(spell, { at: target, free: true });
    },
  };
}
