import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * Vasanord, from Stygian Abyss on. Goes on sight for those whose karma is above nothing, casts spells.
 * No poison up to lethal harms it.
 * It carries thirty daemon bones.
 * Three in five leave two tainted seeds.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('vasanord', {
  name: 'vasanord',
  bodies: [780],
  hits: [5000, 5200],
  damage: [10, 23],
  str: 837,
  dex: 58,
  int: 43,
  stepSeconds: 1,
  wrestling: 76,
  tactics: 80,
  skills: { 'Resisting Spells': 75.3, 'Evaluating Intelligence': 109.8, Magery: 101.2 },
  armor: 28,
  resists: {
    physical: [30, 50],
    fire: [20, 50],
    cold: [20, 40],
    poison: [100, 100],
    energy: [20, 50],
  },
  damageTypes: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  goesFor: 'good',
  since: 'sa',
  poisonImmune: 4,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('ultra rich', 2),
    { item: 'daemon bone', amount: 30 },
    { item: 'tainted seeds', amount: 2, chance: 0.6 },
  ],
});
