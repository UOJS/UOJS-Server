import { creature, fireBreath, lootPack, type CreatureScript } from '@uojs/server/scripting';

/**
 * A deep sea serpent. Goes for people on sight, breathes fire.
 * Its body yields 10 meat, 10 hides.
 * It carries four sulfurous ash or four black pearls. Each is of one of five deep sea colours.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export const DEEP_SEA_SERPENT: CreatureScript = {
  name: 'a deep sea serpent',
  bodies: [150],
  hits: [151, 255],
  damage: [6, 14],
  str: 338,
  dex: 111,
  int: 121,
  stepSeconds: 0.4,
  wrestling: 65,
  tactics: 65,
  skills: { 'Resisting Spells': 67.6 },
  armor: 60,
  resists: {
    physical: [30, 40],
    fire: [70, 80],
    cold: [40, 50],
    poison: [30, 40],
    energy: [15, 20],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  swims: true,
  waterOnly: true,
  carves: { meat: 10, hides: 10, scales: { amount: 8, colour: 'blue' } },
  sound: 447,
  abilities: [fireBreath()],
  loot: [...lootPack('meager'), { item: [0x0f8c, 0x0f7a], amount: 4 }],
  onSpawn(self) {
    self.setHue(0x8a0 + Math.floor(Math.random() * 5));
  },
};

export default creature('deep sea serpent', DEEP_SEA_SERPENT);
