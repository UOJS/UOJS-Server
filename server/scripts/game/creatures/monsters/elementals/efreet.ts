import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * An efreet. Goes for people on sight, casts spells.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('efreet', {
  name: 'an efreet',
  bodies: [131],
  hits: [196, 213],
  damage: [11, 13],
  str: 341,
  dex: 276,
  int: 183,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 70,
  skills: { 'Evaluating Intelligence': 67.6, Magery: 67.6, 'Resisting Spells': 67.6 },
  armor: 56,
  resists: { physical: [50, 60], fire: [60, 70], poison: [30, 40], energy: [40, 50] },
  damageTypes: { physical: 0, fire: 50, energy: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 768,
  abilities: [castsSpells()],
  loot: [...lootPack('rich'), ...lootPack('average'), ...lootPack('gems')],
});
