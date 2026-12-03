import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Flurry, from Mondain's Legacy on. Goes for people on sight, casts spells.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('flurry', {
  name: 'Flurry',
  since: 'ml',
  bodies: [13],
  hue: 0x3,
  hits: [474, 477],
  damage: [10, 15],
  str: 172,
  dex: 241,
  int: 165,
  stepSeconds: 0.4,
  wrestling: 106,
  tactics: 116,
  skills: { 'Evaluating Intelligence': 99.7, Magery: 107, 'Resisting Spells': 108.4 },
  armor: 54,
  resists: {
    physical: [56, 57],
    fire: [38, 44],
    cold: [40, 45],
    poison: [31, 37],
    energy: [39, 41],
  },
  damageTypes: { energy: 20, cold: 80 },
  aggroRange: 10,
  bleedImmune: true,
  sound: 655,
  abilities: [castsSpells()],
  loot: [
    arcanistScrolls(0, 1),
    ...lootPack('rich', 10),
    ...lootPack('meager'),
    ...lootPack('low scrolls'),
    ...lootPack('medium scrolls'),
  ],
});
