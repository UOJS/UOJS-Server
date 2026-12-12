import { creature, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Moug-Guur, from Mondain's Legacy on. Goes for people on sight.
 * Its body yields 4 meat. It rummages through corpses.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('moug guur', {
  name: 'Moug-Guur',
  since: 'ml',
  bodies: [18],
  hits: [400, 415],
  damage: [12, 20],
  str: 566,
  dex: 89,
  int: 66,
  stepSeconds: 0.4,
  wrestling: 97,
  tactics: 81,
  skills: { 'Resisting Spells': 72.6 },
  armor: 38,
  resists: {
    physical: [61, 65],
    fire: [16, 19],
    cold: [41, 46],
    poison: [21, 24],
    energy: [19, 25],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 4 },
  sound: 367,
  loot: [
    arcanistScrolls(0, 1),
    ...lootPack('meager'),
    ...lootPack('average'),
    ...lootPack('potions'),
  ],
});
