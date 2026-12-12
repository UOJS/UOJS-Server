import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A skittering hopper. Fights only when it is attacked.
 * It can be tamed, by a tamer of -12.9 or better.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('skittering hopper', {
  name: 'a skittering hopper',
  bodies: [302],
  hits: [31, 45],
  damage: [3, 5],
  str: 53,
  dex: 103,
  int: 38,
  stepSeconds: 0.4,
  wrestling: 50,
  tactics: 58,
  skills: { 'Resisting Spells': 37.6 },
  armor: 12,
  resists: { physical: [5, 10], cold: [10, 20], energy: [5, 10] },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  taming: -12.9,
  sound: 959,
  loot: [...lootPack('meager')],
  since: 'aos',
});
