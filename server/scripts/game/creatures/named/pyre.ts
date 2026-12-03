import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Pyre, from Mondain's Legacy on. Fights only when it is attacked, casts spells.
 * It can be tamed, by a tamer of 102 or better. Its body yields 1 meat, 36 feathers.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('pyre', {
  name: 'Pyre',
  since: 'ml',
  bodies: [832],
  hue: 0x489,
  hits: [1783, 1939],
  damage: [30, 30],
  str: 608,
  dex: 455,
  int: 744,
  stepSeconds: 0.4,
  wrestling: 126,
  tactics: 116,
  skills: {
    'Evaluating Intelligence': 110.3,
    Magery: 124.8,
    Meditation: 105,
    'Resisting Spells': 150.4,
    'Detecting Hidden': 75,
    Poisoning: 123.4,
  },
  armor: 60,
  resists: { physical: [65, 65], fire: [72, 75], poison: [36, 41], energy: [50, 51] },
  damageTypes: { physical: 50, fire: 50 },
  aggroRange: 0,
  taming: 102,
  eats: ['meat'],
  petSlots: 4,
  carves: { meat: 1, feathers: 36, meatKind: 'bird' },
  sound: 143,
  abilities: [castsSpells()],
  loot: [arcanistScrolls(0, 1), ...lootPack('ultra rich', 3)],
});
