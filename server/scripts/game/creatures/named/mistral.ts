import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Mistral, from Mondain's Legacy on. Goes for people on sight, casts spells.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('mistral', {
  name: 'Mistral',
  since: 'ml',
  bodies: [13],
  hue: 0x39c,
  hits: [386, 609],
  damage: [17, 20],
  str: 168,
  dex: 232,
  int: 130,
  stepSeconds: 0.4,
  wrestling: 102,
  tactics: 114,
  skills: { 'Evaluating Intelligence': 97, Magery: 106.9, 'Resisting Spells': 108.7 },
  armor: 40,
  resists: {
    physical: [55, 64],
    fire: [36, 40],
    cold: [33, 39],
    poison: [30, 39],
    energy: [49, 53],
  },
  damageTypes: { energy: 20, cold: 40, physical: 40 },
  aggroRange: 10,
  bleedImmune: true,
  sound: 263,
  abilities: [castsSpells()],
  loot: [
    arcanistScrolls(0, 1),
    ...lootPack('average'),
    ...lootPack('meager'),
    ...lootPack('low scrolls'),
    ...lootPack('medium scrolls'),
  ],
});
