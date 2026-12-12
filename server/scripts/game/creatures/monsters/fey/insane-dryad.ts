import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { dryadThink } from './_fey.ts';
import { arcanistScrolls } from '../../named/_arcanist-scrolls.ts';

/**
 * An insane dryad, from Mondain's Legacy on. Goes for people on sight, casts spells.
 * Its body yields 1 meat.
 * Those who fight near it forget the battle at the sight of it, and now and
 * then a man finds his clothing too confining (_fey.ts).
 * One in ten leaves a pet parrot.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('insane dryad', {
  name: 'an insane dryad',
  since: 'ml',
  bodies: [266],
  hue: 0x487,
  hits: [304, 321],
  damage: [11, 20],
  str: 141,
  dex: 160,
  int: 266,
  stepSeconds: 0.4,
  wrestling: 75,
  tactics: 75,
  anatomy: 0,
  skills: { Meditation: 85, 'Evaluating Intelligence': 75, Magery: 75, 'Resisting Spells': 110 },
  armor: 28,
  resists: {
    physical: [40, 50],
    fire: [15, 25],
    cold: [40, 45],
    poison: [30, 40],
    energy: [25, 35],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 1403,
  abilities: [castsSpells()],
  loot: [arcanistScrolls(0, 1), ...lootPack('rich'), { item: 'pet parrot', chance: 0.1 }],
  onThink: dryadThink,
});
