import { castsSpells, creature, type Creature } from '@uojs/server/scripting';

/**
 * What the summoning spells call up. They serve their summoner, or in the
 * case of blade spirits and energy vortices nobody at all; they carry
 * nothing, leave no body, and are gone when their time is up
 * (game/creatures/pets.ts).
 *
 * Their hit points, blows, skills, armour and resistances are the game's; how
 * quickly they step and swing is ours. The elementals and the daemon have a
 * mage's skills, and the air, fire and water elementals and the daemon cast
 * spells of their own as a mage does; the earth elemental only fights hand to
 * hand. No poison harms a blade spirit or an energy
 * vortex, and none short of greater a daemon. A water elemental goes over
 * water as over ground. A daemon has its winged body (10) from Age of
 * Shadows on, and the plain one (9) before. A blade spirit and an energy
 * vortex make no sound but as they are roused, strike and are hurt.
 *
 * From Samurai Empire on: a blade spirit and an energy
 * vortex have twice the hit points (160 and 140, from 80 and 70), one
 * energy vortex in five hundred is a llama vortex, and
 * where more than six summoned blade spirits and vortices are within five
 * tiles of one, it sends random ones of them back until there are six.
 */

const isSpiritOrVortex = (kind: string): boolean =>
  kind === 'bladespirits' || kind === 'energyvortex';

