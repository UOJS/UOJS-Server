import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A rat. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of -0.9 or better. Its body yields 1 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('rat', {
  name: 'a rat',
  bodies: [238],
  hits: [6, 6],
  damage: [1, 2],
  str: 9,
  dex: 35,
  int: 5,
  stepSeconds: 0.4,
  wrestling: 4,
  tactics: 4,
  skills: { 'Resisting Spells': 4 },
  armor: 6,
  resists: { physical: [5, 10], poison: [5, 10] },
  aggroRange: 0,
  taming: -0.9,
  eats: ['meat', 'grains and hay', 'fish', 'eggs'],
  flees: 0.1,
  carves: { meat: 1 },
  sound: 204,
  loot: [...lootPack('poor')],
});
