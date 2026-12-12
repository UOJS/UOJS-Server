import { creature } from '@uojs/server/scripting';

/**
 * A leather wolf, from Stygian Abyss on: one of those a leather wolf howls for
 * (leather-wolf.ts). Goes for people on sight, hunts with its pack (canine).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('leather wolf fellow', {
  since: 'sa',
  name: 'a leather wolf',
  bodies: [739],
  hits: [81, 110],
  damage: [9, 20],
  str: 110,
  dex: 108,
  int: 29,
  stepSeconds: 0.4,
  wrestling: 72,
  tactics: 59,
  skills: { 'Resisting Spells': 67.1 },
  resists: {
    physical: [36, 50],
    fire: [10, 18],
    cold: [23, 29],
    poison: [10, 17],
    energy: [10, 15],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 229,
  pack: 'canine',
});
