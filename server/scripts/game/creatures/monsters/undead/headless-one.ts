import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A headless one. Goes for people on sight.
 * Its body yields 1 meat. It rummages through corpses.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('headless one', {
  name: 'a headless one',
  bodies: [31],
  hits: [16, 30],
  damage: [5, 10],
  str: 38,
  dex: 46,
  int: 23,
  stepSeconds: 0.4,
  wrestling: 33,
  tactics: 33,
  skills: { 'Resisting Spells': 17.6 },
  armor: 18,
  resists: { physical: [15, 20] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 1 },
  sound: 925,
  loot: [...lootPack('poor')],
});
