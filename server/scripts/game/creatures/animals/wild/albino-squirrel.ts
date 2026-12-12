import { creature } from '@uojs/server/scripting';

/**
 * A squirrel. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of -21.3 or better. Its body yields 1 meat.
 * It came with Mondain's Legacy, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('albino squirrel', {
  name: 'a squirrel',
  since: 'ml',
  bodies: [278],
  hue: 0x482,
  hits: [42, 50],
  damage: [1, 2],
  str: 47,
  dex: 35,
  int: 5,
  stepSeconds: 0.4,
  wrestling: 4,
  tactics: 4,
  skills: { 'Resisting Spells': 4 },
  resists: {
    physical: [30, 34],
    fire: [10, 14],
    cold: [30, 35],
    poison: [20, 25],
    energy: [20, 25],
  },
  aggroRange: 0,
  taming: -21.3,
  eats: ['fruits and vegetables'],
  flees: 0.1,
  carves: { meat: 1 },
});
