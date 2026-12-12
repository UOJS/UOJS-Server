import { creature } from '@uojs/server/scripting';

/**
 * A swamp dragon. Fights only when it is attacked.
 * It can be tamed, by a tamer of 93.9 or better.
 * Its master may ride it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('scaled swamp dragon', {
  name: 'a swamp dragon',
  bodies: [799],
  hits: [121, 180],
  damage: [3, 4],
  str: 251,
  dex: 76,
  int: 81,
  stepSeconds: 0.4,
  wrestling: 50,
  tactics: 50,
  anatomy: 50,
  skills: { 'Resisting Spells': 50.1 },
  resists: {
    physical: [35, 40],
    fire: [20, 30],
    cold: [20, 40],
    poison: [20, 30],
    energy: [30, 40],
  },
  damageTypes: { physical: 75, poison: 25 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  taming: 93.9,
  eats: ['meat'],
  ridable: true,
  // A wild one sends back what is summoned against it; a tamed one does not.
  dispels: true,
});
