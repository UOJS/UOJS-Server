import { creature, castsSpells, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * An acid elemental. Goes for people on sight, casts spells, poisons with its blows (lethal).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('toxic elemental', {
  name: 'an acid elemental',
  bodies: [158],
  hits: [196, 213],
  damage: [9, 15],
  str: 341,
  dex: 76,
  int: 283,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 85,
  anatomy: 45,
  skills: { 'Evaluating Intelligence': 77.6, Magery: 77.6, 'Resisting Spells': 67.6 },
  armor: 40,
  resists: {
    physical: [45, 55],
    fire: [40, 50],
    cold: [20, 30],
    poison: [10, 20],
    energy: [30, 40],
  },
  damageTypes: { physical: 25, fire: 50, energy: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  treasureLevel: 2,
  bleedImmune: true,
  sound: 278,
  abilities: [castsSpells(), poisonBite({ level: 4, chance: 0.6 })],
  loot: [...lootPack('rich'), ...lootPack('average')],
});
