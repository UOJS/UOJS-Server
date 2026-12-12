import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { changeling } from './_changelings.ts';

/**
 * A renegade changeling, from Mondain's Legacy on. Goes for people on sight, casts spells.
 * Fighting a player, it may take their shape and a likeness of what they wear (_changelings.ts).
 * It carries 35 arrows, 25 bolts and two gems.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('renegade changeling', {
  name: 'a renegade changeling',
  bodies: [264],
  hits: [2500, 3000],
  damage: [22, 24],
  str: 190,
  dex: 315,
  int: 525,
  stepSeconds: 0.4,
  wrestling: 125,
  tactics: 125,
  skills: {
    'Resisting Spells': 135,
    Magery: 115,
    'Evaluating Intelligence': 115,
    Meditation: 115,
    Spellweaving: 95.5,
  },
  resists: {
    physical: [80, 90],
    fire: [40, 50],
    cold: [40, 50],
    poison: [40, 50],
    energy: [40, 50],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  since: 'ml',
  sound: 1136,
  sounds: { idle: 0x470, anger: 0x46e, attack: 0x46d, hurt: 0x471, death: 0x46f },
  abilities: [castsSpells()],
  loot: [
    ...lootPack('ultra rich', 3),
    { item: 'arrow', amount: 35 },
    { item: 'bolt', amount: 25 },
    ...lootPack('gems', 2),
  ],
  ...changeling,
});
