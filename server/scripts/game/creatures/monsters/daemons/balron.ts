import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A balron. Goes for people on sight, casts spells.
 * No poison up to deadly harms it. Its body yields 1 meat. It rummages through corpses.
 * It carries a longsword.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('balron', {
  name: 'a balron',
  bodies: [40],
  hits: [592, 711],
  damage: [22, 29],
  str: 1086,
  dex: 216,
  int: 201,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 95,
  anatomy: 38,
  skills: {
    'Evaluating Intelligence': 95.1,
    Magery: 97.8,
    Meditation: 37.6,
    'Resisting Spells': 125.3,
  },
  armor: 90,
  resists: {
    physical: [65, 80],
    fire: [60, 80],
    cold: [50, 60],
    poison: [100, 100],
    energy: [40, 50],
  },
  damageTypes: { physical: 50, fire: 25, energy: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  poisonImmune: 3,
  carves: { meat: 1 },
  sound: 357,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('filthy rich', 2),
    ...lootPack('rich'),
    ...lootPack('medium scrolls', 2),
    { item: 'longsword' },
  ],
});
