import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A fire elemental. Goes for people on sight, casts spells.
 * It carries three sulfurous ash.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('fire elemental', {
  name: 'a fire elemental',
  bodies: [15],
  hits: [76, 93],
  damage: [7, 9],
  str: 141,
  dex: 176,
  int: 113,
  stepSeconds: 0.4,
  wrestling: 85,
  tactics: 90,
  skills: { 'Evaluating Intelligence': 67.6, Magery: 67.6, 'Resisting Spells': 90.1 },
  armor: 40,
  resists: {
    physical: [35, 45],
    fire: [60, 80],
    cold: [5, 10],
    poison: [30, 40],
    energy: [30, 40],
  },
  damageTypes: { physical: 25, fire: 75 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 838,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('average'),
    ...lootPack('meager'),
    ...lootPack('gems'),
    { item: 0x0f8c, amount: 3 },
  ],
});
