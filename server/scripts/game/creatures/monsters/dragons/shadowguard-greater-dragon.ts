import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { directionTo, push } from '../../named/_shadowguard.ts';

/**
 * A greater dragon: the one on its perch in Shadowguard's Belfry, from Time of Legends
 * (game/features/shadowguard/index.ts), which is harmed only from its own height and keeps to it.
 * Goes for people on sight, casts spells, sends back what is summoned against it; half the time it strikes someone it pushes them
 * two to four tiles back, off the perch if that is where they are pushed. It cannot be
 * tamed. Its body yields 19 meat, 30 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('shadowguard greater dragon', {
  name: 'a greater dragon',
  bodies: [12, 59],
  hits: [9800, 10999],
  damage: [29, 38],
  str: 1225,
  dex: 115,
  int: 575,
  stepSeconds: 0.5,
  wrestling: 135,
  tactics: 133,
  anatomy: 0,
  skills: {
    Meditation: 0,
    'Evaluating Intelligence': 127.5,
    Magery: 127.5,
    Poisoning: 0,
    'Resisting Spells': 130,
    'Detecting Hidden': 120,
    Parrying: 120,
  },
  armor: 60,
  resists: {
    physical: [60, 85],
    fire: [65, 90],
    cold: [40, 55],
    poison: [40, 60],
    energy: [50, 75],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  dispels: true,
  carves: { meat: 19, hides: 30, scales: { amount: 7, colour: 'red', byBody: { 12: 'yellow' } } },
  sound: 362,
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich', 3), ...lootPack('gems', 8)],
  since: 'tol',
  onHit(self, target) {
    if (Math.random() < 0.5)
      push(target, directionTo(self, target), 2 + Math.floor(Math.random() * 3));
  },
});
