import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { library } from '../_monster-abilities.ts';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * A guile, from Mondain's Legacy on. Goes for people on sight, casts spells.
 * It steals life with its blows (game/creatures/_monster-abilities.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('guile', {
  name: 'a guile',
  since: 'ml',
  bodies: [264],
  hits: [1013, 1058],
  damage: [14, 20],
  str: 134,
  dex: 305,
  int: 478,
  stepSeconds: 0.4,
  wrestling: 15,
  tactics: 117,
  skills: {
    'Resisting Spells': 151.4,
    Magery: 114.2,
    'Evaluating Intelligence': 114.2,
    Meditation: 114.6,
  },
  resists: {
    physical: [80, 90],
    fire: [43, 46],
    cold: [42, 44],
    poison: [42, 50],
    energy: [47, 50],
  },
  aggroRange: 10,
  abilities: [castsSpells(), library('StealLife')],
  loot: [arcanistScrolls(0, 1), ...lootPack('ultra rich', 2)],
  sounds: { idle: 0x470, anger: 0x46e, attack: 0x46d, hurt: 0x471, death: 0x46f },
});
