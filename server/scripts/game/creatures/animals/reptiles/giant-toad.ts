import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A giant toad. Goes for people on sight.
 * It can be tamed, by a tamer of 77.1 or better. Its body yields 12 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('giant toad', {
  name: 'a giant toad',
  bodies: [80],
  hits: [46, 60],
  damage: [5, 17],
  str: 88,
  dex: 16,
  int: 16,
  stepSeconds: 0.4,
  wrestling: 50,
  tactics: 50,
  skills: { 'Resisting Spells': 32.6 },
  armor: 24,
  resists: { physical: [20, 25], fire: [5, 10], energy: [5, 10] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 77.1,
  eats: ['meat', 'fish'],
  carves: { hides: 12 },
  sound: 619,
  loot: [...lootPack('poor')],
});
