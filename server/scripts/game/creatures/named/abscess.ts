import { creature, fireBreath, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Abscess, from Mondain's Legacy on. Goes for people on sight, breathes fire.
 * Its body yields 19 meat, 40 hides.
 * Its body holds its tail, for Heartwood's A Tale of Tail.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('abscess', {
  name: 'Abscess',
  since: 'ml',
  bodies: [265],
  hue: 0x8fd,
  hits: [7470, 7540],
  damage: [26, 31],
  str: 858,
  dex: 128,
  int: 135,
  stepSeconds: 0.4,
  wrestling: 138,
  tactics: 126,
  anatomy: 93,
  skills: { 'Resisting Spells': 111 },
  resists: {
    physical: [65, 75],
    fire: [70, 80],
    cold: [25, 35],
    poison: [35, 45],
    energy: [35, 45],
  },
  damageTypes: { physical: 60, fire: 10, cold: 10, poison: 10, energy: 10 },
  aggroRange: 10,
  carves: { meat: 19, hides: 40 },
  sound: 362,
  abilities: [fireBreath()],
  loot: [arcanistScrolls(1, 2), ...lootPack('ultra rich', 4), { item: 'abscess tail' }],
});
