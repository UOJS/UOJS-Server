import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A white wyrm, in either of its two shapes. Goes for people on sight, casts spells.
 * It can be tamed, by a tamer of 96.3 or better, and takes three of its
 * master's hands. Its body yields 19 meat, 20 barbed hides. It carries one
 * to five gems (three here).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('white wyrm', {
  name: 'a white wyrm',
  bodies: [180, 49],
  hits: [433, 456],
  damage: [17, 25],
  str: 741,
  dex: 116,
  int: 406,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 99,
  skills: { 'Evaluating Intelligence': 99.6, Magery: 99.6, 'Resisting Spells': 99.6 },
  armor: 64,
  resists: {
    physical: [55, 70],
    fire: [15, 25],
    cold: [80, 90],
    poison: [40, 50],
    energy: [40, 50],
  },
  damageTypes: { physical: 50, cold: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  fame: 18000,
  karma: -18000,
  treasureLevel: 4,
  taming: 96.3,
  petSlots: 3,
  carves: { meat: 19, hides: 20, scales: { amount: 9, colour: 'white' }, dragonBlood: 8 },
  hideKind: 'barbed',
  sound: 362,
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich', 2), ...lootPack('average'), ...lootPack('gems', [1, 5])],
});
