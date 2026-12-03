import { creature, lootPack, poisonBite } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Silk, from Mondain's Legacy on. Goes for people on sight, poisons with its blows (deadly).
 * No poison up to deadly harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('silk', {
  name: 'Silk',
  since: 'ml',
  bodies: [157],
  hue: 0x47e,
  hits: [279, 378],
  damage: [15, 22],
  str: 106,
  dex: 141,
  int: 83,
  stepSeconds: 0.4,
  wrestling: 119,
  tactics: 110,
  anatomy: 94,
  skills: { Poisoning: 112.6, 'Resisting Spells': 86.7 },
  armor: 24,
  resists: {
    physical: [40, 50],
    fire: [30, 39],
    cold: [30, 40],
    poison: [70, 76],
    energy: [30, 40],
  },
  aggroRange: 10,
  poisonImmune: 3,
  sound: 904,
  abilities: [poisonBite({ level: 3, chance: 0.5 })],
  loot: [arcanistScrolls(0, 1), ...lootPack('ultra rich', 2)],
});
