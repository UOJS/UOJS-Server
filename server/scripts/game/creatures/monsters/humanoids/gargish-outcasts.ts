import { castsSpells, creature, lootPack, type Creature } from '@uojs/server/scripting';
import { GARGOYLE_NAMES, HORNS, HORN_HUES } from '../../../people/gargish-vendors.ts';
import { LAYER, between, hue, oneOf } from '../../../people/_people.ts';

/**
 * The gargoyles cast out of Ter Mur who serve the Void, from Stygian Abyss
 * on: always reckoned murderers, they go for anyone near. Each is a
 * gargoyle man or woman with a name of their own, in gargish cloth of
 * neutral colours and, half of them, a robe; none of it is left on the
 * body.
 *
 * - The Gargish Outcast throws a cyclone, a soul glaive or a boomerang, now
 *   and then with that weapon's special moves, and casts as a mystic and a
 *   mage. In a fight, with mana for it, it calls an
 *   animated weapon to its side, one at a time: gone after two minutes, or
 *   with the outcast. No
 *   poison up to deadly harms it.
 * - The Gargish Rouser, a mystic's book in hand, casts as a mystic, a
 *   necromancer and a mage, makes Whirlwind Attack now and then, and calls a
 *   rising colossus the same way. Once
 *   in its life, one call in twenty brings a void manifestation in a burst
 *   of flame, and one rouser in twenty leaves one where it falls, set on
 *   its killer. No poison harms it.
 *
 * Their numbers can be changed from the panel's Scripts page without touching this file.
 */
const CLOTH = {
  men: { chest: 0x406, arms: 0x404, legs: 0x40a, kilt: 0x408 },
  women: { chest: 0x405, arms: 0x403, legs: 0x409, kilt: 0x407 },
} as const;
const ROBE = 0x4000;
const THROWN = [0x901, 0x90a, 0x8ff] as const;
/** The two moves of each thrown weapon an outcast holds (a cyclone, a soul glaive, a boomerang), which it makes as its own. */
const THROWN_MOVES: Readonly<Record<number, readonly string[]>> = {
  0x901: ['MovingShot', 'InfusedThrow'],
  0x90a: ['ArmorIgnore', 'MortalStrike'],
  0x8ff: ['MysticArc', 'ConcussionBlow'],
};
const MYSTIC_BOOK = 0x2d9d;
/** How long what an outcast calls stays, and how long before it calls again, in seconds. */
const STAYS = 120;
const CALLS_EVERY = 30;

function outcast(self: Creature, title: string, held: number): void {
  const woman = self.body === 667;
  self.rename(`${oneOf(woman ? GARGOYLE_NAMES.women : GARGOYLE_NAMES.men)} ${title}`);
  self.setHue(between(0x6db, 0x6f3) | 0x8000);
  const horns = oneOf(HORN_HUES);
  self.dress(oneOf(woman ? HORNS.women : HORNS.men), LAYER.hair, { hue: horns });
  if (!woman) self.dress(oneOf(HORNS.beards), LAYER.facialHair, { hue: horns });
  const cloth = woman ? CLOTH.women : CLOTH.men;
  const put = (graphic: number, layer: number, colour: number): void =>
    self.dress(graphic, layer, { hue: colour }).set('keptOnDeath', true);
  put(held, LAYER.oneHanded, 0);
  put(cloth.chest, LAYER.innerTorso, hue.neutral());
  put(cloth.arms, LAYER.arms, hue.neutral());
  put(cloth.legs, LAYER.pants, hue.neutral());
  put(cloth.kilt, LAYER.outerLegs, hue.neutral());
  if (Math.random() < 0.5) put(ROBE, LAYER.outerTorso, 0);
}

/**
 * An outcast makes the two moves of the weapon in its hand, now and then, as
 * creatures with moves of their own do (game/creatures/_creature-moves.ts);
 * the Rouser, with a book in hand, makes Whirlwind Attack (there).
 */
function armed(self: Creature): void {
  if (self.data['weaponMoves']) return;
  const held = self.worn().find(({ layer }) => layer === LAYER.oneHanded)?.thing;
  const moves = held ? THROWN_MOVES[held.graphic] : undefined;
  if (moves) self.data['weaponMoves'] = [...moves];
}

/** What each has called to its side and not yet lost, by its own serial: not kept over a restart, as nothing it calls is saved (a helper is summoned, a manifestation passing). */
const called = new Map<number, Creature | undefined>();

