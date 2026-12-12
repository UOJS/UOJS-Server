import { creature, lootPack, poisonBite } from '@uojs/server/scripting';
import { setPieceDrop } from '../../items/_item-sets.ts';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Lady Lissith, from Mondain's Legacy on. Goes for people on sight, poisons with its blows (deadly).
 * No poison up to deadly harms it.
 * Her body may hold a pet parrot (one in ten).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lady lissith', {
  name: 'Lady Lissith',
  since: 'ml',
  bodies: [157],
  hue: 0x452,
  hits: [245, 375],
  damage: [15, 22],
  str: 106,
  dex: 134,
  int: 72,
  stepSeconds: 0.4,
  wrestling: 116,
  tactics: 111,
  anatomy: 88,
  skills: { Poisoning: 104.8, 'Resisting Spells': 87.2 },
  armor: 24,
  resists: {
    physical: [40, 50],
    fire: [31, 39],
    cold: [30, 40],
    poison: [71, 80],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 3,
  sound: 904,
  abilities: [poisonBite({ level: 3, chance: 0.5 })],
  loot: [arcanistScrolls(0, 1), ...lootPack('ultra rich', 2), { item: 'pet parrot', chance: 0.1 }],
  // Its body holds Lady Lissith's silk, for the Twisted Weald's altar: 45 times in a hundred.
  onDeath(_self, _killer, corpse) {
    if (Math.random() < 0.45) corpse?.add('lissiths silk');
    // One time in 40, a piece of the item sets.
    setPieceDrop(0.025, ['greymist chest'])(undefined, undefined, corpse);
  },
});
