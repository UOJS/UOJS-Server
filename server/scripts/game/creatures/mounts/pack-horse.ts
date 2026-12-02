import { creature } from '@uojs/server/scripting';

/**
 * A pack horse. Fights only when it is attacked, runs when badly hurt.
 * It can be tamed, by a tamer of 29.1 or better. Its body yields 3 meat, 10 hides.
 * Its master has a pack on it to fill.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('pack horse', {
  name: 'a pack horse',
  bodies: [291],
  hits: [61, 80],
  damage: [5, 11],
  str: 82,
  dex: 46,
  int: 8,
  stepSeconds: 0.4,
  wrestling: 37,
  tactics: 37,
  skills: { 'Resisting Spells': 27.6 },
  armor: 16,
  resists: {
    physical: [20, 25],
    fire: [10, 15],
    cold: [20, 25],
    poison: [10, 15],
    energy: [10, 15],
  },
  aggroRange: 0,
  taming: 29.1,
  eats: ['fruits and vegetables', 'grains and hay'],
  flees: 0.2,
  carves: { meat: 3, hides: 10 },
  sound: 168,
  packAnimal: true,
});
