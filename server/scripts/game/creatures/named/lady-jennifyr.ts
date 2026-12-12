import { creature, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Lady Jennifyr, from Mondain's Legacy on. Goes for people on sight.
 * Her body may hold disintegrating thesis notes (15 in a hundred) and a pet parrot (one in ten).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lady jennifyr', {
  name: 'Lady Jennifyr',
  since: 'ml',
  bodies: [147],
  hue: 0x76d,
  hits: [1113, 1285],
  damage: [15, 25],
  str: 259,
  dex: 105,
  int: 73,
  stepSeconds: 0.4,
  wrestling: 133,
  tactics: 135,
  anatomy: 133,
  skills: { 'Resisting Spells': 110.8 },
  armor: 40,
  resists: {
    physical: [56, 65],
    fire: [41, 49],
    cold: [71, 80],
    poison: [41, 50],
    energy: [50, 58],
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
