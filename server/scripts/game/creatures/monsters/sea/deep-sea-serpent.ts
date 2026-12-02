import { creature, fireBreath, lootPack } from '@uojs/server/scripting';

/**
 * A deep sea serpent. Goes for people on sight, breathes fire.
 * Its body yields 10 meat, 10 hides.
 * It carries four sulfurous ash or four black pearls.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('deep sea serpent', {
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
  swims: true,
  waterOnly: true,
  carves: { meat: 10, hides: 10, scales: { amount: 8, colour: 'blue' } },
  sound: 447,
  abilities: [fireBreath()],
  loot: [...lootPack('meager'), { item: [0x0f8c, 0x0f7a], amount: 4 }],
});
