import { creature, castsSpells, fireBreath, lootPack } from '@uojs/server/scripting';

/**
 * An ancient wyrm. Goes for people on sight, casts spells, breathes fire, sends back what is summoned against it.
 * No poison up to regular harms it. Its body yields 19 meat, 40 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ancient wyrm', {
  name: 'an ancient wyrm',
  bodies: [46],
  hits: [658, 711],
  damage: [29, 35],
  str: 1141,
  dex: 131,
  int: 731,
  stepSeconds: 0.4,
  wrestling: 99,
  tactics: 99,
  skills: {
    'Evaluating Intelligence': 90.1,
    Magery: 90.1,
    Meditation: 63.8,
    'Resisting Spells': 125.3,
  },
  armor: 70,
  resists: {
    physical: [65, 75],
    fire: [80, 90],
    cold: [70, 80],
    poison: [60, 70],
    energy: [60, 70],
  },
  damageTypes: { physical: 75, fire: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 1,
  carves: {
    meat: 19,
    hides: 40,
    scales: { amount: 12, colour: ['red', 'yellow', 'black', 'green'] },
  },
  sound: 362,
  sounds: { idle: 0x2d3, hurt: 0x2d1 },
  dispels: true,
  abilities: [castsSpells(), fireBreath()],
  loot: [...lootPack('filthy rich', 3), ...lootPack('gems', 5)],
});
