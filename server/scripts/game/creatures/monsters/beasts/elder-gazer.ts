import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * An elder gazer. Goes for people on sight, casts spells.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('elder gazer', {
  name: 'an elder gazer',
  bodies: [22],
  hits: [178, 195],
  damage: [8, 19],
  str: 311,
  dex: 96,
  int: 338,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 90,
  anatomy: 81,
  skills: { 'Evaluating Intelligence': 95.1, Magery: 95.1, 'Resisting Spells': 122.6 },
  armor: 50,
  resists: {
    physical: [45, 55],
    fire: [60, 70],
    cold: [40, 50],
    poison: [40, 50],
    energy: [40, 50],
  },
  damageTypes: { physical: 50, energy: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 377,
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich')],
});
