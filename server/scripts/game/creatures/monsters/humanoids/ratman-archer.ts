import { creature, lootPack } from '@uojs/server/scripting';
import { RATMAN_NAMES, namedFrom } from './_tribal-names.ts';

/**
 * A ratman. Goes for people on sight, fights from a distance.
 * Its body yields 8 hides. It rummages through corpses.
 * It carries fifty to seventy arrows.
 * Each is called by a name of its people's (_tribal-names.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ratman archer', {
  name: 'a ratman',
  bodies: [142],
  hits: [88, 108],
  damage: [4, 10],
  str: 163,
  dex: 116,
  int: 128,
  stepSeconds: 0.4,
  wrestling: 63,
  tactics: 63,
  anatomy: 80,
  skills: { Archery: 85.1, 'Resisting Spells': 77.6 },
  armor: 56,
  resists: {
    physical: [40, 55],
    fire: [10, 20],
    cold: [10, 20],
    poison: [10, 20],
    energy: [10, 20],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  ranged: { range: 10, effect: 0x0f42 },
  carves: { hides: 8 },
  sound: 437,
  loot: [...lootPack('rich'), { item: 'arrow', amount: [50, 70] }],
  onSpawn: namedFrom(RATMAN_NAMES),
});
