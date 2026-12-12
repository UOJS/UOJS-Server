import { creature, lootPack } from '@uojs/server/scripting';

/**
 * An ogre. Goes for people on sight.
 * Its body yields 2 meat. It rummages through corpses.
 * It carries a club.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ogre', {
  name: 'an ogre',
  bodies: [1],
  hits: [100, 117],
  damage: [9, 11],
  str: 181,
  dex: 56,
  int: 58,
  stepSeconds: 0.4,
  wrestling: 75,
  tactics: 65,
  skills: { 'Resisting Spells': 62.6 },
  armor: 32,
  resists: {
    physical: [30, 35],
    fire: [15, 25],
    cold: [15, 25],
    poison: [15, 25],
    energy: [25, 25],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 2 },
  sound: 427,
  loot: [...lootPack('average'), ...lootPack('potions'), { item: 'club' }],
});
