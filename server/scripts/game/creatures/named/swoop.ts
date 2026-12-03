import { creature, lootPack } from '@uojs/server/scripting';
import { setPieceDrop } from '../../items/_item-sets.ts';
import { library } from '../_monster-abilities.ts';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Swoop, from Mondain's Legacy on. Fights only when it is attacked, and stands its ground however hurt.
 * Its body yields 1 meat, 72 feathers. Its Grasping Claw weakens its foe (game/creatures/_monster-abilities.ts).
 * One time in ten its body holds a pet parrot.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('swoop', {
  name: 'Swoop',
  since: 'ml',
  bodies: [5],
  hue: 0xe0,
  hits: [1350, 1550],
  damage: [20, 30],
  str: 125,
  dex: 440,
  int: 83,
  stepSeconds: 0.4,
  wrestling: 130,
  tactics: 130,
  skills: { 'Resisting Spells': 100 },
  armor: 22,
  resists: {
    physical: [75, 90],
    fire: [60, 70],
    cold: [70, 85],
    poison: [55, 60],
    energy: [50, 60],
  },
  aggroRange: 0,
  // It gives a Mondain's Legacy artifact, and such creatures never run from a fight.
  carves: { meat: 1, feathers: 72, meatKind: 'bird' },
  sound: 750,
  abilities: [library('GraspingClaw')],
  loot: [
    arcanistScrolls(0, 1),
    ...lootPack('ultra rich', 2),
    ...lootPack('high scrolls'),
    { item: 'pet parrot', chance: 0.1 },
  ],
  // One time in 40, one of 20 pieces of the item sets in its body.
  onDeath: setPieceDrop(0.025, [
    'assassin chest',
    'assassin arms',
    'death chest',
    'myrmidon arms',
    'myrmidon legs',
    'myrmidon gorget',
    'leafweave gloves',
    'leafweave legs',
    'leafweave pauldrons',
    'paladin gloves',
    'paladin gorget',
    'paladin arms',
    'hunter arms',
    'hunter gloves',
    'hunter legs',
    'hunter chest',
    'greymist arms',
    'greymist gloves',
    'greymist legs',
    'myrmidon chest',
  ]),
});
