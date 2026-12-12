import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { library } from '../_monster-abilities.ts';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * An irk, from Mondain's Legacy on. Goes for people on sight, casts spells.
 * Its blows may burn with Angry Fire (game/creatures/_monster-abilities.ts).
 * One time in forty its body holds a pair of paladin gloves, of the item sets.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('irk', {
  name: 'an irk',
  since: 'ml',
  bodies: [264],
  hits: [1006, 1064],
  damage: [14, 20],
  str: 103,
  dex: 310,
  int: 487,
  stepSeconds: 0.4,
  wrestling: 122,
  tactics: 126,
  skills: {
    'Resisting Spells': 149.1,
    Magery: 114.3,
    'Evaluating Intelligence': 114.2,
    Meditation: 114,
  },
  resists: {
    physical: [80, 90],
    fire: [40, 50],
    cold: [40, 50],
    poison: [41, 50],
    energy: [40, 49],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  abilities: [castsSpells(), library('AngryFire')],
  loot: [
    arcanistScrolls(0, 1),
    ...lootPack('ultra rich', 2),
    { item: 'paladin gloves', chance: 0.025 },
  ],
  // Its body holds Irk's brain, for the Twisted Weald's altar: 25 times in a hundred.
  onDeath(_self, _killer, corpse) {
    if (Math.random() < 0.25) corpse?.add('irks brain');
  },
  sounds: { idle: 0x470, anger: 0x46e, attack: 0x46d, hurt: 0x471, death: 0x46f },
});
