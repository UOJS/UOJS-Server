import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Headless miner. Goes for people on sight.
 * Its body yields 1 meat. It rummages through corpses.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('headless miner', {
  name: 'headless miner',
  bodies: [31],
  hits: [10, 40],
  damage: [7, 12],
  str: 80,
  dex: 50,
  int: 20,
  stepSeconds: 0.4,
  wrestling: 50,
  tactics: 50,
  skills: { 'Resisting Spells': 35 },
  armor: 18,
  resists: { physical: [15, 20] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 1 },
  sound: 925,
  loot: [...lootPack('meager')],
  since: 'hs',
});
