import { creature } from '@uojs/server/scripting';

/**
 * Grizzled Mare. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 30 or better.
 * Its master may ride it.
 * It came with Mondain's Legacy, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('grizzled mare', {
  name: 'Grizzled Mare',
  since: 'ml',
  bodies: [793],
  hits: [100, 100],
  damage: [5, 7],
  str: 100,
  dex: 80,
  int: 100,
  stepSeconds: 0.4,
  wrestling: 43,
  tactics: 43,
  anatomy: 3,
  skills: { 'Resisting Spells': 47.5 },
  resists: {
    physical: [40, 50],
    fire: [30, 40],
    cold: [30, 40],
    poison: [30, 40],
    energy: [30, 40],
  },
  damageTypes: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
  aggroRange: 0,
  taming: 30,
  eats: ['meat'],
  flees: 0.1,
  ridable: true,
});
