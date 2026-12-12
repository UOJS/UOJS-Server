import { creature, lootPack, poisonBite } from '@uojs/server/scripting';
import { setPieceDrop } from '../../items/_item-sets.ts';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Lady Sabrix, from Mondain's Legacy on. Goes for people on sight, poisons with its blows (deadly).
 * No poison up to deadly harms it.
 * Her body may hold a pet parrot (one in ten).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lady sabrix', {
  name: 'Lady Sabrix',
  since: 'ml',
  bodies: [157],
  hue: 0x497,
  hits: [233, 361],
  damage: [15, 22],
  str: 106,
  dex: 132,
  int: 74,
  stepSeconds: 0.4,
  wrestling: 116,
  tactics: 111,
  anatomy: 87,
  skills: { Poisoning: 107.3, 'Resisting Spells': 87.3 },
  armor: 24,
  resists: {
    physical: [40, 50],
    fire: [30, 40],
    cold: [30, 39],
    poison: [70, 80],
    energy: [35, 44],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 3,
  sound: 904,
  abilities: [poisonBite({ level: 3, chance: 0.5 })],
  loot: [arcanistScrolls(0, 1), ...lootPack('ultra rich', 2), { item: 'pet parrot', chance: 0.1 }],
  // Its body holds Lady Sabrix's eye, for the Twisted Weald's altar: 20 times in a hundred.
  onDeath(_self, _killer, corpse) {
    if (Math.random() < 0.2) corpse?.add('sabrixs eye');
    // One time in 4, a piece of the item sets.
    setPieceDrop(0.25, ['paladin arms', 'hunter legs'])(undefined, undefined, corpse);
  },
});
