import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * An ophidian matriarch. Goes for people on sight, casts spells.
 * No poison up to greater harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ophidian matriarch', {
  name: 'an ophidian matriarch',
  bodies: [87],
  hits: [250, 303],
  damage: [11, 13],
  str: 461,
  dex: 106,
  int: 411,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 60,
  skills: {
    'Evaluating Intelligence': 95.1,
    Magery: 95.1,
    Meditation: 15.2,
    'Resisting Spells': 95.1,
  },
  armor: 50,
  resists: {
    physical: [45, 55],
    fire: [30, 40],
    cold: [35, 45],
    poison: [40, 50],
    energy: [35, 45],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 2,
  sound: 644,
  abilities: [castsSpells()],
  loot: [...lootPack('rich'), ...lootPack('average', 2), ...lootPack('medium scrolls', 2)],
});
