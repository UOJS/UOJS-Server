import { creature, lootPack } from '@uojs/server/scripting';

/**
 * An arctic ogre lord. Goes for people on sight.
 * No poison up to regular harms it.
 * It carries a club.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('arctic ogre lord', {
  name: 'an arctic ogre lord',
  bodies: [135],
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
  resists: { physical: [45, 55], cold: [60, 70], poison: [100, 100], energy: [40, 50] },
  damageTypes: { physical: 30, cold: 70 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 1,
  sound: 427,
  loot: [...lootPack('filthy rich'), ...lootPack('rich'), { item: 'club' }],
});
