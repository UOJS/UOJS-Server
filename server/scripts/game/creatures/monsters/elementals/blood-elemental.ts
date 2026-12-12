import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A blood elemental. Goes for people on sight, casts spells.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('blood elemental', {
  name: 'a blood elemental',
  bodies: [159],
  hits: [316, 369],
  damage: [17, 27],
  str: 571,
  dex: 76,
  int: 288,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 90,
  skills: {
    'Evaluating Intelligence': 92.6,
    Magery: 92.6,
    Meditation: 30.2,
    'Resisting Spells': 87.6,
  },
  armor: 60,
  resists: {
    physical: [55, 65],
    fire: [20, 30],
    cold: [40, 50],
    poison: [50, 60],
    energy: [30, 40],
  },
  damageTypes: { physical: 0, poison: 50, energy: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 278,
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich'), ...lootPack('rich')],
});
