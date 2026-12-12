import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A giant tentacle. Goes for people on sight, casts spells.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('giant tentacle', {
  name: 'a giant tentacle',
  bodies: [1245],
  hits: [105, 113],
  damage: [10, 15],
  str: 141,
  dex: 76,
  int: 113,
  stepSeconds: 0.4,
  wrestling: 61,
  tactics: 0,
  anatomy: 1,
  skills: {
    'Resisting Spells': 107,
    Magery: 66.3,
    'Evaluating Intelligence': 66.8,
    Meditation: 100,
  },
  resists: {
    physical: [35, 45],
    fire: [10, 25],
    cold: [10, 25],
    poison: [60, 70],
    energy: [5, 10],
  },
  damageTypes: { physical: 50, cold: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  swims: true,
  sound: 353,
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich')],
  since: 'hs',
});
