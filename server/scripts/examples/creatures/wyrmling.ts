import { creature, fireBreath } from '@uojs/server/scripting';

/** What an ancient wyrm calls to its side. A small one breathes a small fire. */
export default creature('wyrmling', {
  name: 'a wyrmling',
  bodies: [60, 61],
  hits: [140, 180],
  damage: [11, 17],
  wrestling: 70,
  tactics: 70,
  armor: 40,
  aggroRange: 8,
  gold: [80, 140],
  abilities: [fireBreath({ every: 16, damage: [10, 16], range: 6 })],
});
