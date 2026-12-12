import { creature, castsSpells, fireBreath, lootPack } from '@uojs/server/scripting';

/**
 * A dragon. Goes for people on sight, casts spells, breathes fire.
 * It can be tamed, by a tamer of 93.9 or better. Its body yields 19 meat, 20 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('dragon', {
  name: 'a dragon',
  bodies: [12, 59],
  hits: [478, 495],
  damage: [16, 22],
  str: 811,
  dex: 96,
  int: 456,
  stepSeconds: 0.4,
  wrestling: 91,
  tactics: 99,
  skills: { 'Evaluating Intelligence': 35.1, Magery: 35.1, 'Resisting Spells': 99.6 },
  armor: 60,
  resists: {
    physical: [55, 65],
    fire: [60, 70],
    cold: [30, 40],
    poison: [25, 35],
    energy: [35, 45],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 93.9,
  petSlots: 3,
  carves: {
    meat: 19,
    hides: 20,
    scales: { amount: 7, colour: 'red', byBody: { 12: 'yellow' } },
    dragonBlood: 8,
  },
  sound: 362,
  abilities: [castsSpells(), fireBreath()],
  loot: [...lootPack('filthy rich', 2), ...lootPack('gems', 8)],
});
