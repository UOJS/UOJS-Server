import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * Ice Wyrm. Goes for people on sight, casts spells.
 * Its body yields 20 meat, 25 hides. It rummages through corpses.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ice wyrm', {
  name: 'Ice Wyrm',
  bodies: [180],
  hue: 0xaa9,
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
    cold: [100, 100],
    poison: [40, 50],
    energy: [40, 50],
  },
  damageTypes: { physical: 50, cold: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 20, hides: 25, scales: { amount: 9, colour: 'white' }, dragonBlood: 8 },
  sound: 362,
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich', 2), ...lootPack('average')],
  since: 'hs',
});
