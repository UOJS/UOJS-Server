import { creature, castsSpells, lootPack, manaDrain } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * A spite, from Mondain's Legacy on. Goes for people on sight, casts spells, drains mana with its blows.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('spite', {
  name: 'a spite',
  since: 'ml',
  bodies: [264],
  hits: [1013, 1052],
  damage: [14, 20],
  str: 134,
  dex: 305,
  int: 478,
  stepSeconds: 0.4,
  wrestling: 15,
  tactics: 117,
  skills: {
    'Resisting Spells': 151.4,
    Magery: 113.8,
    'Evaluating Intelligence': 114.2,
    Meditation: 114.6,
  },
  resists: {
    physical: [85, 90],
    fire: [41, 46],
    cold: [40, 44],
    poison: [42, 46],
    energy: [45, 47],
  },
  aggroRange: 10,
  abilities: [castsSpells(), manaDrain()],
  loot: [arcanistScrolls(0, 1), ...lootPack('ultra rich', 2)],
  sounds: { idle: 0x470, anger: 0x46e, attack: 0x46d, hurt: 0x471, death: 0x46f },
});
