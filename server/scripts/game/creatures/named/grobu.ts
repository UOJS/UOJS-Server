import { creature, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Grobu, from Mondain's Legacy on. Fights only when it is attacked, hunts with its pack (bear), runs when badly hurt.
 * Its body yields 1 meat, 12 hides.
 * Its body holds its fur, for Sanctuary's quest.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('grobu', {
  name: 'Grobu',
  since: 'ml',
  bodies: [211],
  hue: 0x455,
  hits: [1235, 1299],
  damage: [15, 18],
  str: 201,
  dex: 141,
  int: 51,
  stepSeconds: 0.4,
  wrestling: 108,
  tactics: 106,
  skills: { 'Resisting Spells': 75 },
  armor: 24,
  resists: {
    physical: [40, 45],
    cold: [32, 35],
    poison: [25, 30],
    fire: [20, 40],
    energy: [22, 34],
  },
  aggroRange: 0,
  flees: 0.1,
  carves: { meat: 1, hides: 12 },
  sound: 163,
  pack: 'bear',
  loot: [arcanistScrolls(0, 1), ...lootPack('filthy rich', 2), { item: 'grobus fur' }],
});
