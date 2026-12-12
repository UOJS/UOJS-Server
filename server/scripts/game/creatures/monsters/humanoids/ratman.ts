import { creature, lootPack } from '@uojs/server/scripting';
import { RATMAN_NAMES, namedFrom } from './_tribal-names.ts';

/**
 * A ratman. Goes for people on sight.
 * Its body yields 8 hides. It rummages through corpses.
 * Each is called by a name of its people's (_tribal-names.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ratman', {
  name: 'a ratman',
  bodies: [42],
  hits: [58, 72],
  damage: [4, 5],
  str: 108,
  dex: 91,
  int: 48,
  stepSeconds: 0.4,
  wrestling: 63,
  tactics: 63,
  skills: { 'Resisting Spells': 47.6 },
  armor: 28,
  resists: {
    physical: [25, 30],
    fire: [10, 20],
    cold: [10, 20],
    poison: [10, 20],
    energy: [10, 20],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { hides: 8 },
  sound: 437,
  loot: [...lootPack('meager')],
  onSpawn: namedFrom(RATMAN_NAMES),
});
