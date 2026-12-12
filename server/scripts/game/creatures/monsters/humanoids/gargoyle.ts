import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A gargoyle. Goes for people on sight, casts spells.
 * Its body yields 1 meat.
 * One in forty carries a gargoyle's pickaxe, and each one to four gems.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('gargoyle', {
  name: 'a gargoyle',
  bodies: [4],
  hits: [88, 105],
  damage: [7, 14],
  str: 161,
  dex: 86,
  int: 93,
  stepSeconds: 0.4,
  wrestling: 60,
  tactics: 60,
  skills: { 'Evaluating Intelligence': 77.6, Magery: 77.6, 'Resisting Spells': 77.6 },
  armor: 32,
  resists: { physical: [30, 35], fire: [25, 35], cold: [5, 10], poison: [15, 25] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 372,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('average'),
    ...lootPack('medium scrolls'),
    ...lootPack('gems', [1, 4]),
    { item: "gargoyle's pickaxe", chance: 0.025 },
  ],
});
