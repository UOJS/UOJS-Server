import { creature, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Thrasher, from Mondain's Legacy on. Goes for people on sight.
 * Its body yields 1 meat, 48 hides.
 * Its body holds its tail, for Heartwood's quest.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('thrasher', {
  name: 'Thrasher',
  since: 'ml',
  bodies: [206],
  hue: 0x497,
  hits: [260, 984],
  damage: [15, 25],
  str: 210,
  dex: 104,
  int: 41,
  stepSeconds: 0.2,
  wrestling: 110,
  tactics: 108,
  skills: { 'Resisting Spells': 110.5 },
  resists: { physical: [53, 55], fire: [25, 29], poison: [25, 28] },
  aggroRange: 10,
  carves: { meat: 1, hides: 48 },
  sound: 660,
  loot: [arcanistScrolls(0, 1), ...lootPack('filthy rich', 4), { item: 'thrashers tail' }],
});
