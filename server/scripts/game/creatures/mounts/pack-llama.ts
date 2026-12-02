import { creature } from '@uojs/server/scripting';

/**
 * A pack llama. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 29.1 or better. Its body yields 1 meat.
 * Its master has a pack on it to fill.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('pack llama', {
  name: 'a pack llama',
  bodies: [292],
  hits: [50, 50],
  damage: [2, 6],
  str: 66,
  dex: 46,
  int: 23,
  stepSeconds: 0.4,
  wrestling: 24,
  tactics: 24,
  skills: { 'Resisting Spells': 17.6 },
  armor: 16,
  resists: {
    physical: [25, 35],
    fire: [10, 15],
    cold: [10, 15],
    poison: [10, 15],
    energy: [10, 15],
  },
  aggroRange: 0,
  taming: 29.1,
  eats: ['fruits and vegetables', 'grains and hay'],
  flees: 0.2,
  carves: { meat: 1 },
  sound: 1011,
  packAnimal: true,
});
