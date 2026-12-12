import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { changeling } from './_changelings.ts';
import { arcanistScrolls } from '../../named/_arcanist-scrolls.ts';

/**
 * A changeling, from Mondain's Legacy on. Goes for people on sight, casts spells.
 * Fighting a player, it may take their shape and a likeness of what they wear (_changelings.ts).
 * It carries thirty-five arrows, twenty-five bolts and two of one gem.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('changeling', {
  name: 'a changeling',
  since: 'ml',
  bodies: [264],
  hits: [201, 211],
  damage: [9, 15],
  str: 71,
  dex: 237,
  int: 358,
  stepSeconds: 0.4,
  wrestling: 11,
  tactics: 105,
  skills: {
    'Resisting Spells': 126.9,
    Magery: 95.6,
    'Evaluating Intelligence': 95.2,
    Meditation: 95.1,
    Spellweaving: 95.5,
  },
  resists: {
    physical: [81, 90],
    fire: [40, 50],
    cold: [40, 49],
    poison: [40, 50],
    energy: [43, 50],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sounds: { idle: 0x470, anger: 0x46e, attack: 0x46d, hurt: 0x471, death: 0x46f },
  abilities: [castsSpells()],
  loot: [
    arcanistScrolls(0, 1),
    ...lootPack('rich', 3),
    ...lootPack('low scrolls'),
    ...lootPack('medium scrolls'),
    { item: 'arrow', amount: 35 },
    { item: 'bolt', amount: 25 },
    { ...lootPack('gems')[0]!, amount: 2 },
  ],
  ...changeling,
});
