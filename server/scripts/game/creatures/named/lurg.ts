import { creature, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Lurg, from Mondain's Legacy on. Goes for people on sight.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lurg', {
  name: 'Lurg',
  since: 'ml',
  bodies: [267],
  hue: 0x455,
  hits: [3034, 3189],
  damage: [16, 19],
  str: 605,
  dex: 170,
  int: 98,
  stepSeconds: 0.4,
  wrestling: 127,
  tactics: 114,
  anatomy: 117,
  skills: { 'Resisting Spells': 80.3, Healing: 94.6 },
  armor: 28,
  resists: {
    physical: [50, 53],
    fire: [45, 47],
    cold: [56, 60],
    poison: [50, 60],
    energy: [41, 56],
  },
  aggroRange: 10,
  sound: 1439,
  loot: [arcanistScrolls(0, 1), ...lootPack('ultra rich', 2)],
});