/** Calls one of a kind to its side against its foe, if it has the mana and what it called before is gone. */
function call(self: Creature, kind: string): void {
  const foe = self.target;
  if (!foe || foe.dead || called.has(self.serial) || self.mana <= 40) return;
  const [helper] = self.spawn(kind);
  called.set(self.serial, helper);
  if (!helper) return void self.after(CALLS_EVERY, () => void called.delete(self.serial));
  self.setMana(self.mana - 40);
  helper.setSummoned(true);
  helper.attack(foe);
  const watch = (left: number): void =>
    self.after(CALLS_EVERY, () => {
      if (called.get(self.serial) !== helper) return;
      if (!helper.dead && !self.dead && left > CALLS_EVERY) return watch(left - CALLS_EVERY);
      dismiss(self);
    });
  watch(STAYS);
}

/** What it called goes, and it may call again. */
function dismiss(self: Creature): void {
  const helper = called.get(self.serial);
  called.delete(self.serial);
  if (helper && !helper.dead) helper.remove();
}

/** A void manifestation where it stands, in a burst of flame, set on someone. */
function manifest(self: Creature, on: Creature['target']): void {
  self.engine.sparkle(self, 0x3709, 0);
  const [manifestation] = self.spawn('void manifestation', { passing: true });
  if (manifestation && on && !on.dead) manifestation.attack(on);
}

const RESISTS = {
  physical: [10, 25],
  fire: [40, 65],
  cold: [40, 65],
  poison: [40, 65],
  energy: [40, 65],
} as const;

const gargishOutcast = creature('gargish outcast', {
  name: 'the Gargish Outcast',
  bodies: [666, 667],
  hits: [1000, 1200],
  damage: [15, 19],
  str: 150,
  dex: 150,
  int: 150,
  stepSeconds: 0.4,
  wrestling: 120,
  tactics: 55,
  anatomy: 5,
  skills: {
    Throwing: 120,
    'Evaluating Intelligence': 65,
    Magery: 65,
    Meditation: 120,
    Mysticism: 97.5,
    Focus: 97.5,
    'Resisting Spells': 120,
  },
  resists: RESISTS,
  aggroRange: 8,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  poisonImmune: 3,
  fame: 12000,
  karma: -12000,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('ultra rich'),
    ...lootPack('medium scrolls', 2),
    ...lootPack('high scrolls', 2),
  ],
  since: 'sa',
  onSpawn(self) {
    const weapon = oneOf(THROWN);
    outcast(self, 'the Gargish Outcast', weapon);
    self.setRanged({ range: 8, effect: weapon });
    armed(self);
  },
  onThink(self) {
    armed(self);
    call(self, 'animated weapon');
  },
  onDeath(self) {
    dismiss(self);
  },
});

const gargishRouser = creature('gargish rouser', {
  name: 'the Gargish Rouser',
  bodies: [666, 667],
  hits: [1200, 1500],
  damage: [15, 19],
  str: 150,
  dex: 150,
  int: 150,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 130,
  anatomy: 5,
  skills: {
    'Evaluating Intelligence': 130,
    Magery: 130,
    Meditation: 120,
    Necromancy: 120,
    'Spirit Speak': 120,
    Mysticism: 120,
    Focus: 120,
    Musicianship: 100,
    Discordance: 100,
    Provocation: 100,
    Peacemaking: 100,
    'Resisting Spells': 140,
  },
  resists: {
    physical: [15, 30],
    fire: [50, 65],
    cold: [50, 65],
    poison: [50, 65],
    energy: [50, 65],
  },
  aggroRange: 8,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  poisonImmune: 4,
  fame: 12000,
  karma: -12000,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('ultra rich'),
    ...lootPack('medium scrolls', 2),
    ...lootPack('high scrolls', 2),
  ],
  since: 'sa',
  onSpawn(self) {
    outcast(self, 'the Gargish Rouser', MYSTIC_BOOK);
  },
  onThink(self) {
    const foe = self.target;
    if (!foe || foe.dead || called.has(self.serial) || self.mana <= 40) return;
    if (!self.data['manifested'] && Math.random() < 0.05) {
      self.data['manifested'] = true;
      called.set(self.serial, undefined);
      self.after(CALLS_EVERY, () => void called.delete(self.serial));
      return manifest(self, foe);
    }
    call(self, 'rising colossus');
  },
  onDeath(self, killer) {
    dismiss(self);
    if (Math.random() < 0.05) manifest(self, killer);
  },
});

export default [gargishOutcast, gargishRouser];
