import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * The Sphynx. Fights only when it is attacked, casts spells.
 * It came with Age of Shadows, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('sphynx', {
  name: 'The Sphynx',
  since: 'aos',
  bodies: [788],
  hits: [1001, 1200],
  damage: [10, 15],
  str: 1101,
  dex: 186,
  int: 351,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 95,
  anatomy: 38,
  skills: {
    'Resisting Spells': 125.3,
    Magery: 97.8,
    'Evaluating Intelligence': 95.1,
    Meditation: 107.6,
    'Detecting Hidden': 100,
  },
  resists: {
    physical: [60, 80],
    fire: [30, 50],
    cold: [40, 60],
    poison: [40, 50],
    energy: [40, 50],
  },
  damageTypes: { physical: 85, energy: 15 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  gold: [1000, 1200],
  abilities: [castsSpells()],
  loot: [...lootPack('rich', 2)],
});
