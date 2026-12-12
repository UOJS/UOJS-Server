import { creature } from '@uojs/server/scripting';

/**
 * An alligator. Goes for people on sight.
 * It can be tamed, by a tamer of 47.1 or better. Its body yields 1 meat, 12 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('alligator', {
  name: 'an alligator',
  bodies: [202],
  hits: [46, 60],
  damage: [5, 15],
  str: 88,
  dex: 16,
  int: 16,
  stepSeconds: 0.4,
  wrestling: 50,
  tactics: 50,
  skills: { 'Resisting Spells': 32.6 },
  armor: 30,
  resists: { physical: [25, 35], fire: [5, 10], poison: [5, 10] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 47.1,
  eats: ['meat', 'fish'],
  carves: { meat: 1, hides: 12 },
  sound: 660,
});
