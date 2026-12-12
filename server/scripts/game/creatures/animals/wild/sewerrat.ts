import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A sewer rat. Goes for people on sight.
 * It can be tamed, by a tamer of -0.9 or better. Its body yields 1 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('sewerrat', {
  name: 'a sewer rat',
  bodies: [238],
  hits: [6, 6],
  damage: [1, 2],
  str: 9,
  dex: 25,
  int: 8,
  stepSeconds: 0.4,
  wrestling: 5,
  tactics: 5,
  skills: { 'Resisting Spells': 5 },
  armor: 6,
  resists: { physical: [5, 10], poison: [15, 25], energy: [5, 10] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: -0.9,
  eats: ['meat', 'fruits and vegetables', 'eggs'],
  carves: { meat: 1 },
  sound: 204,
  loot: [...lootPack('poor')],
});
