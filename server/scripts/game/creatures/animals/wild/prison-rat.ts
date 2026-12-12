import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A prison rat. Goes for people on sight.
 * Its body yields 1 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('prison rat', {
  name: 'a prison rat',
  bodies: [238],
  hue: 0x1bb,
  hits: [50, 50],
  damage: [5, 8],
  str: 9,
  dex: 35,
  int: 9,
  stepSeconds: 0.4,
  wrestling: 14,
  tactics: 12,
  skills: { 'Resisting Spells': 12.2 },
  armor: 6,
  resists: { physical: [5, 10], poison: [15, 25], energy: [5, 10] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 204,
  loot: [...lootPack('poor')],
  since: 'hs',
});
