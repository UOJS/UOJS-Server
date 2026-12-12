import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * An arcane daemon. Goes for people on sight, casts spells.
 * No poison up to deadly harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('arcane daemon', {
  name: 'an arcane daemon',
  bodies: [784],
  hits: [101, 115],
  damage: [12, 16],
  str: 141,
  dex: 136,
  int: 326,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 75,
  skills: {
    'Resisting Spells': 90.1,
    Magery: 85.1,
    'Evaluating Intelligence': 75.1,
    Meditation: 75.1,
  },
  armor: 55,
  resists: {
    physical: [50, 60],
    fire: [70, 80],
    cold: [10, 20],
    poison: [50, 60],
    energy: [30, 40],
  },
  damageTypes: { physical: 80, fire: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 3,
  sound: 1149,
  abilities: [castsSpells()],
  loot: [...lootPack('average', 2)],
  since: 'aos',
});
