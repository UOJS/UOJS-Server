import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Master Jonath, from Mondain's Legacy on. Goes for people on sight, casts spells.
 * No poison up to regular harms it.
 * His body may hold disintegrating thesis notes (15 in a hundred) and a pet parrot (one in twenty).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('master jonath', {
  name: 'Master Jonath',
  since: 'ml',
  bodies: [148],
  hue: 0x455,
  hits: [766, 920],
  damage: [10, 15],
  str: 120,
  dex: 104,
  int: 246,
  stepSeconds: 0.4,
  wrestling: 85,
  tactics: 92,
  skills: { 'Evaluating Intelligence': 103.3, Magery: 103.3, 'Resisting Spells': 102.8 },
  armor: 38,
  resists: {
    physical: [55, 60],
    fire: [43, 49],
    cold: [45, 80],
    poison: [41, 45],
    energy: [54, 55],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 1,
  sound: 451,
  abilities: [castsSpells()],
  loot: [
    arcanistScrolls(0, 1),
    ...lootPack('ultra rich', 3),
    ...lootPack('medium scrolls', 2),
    ...lootPack('high scrolls', 2),
    { item: 'disintegrating thesis notes', chance: 0.15 },
    { item: 'pet parrot', chance: 0.05 },
  ],
});
