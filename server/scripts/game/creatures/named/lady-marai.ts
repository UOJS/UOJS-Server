import { creature, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Lady Marai, from Mondain's Legacy on. Goes for people on sight.
 * Her body may hold disintegrating thesis notes (15 in a hundred) and a pet parrot (one in ten).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lady marai', {
  name: 'Lady Marai',
  since: 'ml',
  bodies: [147],
  hue: 0x21,
  hits: [694, 846],
  damage: [15, 25],
  str: 263,
  dex: 118,
  int: 77,
  stepSeconds: 0.4,
  wrestling: 132,
  tactics: 132,
  anatomy: 131,
  skills: { 'Resisting Spells': 110.6 },
  armor: 40,
  resists: {
    physical: [55, 65],
    fire: [40, 50],
    cold: [70, 80],
    poison: [40, 50],
    energy: [50, 60],
  },
  damageTypes: { physical: 40, cold: 60 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 451,
  loot: [
    arcanistScrolls(0, 1),
    ...lootPack('ultra rich', 3),
    { item: 'disintegrating thesis notes', chance: 0.15 },
    { item: 'pet parrot', chance: 0.1 },
  ],
});
