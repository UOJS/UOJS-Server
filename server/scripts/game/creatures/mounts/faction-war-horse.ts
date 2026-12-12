import { creature } from '@uojs/server/scripting';

/**
 * A war horse. Fights only when it is attacked.
 * Its master may ride it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('faction war horse', {
  name: 'a war horse',
  bodies: [226],
  hits: [240, 240],
  damage: [5, 8],
  str: 400,
  dex: 125,
  int: 53,
  stepSeconds: 0.4,
  wrestling: 37,
  tactics: 37,
  skills: { 'Resisting Spells': 27.6 },
  resists: {
    physical: [40, 50],
    fire: [30, 40],
    cold: [30, 40],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  sound: 168,
  ridable: true,
  eats: ['fruits and vegetables', 'grains and hay'],
});
