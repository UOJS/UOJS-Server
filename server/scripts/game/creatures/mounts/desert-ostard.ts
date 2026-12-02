import { creature } from '@uojs/server/scripting';

/**
 * A desert ostard. Fights only when it is attacked, hunts with its pack (ostard), runs when badly hurt.
 * It can be tamed, by a tamer of 29.1 or better. Its body yields 3 meat.
 * Its master may ride it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('desert ostard', {
  name: 'a desert ostard',
  bodies: [210],
  hits: [71, 88],
  damage: [5, 11],
  str: 132,
  dex: 66,
  int: 8,
  stepSeconds: 0.4,
  wrestling: 37,
  tactics: 33,
  skills: { 'Resisting Spells': 27.6 },
  resists: { physical: [15, 20], fire: [5, 15] },
  aggroRange: 0,
  taming: 29.1,
  eats: ['fruits and vegetables', 'grains and hay'],
  flees: 0.2,
  carves: { meat: 3 },
  sound: 624,
  pack: 'ostard',
  ridable: true,
});
