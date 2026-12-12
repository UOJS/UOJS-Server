import { creature } from '@uojs/server/scripting';
import { trailOfFire } from '../../../features/valley-of-eodon/_creatures.ts';

/**
 * An infernus, of the Dragon Turtle's champion spawn (Time of Legends,
 * Publish 90). Goes for people on sight, and lays fire about its foe every
 * ten to fifteen seconds, which scorches whoever is in it (game/features/valley-of-eodon/_creatures.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('infernus', {
  name: 'an infernus',
  bodies: [159],
  hue: 0x7a3,
  hits: [202, 243],
  damage: [11, 14],
  str: 359,
  dex: 106,
  int: 225,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 65,
  skills: { 'Resisting Spells': 95 },
  resists: {
    physical: [45, 55],
    fire: [80, 90],
    cold: [25, 35],
    poison: [40, 50],
    energy: [35, 45],
  },
  damageTypes: { fire: 100 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  gold: [500, 600],
  fame: 10000,
  karma: -10000,
  treasureLevel: 5,
  abilities: [trailOfFire()],
  sound: 278,
  since: 'tol',
});
