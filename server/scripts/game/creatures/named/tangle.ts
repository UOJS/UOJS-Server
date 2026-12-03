import { creature, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Tangle, from Mondain's Legacy on. Goes for people on sight.
 * No poison up to lethal harms it.
 * Three times in ten its body holds tainted seeds.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('tangle', {
  name: 'Tangle',
  since: 'ml',
  bodies: [780],
  hue: 0x21,
  hits: [2468, 2733],
  damage: [15, 28],
  str: 893,
  dex: 66,
  int: 52,
  stepSeconds: 1,
  wrestling: 88,
  tactics: 96,
  skills: { 'Resisting Spells': 111.2 },
  armor: 54,
  resists: {
    physical: [50, 57],
    fire: [40, 43],
    cold: [30, 35],
    poison: [61, 69],
    energy: [41, 45],
  },
  damageTypes: { physical: 60, poison: 40 },
  aggroRange: 10,
  poisonImmune: 4,
  loot: [
    arcanistScrolls(1, 3),
    ...lootPack('ultra rich', 3),
    { item: 'tainted seeds', chance: 0.3 },
  ],
});
