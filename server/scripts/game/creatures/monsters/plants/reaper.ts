import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A reaper. Goes for people on sight, casts spells.
 * No poison up to greater harms it.
 * It carries ten logs and five mandrake root.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('reaper', {
  name: 'a reaper',
  bodies: [47],
  hits: [40, 129],
  damage: [9, 11],
  str: 141,
  dex: 71,
  int: 176,
  stepSeconds: 0.4,
  wrestling: 55,
  tactics: 53,
  skills: { 'Evaluating Intelligence': 95.1, Magery: 95.1, 'Resisting Spells': 112.6 },
  armor: 40,
  resists: {
    physical: [35, 45],
    fire: [15, 25],
    cold: [10, 20],
    poison: [40, 50],
    energy: [30, 40],
  },
  damageTypes: { physical: 80, poison: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 2,
  sound: 442,
  abilities: [castsSpells()],
  loot: [...lootPack('average'), { item: 'log', amount: 10 }, { item: 'mandrake root', amount: 5 }],
});
