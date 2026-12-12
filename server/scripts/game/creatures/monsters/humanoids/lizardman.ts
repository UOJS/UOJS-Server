import { creature, lootPack } from '@uojs/server/scripting';
import { LIZARDMAN_NAMES, namedFrom } from './_tribal-names.ts';

/**
 * A lizardman. Goes for people on sight.
 * Its body yields 1 meat, 12 hides. It rummages through corpses.
 * Each is called by a name of its people's (_tribal-names.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lizardman', {
  name: 'a lizardman',
  bodies: [35, 36],
  hits: [58, 72],
  damage: [5, 7],
  str: 108,
  dex: 96,
  int: 48,
  stepSeconds: 0.4,
  wrestling: 60,
  tactics: 68,
  skills: { 'Resisting Spells': 47.6 },
  armor: 28,
  resists: { physical: [25, 30], fire: [5, 10], cold: [5, 10], poison: [10, 20] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 1, hides: 12 },
  sound: 417,
  loot: [...lootPack('meager')],
  onSpawn: namedFrom(LIZARDMAN_NAMES),
});
