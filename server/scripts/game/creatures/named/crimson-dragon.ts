import { creature, castsSpells, fireBreath, lootPack } from '@uojs/server/scripting';

/**
 * A crimson dragon. Goes for people on sight, casts spells, breathes fire, sends back what is summoned against it.
 * No poison up to lethal harms it. Its body yields 19 meat, 40 hides.
 * It came with Mondain's Legacy, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('crimson dragon', {
  name: 'a crimson dragon',
  since: 'ml',
  bodies: [197],
  hits: [25000, 25000],
  damage: [8, 10],
  str: 2087,
  dex: 236,
  int: 1071,
  stepSeconds: 0.4,
  wrestling: 124,
  tactics: 119,
  anatomy: 122,
  skills: {
    'Evaluating Intelligence': 117.8,
    Magery: 118.2,
    'Resisting Spells': 120.7,
    Meditation: 124.7,
    'Detecting Hidden': 120,
  },
  armor: 70,
  resists: {
    physical: [80, 85],
    fire: [100, 100],
    cold: [50, 60],
    poison: [80, 85],
    energy: [80, 85],
  },
  damageTypes: { physical: 50, fire: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  carves: {
    meat: 19,
    hides: 40,
    scales: { amount: 12, colour: ['red', 'yellow', 'black', 'green'] },
  },
  sound: 362,
  sounds: { idle: 0x2d3, hurt: 0x2d1 },
  dispels: true,
  abilities: [castsSpells(), fireBreath()],
  loot: [...lootPack('super boss', 8), ...lootPack('gems', 12)],
});
