import { creature } from '@uojs/server/scripting';

/**
 * A dolphin. Fights only when it is attacked, runs when badly hurt.
 * Its body yields 1 meat. It swims and never comes ashore, and now and then it leaps.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('dolphin', {
  name: 'a dolphin',
  bodies: [151],
  hits: [15, 27],
  damage: [3, 6],
  str: 35,
  dex: 76,
  int: 103,
  stepSeconds: 0.4,
  wrestling: 24,
  tactics: 24,
  skills: { 'Resisting Spells': 17.6 },
  armor: 16,
  resists: {
    physical: [15, 20],
    fire: [70, 80],
    cold: [25, 30],
    poison: [10, 15],
    energy: [10, 15],
  },
  aggroRange: 0,
  swims: true,
  waterOnly: true,
  flees: 0.2,
  carves: { meat: 1 },
  sound: 138,
  // Now and then it leaps, one way or the other.
  onThink(self) {
    if (self.dead || Math.random() >= 0.005) return;
    if (Math.random() < 0.5) self.animate(3, 16);
    else self.animate(4, 20);
  },
});