/** More than six summoned spirits and vortices about: random ones are sent back until there are six. */
function crowded(self: Creature): void {
  if (!self.engine.era.atLeast('se') || !self.summoned) return;
  const near = self.engine
    .beingsNear({ map: self.map, x: self.x, y: self.y, z: self.z }, 5)
    .filter((one) => one.summoned && !one.dead && isSpiritOrVortex(one.kind));
  while (near.length > 6) {
    const [gone] = near.splice(Math.floor(Math.random() * near.length), 1);
    if (!gone) break;
    self.engine.sparkle({ map: gone.map, x: gone.x, y: gone.y, z: gone.z }, 0x3728, 0x201);
    self.engine.remove(gone);
  }
}
export const bladeSpirits = creature('blade spirits', {
  name: 'a blade spirit',
  poisonImmune: 4,
  bodies: [574],
  hits: [80, 80],
  damage: [10, 14],
  flees: 0.2,
  fleesByChance: true,
  str: 150,
  dex: 150,
  int: 100,
  bleedImmune: true,
  swingSeconds: 1.25,
  stepSeconds: 0.3,
  wrestling: 90,
  tactics: 90,
  skills: { 'Resisting Spells': 70 },
  armor: 40,
  resists: {
    physical: [30, 40],
    fire: [40, 50],
    cold: [30, 40],
    poison: [100, 100],
    energy: [20, 30],
  },
  damageTypes: { physical: 60, poison: 20, energy: 20 },
  sounds: { anger: 0x23a, attack: 0x3b8, hurt: 0x23a },
  onSpawn(self) {
    if (!self.engine.era.atLeast('se')) return;
    self.setHitsMax(160);
    self.setHits(160);
  },
  onThink: crowded,
});
export const energyVortex = creature('energy vortex', {
  name: 'an energy vortex',
  poisonImmune: 4,
  bodies: [164],
  hits: [70, 70],
  damage: [14, 17],
  flees: 0.2,
  fleesByChance: true,
  str: 200,
  dex: 200,
  int: 100,
  bleedImmune: true,
  swingSeconds: 1.5,
  stepSeconds: 0.2,
  wrestling: 120,
  tactics: 100,
  skills: { 'Resisting Spells': 99.9 },
  armor: 40,
  resists: {
    physical: [60, 70],
    fire: [40, 50],
    cold: [40, 50],
    poison: [40, 50],
    energy: [90, 100],
  },
  damageTypes: { energy: 100 },
  sounds: { anger: 0x15, attack: 0x28 },
  onSpawn(self) {
    if (!self.engine.era.atLeast('se')) return;
    // Twice the life from Samurai Empire on (140, 70 before it).
    self.setHitsMax(140);
    self.setHits(140);
    // "Per OSI FoF, it's a 1/500 chance": a llama vortex.
    if (Math.random() >= 0.002) return;
    self.setBody(0xdc);
    self.setHue(0x76);
  },
  onThink: crowded,
});
export const airElemental = creature('summoned air elemental', {
  name: 'an air elemental',
  sound: 655,
  bodies: [13],
  hue: 0x4001,
  hits: [150, 150],
  damage: [6, 9],
  flees: 0.2,
  fleesByChance: true,
  str: 200,
  dex: 200,
  int: 100,
  swingSeconds: 2,
  stepSeconds: 0.3,
  wrestling: 80,
  tactics: 100,
  skills: { Meditation: 90, 'Evaluating Intelligence': 70, Magery: 70, 'Resisting Spells': 60 },
  armor: 40,
  resists: {
    physical: [40, 50],
    fire: [30, 40],
    cold: [35, 45],
    poison: [50, 60],
    energy: [70, 80],
  },
  damageTypes: { physical: 50, energy: 50 },
  abilities: [castsSpells()],
});
export const earthElemental = creature('summoned earth elemental', {
  name: 'an earth elemental',
  sound: 268,
  bodies: [14],
  hits: [180, 180],
  damage: [14, 21],
  flees: 0.2,
  fleesByChance: true,
  str: 200,
  dex: 70,
  int: 70,
  swingSeconds: 2.5,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 100,
  skills: { 'Resisting Spells': 65 },
  armor: 34,
  resists: {
    physical: [65, 75],
    fire: [40, 50],
    cold: [40, 50],
    poison: [40, 50],
    energy: [40, 50],
  },
});
export const fireElemental = creature('summoned fire elemental', {
  name: 'a fire elemental',
  sound: 838,
  bodies: [15],
  hits: [200, 200],
  damage: [9, 14],
  flees: 0.2,
  fleesByChance: true,
  str: 200,
  dex: 200,
  int: 100,
  swingSeconds: 2,
  stepSeconds: 0.3,
  wrestling: 92,
  tactics: 100,
  skills: { 'Evaluating Intelligence': 90, Magery: 90, 'Resisting Spells': 85 },
  armor: 40,
  resists: {
    physical: [50, 60],
    fire: [70, 80],
    cold: [0, 10],
    poison: [50, 60],
    energy: [50, 60],
  },
  damageTypes: { fire: 100 },
  abilities: [castsSpells()],
});
export const waterElemental = creature('summoned water elemental', {
  name: 'a water elemental',
  sound: 278,
  bodies: [16],
  hits: [165, 165],
  damage: [12, 16],
  flees: 0.2,
  fleesByChance: true,
  str: 200,
  dex: 70,
  int: 100,
  swingSeconds: 2,
  stepSeconds: 0.3,
  wrestling: 85,
  tactics: 100,
  skills: { Meditation: 90, 'Evaluating Intelligence': 80, Magery: 80, 'Resisting Spells': 75 },
  armor: 40,
  resists: {
    physical: [50, 60],
    fire: [20, 30],
    cold: [70, 80],
    poison: [45, 55],
    energy: [40, 50],
  },
  damageTypes: { cold: 100 },
  swims: true,
  abilities: [castsSpells()],
});
export const daemon = creature('summoned daemon', {
  name: 'a daemon',
  sound: 357,
  poisonImmune: 1,
  bodies: [9],
  hits: [200, 200],
  damage: [14, 21],
  flees: 0.2,
  fleesByChance: true,
  str: 200,
  dex: 110,
  int: 150,
  swingSeconds: 2,
  stepSeconds: 0.3,
  wrestling: 98.5,
  tactics: 100,
  skills: {
    'Evaluating Intelligence': 95,
    Meditation: 95,
    Magery: 95,
    'Resisting Spells': 95,
  },
  armor: 58,
  resists: {
    physical: [45, 55],
    fire: [50, 60],
    cold: [20, 30],
    poison: [70, 80],
    energy: [40, 50],
  },
  damageTypes: { poison: 100 },
  abilities: [castsSpells()],
  onSpawn(self) {
    if (self.engine.era.atLeast('aos')) self.setBody(10);
  },
});
