import { creature, lootPack } from '@uojs/server/scripting';

/**
 * An ogre lord. Goes for people on sight.
 * No poison up to regular harms it. Its body yields 2 meat. It rummages through corpses.
 * It carries a club.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ogre lord', {
  name: 'an ogre lord',
  bodies: [83],
  hits: [476, 552],
  damage: [20, 25],
  str: 856,
  dex: 71,
  int: 58,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 95,
  skills: { 'Resisting Spells': 132.6 },
  armor: 50,
  resists: {
    physical: [45, 55],
    fire: [30, 40],
    cold: [30, 40],
    poison: [40, 50],
    energy: [40, 50],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  poisonImmune: 1,
  carves: { meat: 2 },
  sound: 427,
  loot: [...lootPack('rich', 2), { item: 'club' }],
});
