import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A frost troll. Goes for people on sight.
 * Its body yields 2 meat.
 * It carries a double axe.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('frost troll', {
  name: 'a frost troll',
  bodies: [55],
  hits: [140, 156],
  damage: [14, 20],
  str: 246,
  dex: 76,
  int: 58,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 90,
  skills: { 'Resisting Spells': 72.6 },
  armor: 50,
  resists: { physical: [45, 55], cold: [40, 50], poison: [5, 10], energy: [5, 10] },
  damageTypes: { physical: 75, cold: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 2 },
  sound: 461,
  loot: [...lootPack('average'), ...lootPack('gems'), { item: 'double axe' }],
});
