import { creature, fireBreath, lootPack, type CreatureScript } from '@uojs/server/scripting';

/**
 * A sea serpent. Goes for people on sight, breathes fire.
 * Its body yields 10 hides. Each is of one of nine sea colours. It carries a
 * raw fish steak, and four sulfurous ash or four black pearl.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export const SEA_SERPENT: CreatureScript = {
  name: 'a sea serpent',
  bodies: [150],
  hits: [110, 127],
  damage: [7, 13],
  str: 197,
  dex: 72,
  int: 74,
  stepSeconds: 0.4,
  wrestling: 65,
  tactics: 65,
  skills: { 'Resisting Spells': 67.6 },
  armor: 30,
  resists: {
    physical: [25, 35],
    fire: [50, 60],
    cold: [30, 40],
    poison: [30, 40],
    energy: [15, 20],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  swims: true,
  waterOnly: true,
  carves: { hides: 10, scales: { amount: 8, colour: 'blue' } },
  sound: 447,
  abilities: [fireBreath()],
  loot: [
    ...lootPack('meager'),
    { item: ['sulfurous ash', 'black pearl'], amount: 4 },
    { item: 0x097a }, // raw fish steak
  ],
  onSpawn(self) {
    self.setHue(0x530 + Math.floor(Math.random() * 9));
  },
};

export default creature('sea serpent', SEA_SERPENT);
