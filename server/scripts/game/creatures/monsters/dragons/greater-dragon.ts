import { creature, castsSpells, fireBreath, lootPack } from '@uojs/server/scripting';

/**
 * A greater dragon. Goes for people on sight, casts spells, breathes fire.
 * It can be tamed, by a tamer of 104.7 or better. Its body yields 19 meat, 30 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('greater dragon', {
  name: 'a greater dragon',
  bodies: [12, 59],
  hits: [1000, 2000],
  damage: [24, 33],
  str: 1225,
  dex: 115,
  int: 575,
  stepSeconds: 0.5,
  wrestling: 130,
  tactics: 125,
  anatomy: 0,
  skills: {
    Meditation: 0,
    'Evaluating Intelligence': 125,
    Magery: 125,
    Poisoning: 0,
    'Resisting Spells': 125,
  },
  armor: 60,
  resists: {
    physical: [60, 85],
    fire: [65, 90],
    cold: [40, 55],
    poison: [40, 60],
    energy: [50, 75],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 104.7,
  petSlots: 5,
  carves: { meat: 19, hides: 30, scales: { amount: 7, colour: 'red', byBody: { 12: 'yellow' } } },
  sound: 362,
  abilities: [castsSpells(), fireBreath()],
  loot: [...lootPack('filthy rich', 4), ...lootPack('gems', 8)],
  since: 'ml',
});
