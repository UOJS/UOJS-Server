import { creature } from '@uojs/server/scripting';

/**
 * A savage pack wolf. Goes for people on sight, hunts with its pack (canine).
 * Its body yields 1 meat, 5 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('savage pack wolf', {
  name: 'a savage pack wolf',
  bodies: [225],
  hits: [650, 671],
  damage: [9, 12],
  str: 108,
  dex: 56,
  int: 16,
  stepSeconds: 0.4,
  wrestling: 93,
  tactics: 88,
  skills: { 'Resisting Spells': 67.4 },
  armor: 26,
  resists: {
    physical: [50, 60],
    fire: [50, 60],
    cold: [60, 70],
    poison: [50, 60],
    energy: [50, 60],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1, hides: 5 },
  sound: 229,
  pack: 'canine',
  since: 'hs',
});
