import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Master Mikael, from Mondain's Legacy on. Goes for people on sight, casts spells.
 * No poison up to regular harms it.
 * His body may hold disintegrating thesis notes (15 in a hundred) and a pet parrot (one in ten).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('master mikael', {
  name: 'Master Mikael',
  since: 'ml',
  bodies: [148],
  hue: 0x8fd,
  hits: [789, 1014],
  damage: [11, 19],
  str: 108,
  dex: 96,
  int: 262,
  stepSeconds: 0.4,
  wrestling: 84,
  tactics: 85,
  skills: { 'Evaluating Intelligence': 100.7, Magery: 105.9, 'Resisting Spells': 98.6 },
  armor: 38,
  resists: {
    physical: [55, 59],
    fire: [40, 46],
    cold: [72, 80],
    poison: [44, 49],
    energy: [50, 57],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 1,
  sound: 451,
  abilities: [castsSpells()],
  loot: [
    arcanistScrolls(0, 1),
    ...lootPack('ultra rich', 2),
    ...lootPack('medium scrolls', 2),
    ...lootPack('high scrolls', 2),
    { item: 'disintegrating thesis notes', chance: 0.15 },
    { item: 'pet parrot', chance: 0.1 },
  ],
});
