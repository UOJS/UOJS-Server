import { creature, lootPack } from '@uojs/server/scripting';
import { lifeDrain } from '../_monster-abilities.ts';
import { setPieceDrop } from '../../items/_item-sets.ts';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Sir Patrick, from Mondain's Legacy on. Goes for people on sight, drains the life of those about it.
 * His body may hold disintegrating thesis notes (15 in a hundred).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('sir patrick', {
  name: 'Sir Patrick',
  since: 'ml',
  bodies: [147],
  hue: 0x47e,
  hits: [616, 884],
  damage: [15, 25],
  str: 264,
  dex: 115,
  int: 68,
  stepSeconds: 0.4,
  wrestling: 131,
  tactics: 136,
  anatomy: 132,
  skills: { 'Resisting Spells': 110.4 },
  armor: 40,
  resists: {
    physical: [55, 62],
    fire: [40, 48],
    cold: [71, 80],
    poison: [40, 50],
    energy: [50, 60],
  },
  damageTypes: { physical: 40, cold: 60 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 451,
  abilities: [lifeDrain()],
  loot: [
    arcanistScrolls(0, 1),
    ...lootPack('ultra rich', 2),
    { item: 'disintegrating thesis notes', chance: 0.15 },
  ],
  // One time in 20, its set piece in its body.
  onDeath: setPieceDrop(0.05, ['assassin chest']),
});
