import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Hungry Ogre. Goes for people on sight.
 * Its body yields 2 meat. It rummages through corpses.
 * It carries a club.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('hungry ogre', {
  name: 'Hungry Ogre',
  bodies: [1],
  hits: [1107, 1205],
  damage: [15, 20],
  str: 206,
  dex: 71,
  int: 54,
  stepSeconds: 0.4,
  wrestling: 105,
  tactics: 106,
  skills: { 'Resisting Spells': 65.5 },
  armor: 32,
  resists: {
    physical: [50, 60],
    fire: [70, 80],
    cold: [50, 60],
    poison: [70, 80],
    energy: [60, 70],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 2 },
  sound: 427,
  loot: [...lootPack('average'), ...lootPack('potions'), { item: 'club' }],
  since: 'hs',
});
